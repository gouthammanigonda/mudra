#!/usr/bin/env bash
# Exercise a root Nginx master and an unprivileged worker in an isolated CI container.
set -euo pipefail
fixture=$(mktemp -d)
trap 'rm -r -- "$fixture"' EXIT

openssl req -new -newkey rsa:2048 -nodes -x509 -days 1 -sha256 \
  -subj /CN=release-log.example.invalid -addext subjectAltName=DNS:release-log.example.invalid \
  -keyout "$fixture/privkey.pem" -out "$fixture/fullchain.pem" 2>/dev/null

docker run --rm -i --network none --add-host=release-log.example.invalid:127.0.0.1 \
  --entrypoint /bin/sh \
  -v "$fixture:/fixture:ro" -v "$PWD/deploy/preview:/review:ro" \
  nginx:1.26.3-alpine -eu -s <<'MUDRA_RELEASE_LOG'
addgroup -S mudra-nginx
adduser -S -D -H -G mudra-nginx mudra-nginx
if ! grep -q '^adm:' /etc/group; then addgroup -S adm; fi

log_dir=/var/log/mudra-auth-release
run_dir=/run/mudra-auth-release
access_log=$log_dir/access.log
conf=/tmp/nginx.release.conf
install -d -m 0750 -o root -g root "$log_dir"
install -d "$run_dir" /srv/mudra-auth-release/web /srv/mudra-auth-release/information
printf '%s\n' '/* synthetic release */' > /srv/mudra-auth-release/information/information.css

# Run the deployed directory preparation against the root-only starting state.
setup=$(sed -n 's|^ExecStartPre=\(/usr/bin/install -d .* /var/log/mudra-auth-release\)$|\1|p' \
  /review/mudra-auth-release.service)
test "$setup" = "/usr/bin/install -d -m 0750 -o root -g mudra-nginx $log_dir"
$setup
test "$(stat -c '%U:%G:%a' "$log_dir")" = 'root:mudra-nginx:750'
su -s /bin/sh -c "test -x '$log_dir' && test ! -w '$log_dir'" mudra-nginx

sed -e 's|/etc/letsencrypt/live/mudra-goutham.duckdns.org|/fixture|g' \
  -e 's/mudra-goutham.duckdns.org/release-log.example.invalid/g' \
  -e 's/0.0.0.0:443/127.0.0.1:443/g' /review/nginx.release.conf > "$conf"
nginx -p "$run_dir/" -c "$conf"
trap 'nginx -p "$run_dir/" -c "$conf" -s quit' EXIT

request() {
  wget -q --no-check-certificate -O /dev/null https://release-log.example.invalid/information.css
}

# The stylesheet keeps its route label when try_files resolves the static path.
row='GET /information.css 200'
ready=0
for attempt in $(seq 1 30); do
  if request 2>/dev/null; then ready=1; break; fi
  sleep 0.2
done
if [ "$ready" = 0 ]; then request; fi
for attempt in $(seq 1 30); do
  if grep -Fxq "$row" "$access_log"; then break; fi
  sleep 0.2
done
grep -Fxq "$row" "$access_log" || { printf '%s\n' 'Initial log row missing' >&2; exit 1; }

# Recreate the exact logrotate create mode and ownership, then signal the master.
created=$(awk '$1 == "create" { print $2, $3, $4 }' /review/mudra-auth-release.logrotate)
set -- $created
test "$#" = 3
mv "$access_log" "$access_log.1"
install -m "$1" -o "$2" -g "$3" /dev/null "$access_log"
grep -Fq ' -s reopen' /review/mudra-auth-release.logrotate
nginx -p "$run_dir/" -c "$conf" -s reopen

for attempt in $(seq 1 30); do
  request
  if grep -Fxq "$row" "$access_log"; then break; fi
  sleep 0.2
done
grep -Fxq "$row" "$access_log" || { printf '%s\n' 'Reopened log row missing' >&2; exit 1; }
test "$(stat -c '%U' "$access_log")" = mudra-nginx
su -s /bin/sh -c "test -w '$access_log'" mudra-nginx
test "$(stat -c '%U:%G:%a' "$log_dir")" = 'root:mudra-nginx:750'

# Once the worker has switched descriptors, a fresh row goes only to the current inode.
rotated_lines=$(wc -l < "$access_log.1")
current_lines=$(wc -l < "$access_log")
request
for attempt in $(seq 1 30); do
  if [ "$(wc -l < "$access_log")" -ge "$((current_lines + 1))" ]; then break; fi
  sleep 0.2
done
test "$(wc -l < "$access_log.1")" -eq "$rotated_lines"
test "$(wc -l < "$access_log")" -eq "$((current_lines + 1))"
printf '%s\n' 'RELEASE_LOG_WORKER_REOPEN_PASS'
MUDRA_RELEASE_LOG
