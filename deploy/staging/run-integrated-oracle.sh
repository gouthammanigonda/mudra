#!/usr/bin/env bash
# Run from the exact CI-tested checkout with the pinned tooling already installed.
set -euo pipefail
umask 077

host=${1:?Pass the existing SSH host alias}
zip=${2:?Pass the downloaded GitHub artifact ZIP}
digest=${3:?Pass the published artifact SHA-256 without the sha256: prefix}
settings=${4:?Pass the absolute path to the private settings file on Oracle}
[[ "$host" =~ ^[A-Za-z0-9_][A-Za-z0-9_.@-]*$ && "$settings" =~ ^/[-A-Za-z0-9_./]+$ ]]
zip=$(cd "$(dirname "$zip")" && pwd -P)/$(basename "$zip")
root=$(git rev-parse --show-toplevel)
revision=$(git rev-parse HEAD)
git diff --quiet HEAD -- deploy/staging apps/server apps/web .github/workflows/private-staging-image.yml
cd "$root"
stage=deploy/staging
work=$(mktemp -d "${TMPDIR:-/tmp}/mudra-integrated.XXXXXXXX")
remote=
started=0

ssh_private() { ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$@"; }
remote_action() {
  ssh_private "$host" bash -s -- "$1" "$remote" "$settings" "$revision" \
    < "$stage/integrated-oracle-host.sh"
}
cleanup() {
  local status=$?
  trap - EXIT
  if [[ -S "$work/ssh.sock" ]]; then
    ssh_private -S "$work/ssh.sock" -O exit "$host" >/dev/null 2>&1 || status=1
  fi
  if [[ "$started" == 1 ]]; then
    if remote_action stop; then
      ssh_private "$host" rm -rf -- "$remote" || status=1
    else
      echo 'Fixture shutdown could not be verified; use the same runbook to inspect the private host.' >&2
      status=1
    fi
  elif [[ -n "$remote" ]]; then
    ssh_private "$host" rm -rf -- "$remote" || status=1
  fi
  rm -rf -- "$work"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

mkdir "$work/package"
python3 "$stage/identity-image.py" unpack "$zip" "$digest" "$work/package" "$revision"
target=$(ssh_private "$host" 'umask 077; mktemp -d /tmp/mudra-integrated.XXXXXXXX')
[[ "$target" =~ ^/tmp/mudra-integrated\.[A-Za-z0-9]+$ ]] || exit 1
remote=$target
cp "$stage"/{compose.yaml,identity-image.py,hosted-identity.nginx.conf,verify-hosted-identity-logs.py} "$work/package/"
tar -C "$work/package" -cf - . | ssh_private "$host" "tar -xf - -C $remote"
started=1
remote_action start
ssh_private "$host" cat "$remote/proxy/cert.pem" >"$work/cert.pem"
ssh_private -fNT -M -S "$work/ssh.sock" -o ExitOnForwardFailure=yes \
  -L 127.0.0.1:3443:127.0.0.1:3443 "$host"

bash "$stage/verify-hosted-identity-proxy.sh" "$work/cert.pem"
MUDRA_TEST_HOSTED_PROXY=1 pnpm --filter @mudra/web exec playwright test \
  --config playwright.identity.config.ts frontend.spec.ts
remote_action verify
remote_action stop
started=0
printf '%s\n' 'INTEGRATED_ORACLE_IDENTITY_PASS'
