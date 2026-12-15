#!/usr/bin/env bash
# Host-only check for the existing private listener. Output is safe to share.
set -euo pipefail
umask 077

access_log=${1:?Usage: sudo bash verify-hosted-auth-t20.sh /absolute/private-access.log}
[[ "$access_log" = /* && -f "$access_log" && -r "$access_log" ]]
[[ "$(id -u)" = 0 ]]

host=mudra-goutham.duckdns.org
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
nonce="AUTH_T20_$(openssl rand -hex 12)"
started=$(date +%s)
log_identity=$(stat -Lc '%d:%i' "$access_log")
log_size=$(stat -Lc '%s' "$access_log")

fail() {
  printf 'AUTH_T20_FAIL %s\n' "$1" >&2
  exit 1
}

probe() {
  local expected=$1 path=$2 status
  shift 2
  status=$(curl --silent --noproxy '*' --max-time 8 --proto '=https' \
    --connect-to "$host:443:127.0.0.1:14443" -D "$work/headers" -o "$work/body" \
    -w '%{http_code}' "$@" "https://$host$path") || fail PRIVATE_TLS
  [[ "$status" = "$expected" ]] || fail "HTTP_EXPECTED_${expected}_GOT_${status}"
}

secure_headers() {
  grep -Eiq '^cache-control:.*no-store' "$work/headers" || fail CACHE_CONTROL
  grep -Eiq '^referrer-policy: *no-referrer' "$work/headers" || fail REFERRER_POLICY
  grep -Eiq '^x-content-type-options: *nosniff' "$work/headers" || fail CONTENT_TYPE_OPTIONS
}

probe 200 "/sign-in?probe=${nonce}_query"
secure_headers
grep -Eiq '^content-security-policy:.*frame-ancestors' "$work/headers" || fail FRAME_POLICY
grep -Eiq '^x-frame-options: *DENY' "$work/headers" || fail FRAME_OPTIONS
probe 421 /sign-in -H 'Host: foreign.example.invalid'

probe 200 /api/auth/get-session -H 'X-Mudra-CSRF: bootstrap'
secure_headers
python3 -c 'import json,sys; sys.exit(json.load(sys.stdin).get("data", "absent") is not None)' \
  < "$work/body" >/dev/null 2>&1 || fail ANONYMOUS_SESSION
if grep -iq '^set-cookie:' "$work/headers"; then fail ANONYMOUS_COOKIE; fi

probe 403 /api/auth/get-session \
  -H 'Origin: https://foreign.example.invalid' -H "Cookie: fixture=${nonce}_cookie" \
  -H "X-Mudra-CSRF: ${nonce}_csrf"
probe 400 /api/auth/get-session -H "Authorization: Bearer ${nonce}_authorization"
probe 405 /api/auth/get-session --request OPTIONS
probe 400 /api/auth/google/start -H "Origin: https://$host" -H 'X-Mudra-CSRF: bootstrap' \
  -H 'Content-Type: application/json' --data "{\"unexpected\":\"${nonce}_body\"}"
probe 404 "/fixture/${nonce}_path"
probe 200 /api/v1/health/ready

upstream_result=0
runuser -u nobody -- curl --silent --noproxy '*' --max-time 3 -o /dev/null \
  'http://127.0.0.1:13001/api/v1/health/ready' >/dev/null 2>&1 || upstream_result=$?
[[ "$upstream_result" = 7 || "$upstream_result" = 28 ]] || fail DIRECT_UPSTREAM_GUARD

# Rotation invalidates the bounded access-log sample. Retry only that audit.
[[ "$(stat -Lc '%d:%i' "$access_log")" = "$log_identity" ]] || fail ACCESS_LOG_ROTATED
tail -c "+$((log_size + 1))" "$access_log" > "$work/access" || fail ACCESS_LOG_READ
[[ "$(stat -Lc '%d:%i' "$access_log")" = "$log_identity" ]] || fail ACCESS_LOG_ROTATED
# Deployed private vhost groups authentication routes under fixed /auth.
# Individual endpoint statuses are independently asserted by probe above.
grep -Eq '^GET /auth 200$' "$work/access" || fail ACCESS_LOG_SAMPLE
grep -Eq '^POST /auth 400$' "$work/access" || fail ACCESS_LOG_SAMPLE
journalctl --quiet --no-pager --since "@$started" --output cat \
  -u mudra-preview-api.service -u mudra-preview-nginx.service \
  > "$work/journal" 2>/dev/null || fail JOURNAL_READ
docker logs --since "$started" mudra-preview-api > "$work/container" 2>&1 || fail CONTAINER_LOG_READ

for sink in access journal container; do
  if grep -Fq "$nonce" "$work/$sink"; then fail "CANARY_IN_${sink^^}"; fi
done

printf '%s\n' 'AUTH_T20_HOST_PRIVATE_PASS TLS ROUTES METHODS CACHE ORIGIN UPSTREAM_GUARD ACCESS_JOURNAL_CONTAINER'
