#!/usr/bin/env bash
set -euo pipefail

ca_file=${1:?Supply the public fixture HTTPS certificate}
origin=https://127.0.0.1:3443
probe() {
  curl --silent --show-error --max-time 10 --cacert "$ca_file" --output /dev/null --write-out '%{http_code}' "$@"
}

status=$(probe "$origin/fixture/ready?probe=MUDRA_LOG_QUERY_CANARY")
test "$status" = 204
status=$(probe \
  -H 'Origin: https://foreign.example.invalid' \
  -H 'X-Forwarded-Host: 127.0.0.1:3443' -H 'X-Forwarded-Proto: http' -H 'X-Forwarded-For: 192.0.2.11' \
  -H 'Cookie: fixture=MUDRA_LOG_COOKIE_CANARY' \
  -H 'X-Mudra-CSRF: MUDRA_LOG_HEADER_CANARY' -H 'Content-Type: application/json' \
  --data '{"password":"MUDRA_LOG_BODY_CANARY"}' "$origin/api/auth/sign-in/email")
test "$status" = 403
status=$(probe -H 'Authorization: Bearer MUDRA_LOG_AUTH_CANARY' "$origin/api/auth/get-session")
test "$status" = 400
status=$(probe -H 'Host: foreign.example.invalid' "$origin/fixture/ready")
test "$status" = 421
status=$(probe "$origin/api/MUDRA_LOG_PATH_CANARY")
test "$status" = 404
status=$(probe -X MUDRALOGMETHODCANARY "$origin/api/MUDRA_LOG_PATH_CANARY")
test "$status" = 400
printf '%s\n' 'HTTPS fixture ready, foreign Host and Origin denied, and unrecognized probes reached the safe log.'
