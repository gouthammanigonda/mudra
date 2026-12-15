#!/usr/bin/env bash
# Local Docker fixture only. Expects openssh-server, Python 3 and an unlocked rehearsal user.
set -euo pipefail
umask 077

fixture_image=${1:?Pass a disposable local SSH fixture image}
artifact=${2:?Pass the verified archive or a synthetic test file}
expected_digest=${3:?Pass the expected SHA-256}
[[ "$expected_digest" =~ ^[a-f0-9]{64}$ ]]
test -f "$artifact"
test ! -L "$artifact"
test -z "${DOCKER_HOST:-}"
context=$(docker context show)
endpoint=$(docker context inspect "$context" --format '{{.Endpoints.docker.Host}}')
[[ "$endpoint" == unix://* ]]
docker image inspect "$fixture_image" >/dev/null

scripts=$(cd "$(dirname "$0")" && pwd -P)
scratch=$(mktemp -d)
container=''
cleanup() {
  if [[ -n "$container" ]]; then docker rm -f "$container" >/dev/null; fi
  rm -rf -- "$scratch"
}
trap cleanup EXIT
ssh-keygen -q -t ed25519 -N '' -f "$scratch/host"
ssh-keygen -q -t ed25519 -N '' -f "$scratch/client"
size=$(wc -c < "$artifact" | tr -d '[:space:]')
[[ "$size" =~ ^[1-9][0-9]{0,9}$ ]]

# Only disposable public-key authorization is mounted. Never mount a real SSH directory.
container=$(docker run -d --pull never -p 127.0.0.1::2222 --memory 128m --pids-limit 40 \
  --mount "type=bind,src=$scripts,dst=/mudra,readonly" \
  --mount "type=bind,src=$scratch/host,dst=/fixture-host-key,readonly" \
  --mount "type=bind,src=$scratch/client.pub,dst=/fixture-authorized-key,readonly" \
  "$fixture_image" sh -ec '
    install -d /run/sshd
    install -m 0700 -o rehearsal -g rehearsal -d /tmp/mudra-deploy-rehearsal-ssh /home/rehearsal/.ssh
    install -m 0600 -o rehearsal -g rehearsal /fixture-authorized-key /home/rehearsal/.ssh/authorized_keys
    exec /usr/sbin/sshd -D -f /dev/null -p 2222 -h /fixture-host-key \
      -o AuthenticationMethods=publickey -o PasswordAuthentication=no -o PermitEmptyPasswords=no \
      -o KbdInteractiveAuthentication=no -o UsePAM=no \
      -o PermitRootLogin=no -o DisableForwarding=yes -o PermitTTY=no -o AllowUsers=rehearsal \
      -o "ForceCommand /usr/bin/python3 /mudra/isolated_rehearsal.py /tmp/mudra-deploy-rehearsal-ssh $1 $2"
  ' fixture "$size" "$expected_digest")

binding=$(docker port "$container" 2222/tcp)
[[ "$binding" =~ ^127\.0\.0\.1:([0-9]+)$ ]]
port=${BASH_REMATCH[1]}
printf '[127.0.0.1]:%s %s\n' "$port" "$(cut -d ' ' -f1,2 "$scratch/host.pub")" > "$scratch/known"
ssh_options=(-T -F /dev/null -o BatchMode=yes -o IdentitiesOnly=yes -o IdentityAgent=none \
  -o StrictHostKeyChecking=yes \
  -o GlobalKnownHostsFile=/dev/null -o "UserKnownHostsFile=$scratch/known" -o ConnectTimeout=5 \
  -o ServerAliveInterval=5 -o ServerAliveCountMax=2 -i "$scratch/client" -p "$port")
for attempt in 1 2 3 4 5; do
  if docker exec "$container" test -f /run/sshd.pid; then break; fi
  sleep 1
done

set +e
interrupted=$(ssh "${ssh_options[@]}" rehearsal@127.0.0.1 </dev/null 2>&1)
status=$?
set -e
test "$status" = 1
test "$interrupted" = ISOLATED_TRANSFER_REFUSED
docker exec "$container" test ! -e "/tmp/mudra-deploy-rehearsal-ssh/$expected_digest.artifact"
ssh "${ssh_options[@]}" rehearsal@127.0.0.1 < "$artifact"
target_hash=$(docker exec "$container" sha256sum "/tmp/mudra-deploy-rehearsal-ssh/$expected_digest.artifact")
test "${target_hash%% *}" = "$expected_digest"
printf '%s\n' 'LOOPBACK_STRICT_SSH_REHEARSAL_PASS activationAllowed=false'
