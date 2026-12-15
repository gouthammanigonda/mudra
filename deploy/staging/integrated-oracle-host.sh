#!/usr/bin/env bash
# Temporary loopback-only frontend + backend acceptance on the existing Oracle host.
set -euo pipefail
umask 077

action=${1:?Expected start or stop}
work=${2:?Expected private work directory}
settings=${3:?Expected owner-controlled settings file}
revision=${4:?Expected tested revision}
project=mudra-integrated-identity
container=mudra-integrated-identity-"${work##*.}"

[[ "$work" =~ ^/tmp/mudra-integrated\.[A-Za-z0-9]+$ && -d "$work" && ! -L "$work" ]]
[[ "$revision" =~ ^[0-9a-f]{40}$ && -f "$settings" && ! -L "$settings" ]]
[[ "$(stat -c '%a:%u' "$settings")" == "600:$(id -u)" ]]
# Owner-supplied file resides on the SSH host and is never transferred or printed.
source "$settings"
: "${MUDRA_DB_HOST:?}" "${MUDRA_DB_PRIVATE_IP:?}" "${MUDRA_DB_CA_FILE:?}"
: "${MUDRA_MIGRATOR_ENV:?}" "${MUDRA_FIXTURE_RUNTIME_ENV:?}"
export MUDRA_DB_HOST MUDRA_DB_PRIVATE_IP MUDRA_DB_CA_FILE
export MUDRA_IMAGE=mudra-hosted-identity:"$revision"
export MUDRA_RUNTIME_ENV_FILE="$MUDRA_FIXTURE_RUNTIME_ENV"

fail() { printf '%s\n' "$1" >&2; exit 1; }
docker() { sudo -n docker "$@"; }
compose() {
  sudo -n env MUDRA_IMAGE="$MUDRA_IMAGE" MUDRA_RUNTIME_ENV_FILE="$MUDRA_RUNTIME_ENV_FILE" \
    MUDRA_DB_HOST="$MUDRA_DB_HOST" MUDRA_DB_PRIVATE_IP="$MUDRA_DB_PRIVATE_IP" \
    MUDRA_DB_CA_FILE="$MUDRA_DB_CA_FILE" docker compose -p "$project" -f "$work/compose.yaml" "$@"
}
nginx() { command nginx -p "$work/proxy/" -c nginx.conf -e "$work/proxy/error.log" "$@"; }
listeners() { ss -H -ltn '( sport = :3443 or sport = :3444 )' | awk '{print $4}' | sort; }
baseline() {
  [[ "$(getenforce)" == Enforcing ]] || fail 'SELinux is not enforcing'
  ! systemctl is-active --quiet nginx || fail 'System Nginx is active'
  curl --silent --fail --max-time 8 http://127.0.0.1:3000/api/v1/health/ready >/dev/null
  [[ "$(curl --silent --max-time 8 -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/api/auth/get-session)" == 404 ]]
}
owned_container() {
  [[ "$(docker inspect --format '{{index .Config.Labels "com.docker.compose.project"}}' "$container" 2>/dev/null)" == "$project" ]]
}
stop_fixture() {
  if [[ -s "$work/proxy/nginx.pid" ]]; then nginx -s quit; fi
  if owned_container; then
    docker stop --time 20 "$container" >/dev/null
    state=$(docker inspect --format '{{.State.ExitCode}} {{.State.OOMKilled}}' "$container")
    docker rm "$container" >/dev/null
    [[ "$state" == '0 false' ]] || fail 'Fixture stopped with an unexpected container state'
  fi
  for _attempt in {1..20}; do
    if [[ -z "$(listeners)" ]]; then return; fi
    sleep 1
  done
  fail 'An identity fixture port is still listening'
}

case "$action" in
  start)
    baseline
    [[ -z "$(listeners)" ]] || fail 'Fixture ports are already in use'
    [[ -z "$(docker ps -aq --filter "label=com.docker.compose.project=$project")" ]] || fail 'Acceptance project already exists'
    ! docker inspect "$container" >/dev/null 2>&1 || fail 'Fixture container name is already in use'
    for env_file in "$MUDRA_FIXTURE_RUNTIME_ENV" "$MUDRA_MIGRATOR_ENV"; do
      [[ -f "$env_file" && ! -L "$env_file" && "$(stat -c '%a:%u' "$env_file")" == "600:$(id -u)" ]]
    done
    awk '/MemAvailable/ { if ($2 >= 262144) ok = 1 } END { exit !ok }' /proc/meminfo ||
      fail 'Insufficient available memory for bounded private startup'
    python3 "$work/identity-image.py" load "$work" "$revision"
    compose config --quiet
    preflight=dist/hosted-identity/tests/integration/hosted-identity-preflight.js
    MUDRA_RUNTIME_ENV_FILE="$MUDRA_MIGRATOR_ENV" compose run --rm -T \
      -e MUDRA_HOSTED_IDENTITY_FIXTURE=1 worker-probe node "$preflight" migrator
    MUDRA_RUNTIME_ENV_FILE="$MUDRA_MIGRATOR_ENV" compose run --rm -T worker-probe \
      node dist/entrypoints/migrate.js
    compose run --rm -T -e MUDRA_HOSTED_IDENTITY_FIXTURE=1 worker-probe node "$preflight" runtime

    trap 'stop_fixture' EXIT
    mkdir "$work/proxy"
    cp "$work/hosted-identity.nginx.conf" "$work/proxy/nginx.conf"
    openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=127.0.0.1 \
      -addext subjectAltName=IP:127.0.0.1 -keyout "$work/proxy/key.pem" \
      -out "$work/proxy/cert.pem" 2>/dev/null
    nginx -t
    nginx
    compose run -d --name "$container" -e MUDRA_HOSTED_IDENTITY_FIXTURE=1 \
      worker-probe node dist/hosted-identity/tests/integration/identity-browser-fixture.js >/dev/null
    curl --silent --fail --cacert "$work/proxy/cert.pem" --retry 10 --retry-all-errors \
      --retry-delay 1 --max-time 4 https://127.0.0.1:3443/fixture/ready -o /dev/null
    [[ "$(listeners)" == $'127.0.0.1:3443\n127.0.0.1:3444' ]] || fail 'Unexpected fixture bindings'
    baseline
    trap - EXIT
    printf '%s\n' 'Private Oracle acceptance fixture ready'
    ;;
  verify)
    owned_container || fail 'Integrated fixture container is absent'
    [[ "$(listeners)" == $'127.0.0.1:3443\n127.0.0.1:3444' ]] || fail 'Unexpected fixture bindings'
    docker logs "$container" >"$work/proxy/app.log" 2>&1
    python3 "$work/verify-hosted-identity-logs.py" \
      "$work/proxy/access.log" "$work/proxy/error.log" "$work/proxy/app.log"
    docker stats --no-stream --format '{{.MemUsage}} {{.CPUPerc}} {{.PIDs}}' "$container"
    [[ "$(docker inspect --format '{{.State.OOMKilled}}' "$container")" == false ]]
    baseline
    ;;
  stop)
    stop_fixture
    baseline
    printf '%s\n' 'Private fixture stopped and existing staging verified'
    ;;
  *) fail 'Expected start, verify or stop' ;;
esac
