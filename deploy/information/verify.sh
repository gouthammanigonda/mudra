#!/usr/bin/env bash
set -euo pipefail

origin=${1:?Usage: verify.sh https://host [connect-to] [google-filename]}
connect_to=${2:-}
verification_file=${3:-}
[[ "$origin" =~ ^https://[a-z0-9.-]+$ ]]

work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
curl_options=(--silent --show-error --noproxy '*' --max-time 8)
if [[ -n "$connect_to" ]]; then
  curl_options+=(--connect-to "$connect_to")
fi

request() {
  local method=$1 path=$2 expected=$3 status
  status=$(curl "${curl_options[@]}" --request "$method" --dump-header "$work/headers" \
    --output "$work/body" --write-out '%{http_code}' "$origin$path")
  if [[ "$status" != "$expected" ]]; then
    printf '%s %s returned %s, expected %s\n' "$method" "$path" "$status" "$expected" >&2
    return 1
  fi
}

for path in / /privacy /terms; do
  request GET "$path" 200
  grep -iq '^content-type: text/html' "$work/headers"
  grep -iq '^content-security-policy: default-src' "$work/headers"
  grep -iq '^x-content-type-options: nosniff' "$work/headers"
  grep -iq '^referrer-policy: no-referrer' "$work/headers"
  if grep -iq '^set-cookie:' "$work/headers"; then
    printf '%s issued an unexpected cookie\n' "$path" >&2
    exit 1
  fi
  grep -Fq 'href="/privacy"' "$work/body"
  grep -Fq 'href="/terms"' "$work/body"
done

request GET /information.css 200
grep -iq '^content-type: text/css' "$work/headers"
request POST /privacy 405

for path in /api /api/ /api/auth/get-session /api/auth/callback/google /api/v1/health/live \
  /api/v1/health/ready /sign-in /register /verify-email /forgot-password /reset-password \
  /dashboard /settings/profile /fixture/ready /assets/app.js /index.html /privacy.html /terms.html \
  /privacy/ /terms/ /googleunlisted.html; do
  request GET "$path" 404
done
request POST /api/auth/google/start 404

if [[ -n "$verification_file" ]]; then
  [[ "$verification_file" =~ ^google[A-Za-z0-9_-]+[.]html$ ]]
  request GET "/$verification_file" 200
  printf 'google-site-verification: %s\n' "$verification_file" > "$work/expected"
  diff -w "$work/expected" "$work/body"
fi

echo INFORMATION_ONLY_HTTPS_PASS
