#!/usr/bin/env bash
# Disposable Linux CI fixture; never run against a real provider or host.
set -euo pipefail
fixture=$(mktemp -d)
proxy=mudra-preview-nginx-ci
upstream=''
cleanup() {
  docker rm -f "$proxy" >/dev/null 2>&1 || true
  if [ -n "$upstream" ]; then kill "$upstream" 2>/dev/null || true; wait "$upstream" 2>/dev/null || true; fi
  rm -rf "$fixture"
}
trap cleanup EXIT
chmod 755 "$fixture"
mkdir -p "$fixture/preview-web/assets"
printf '<!doctype html><title>Mudra synthetic preview</title>\n' > "$fixture/preview-web/index.html"
printf '/* synthetic */\n' > "$fixture/preview-web/assets/fixture.css"
cp deploy/preview/nginx.rehearsal.conf "$fixture/nginx.conf"
openssl req -new -newkey rsa:2048 -nodes -x509 -days 1 -sha256 \
  -subj /CN=mudra.example.invalid -addext subjectAltName=DNS:mudra.example.invalid \
  -keyout "$fixture/key.pem" -out "$fixture/cert.pem" 2>/dev/null
python3 - <<'PY' &
from http.server import BaseHTTPRequestHandler, HTTPServer
import json

class Fixture(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def do_GET(self):
        payload = json.dumps({
            "peer": self.headers.get_all("X-Mudra-Ingress-Peer"),
            "host": self.headers.get("Host"),
            "forwarded": [self.headers.get(h) for h in [
                "Forwarded", "X-Forwarded-For", "X-Forwarded-Host",
                "X-Forwarded-Proto", "X-Forwarded-Port", "X-Real-IP"
            ]]
        }).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)
HTTPServer(("127.0.0.1", 13001), Fixture).serve_forever()
PY
upstream=$!
docker run -d --name "$proxy" --network host --user "$(id -u):$(id -g)" --entrypoint nginx \
  -v "$fixture:/fixture" nginx:1.26.3-alpine \
  -p /fixture/ -c nginx.conf -e /fixture/error.log -g 'daemon off;' >/dev/null
origin=https://mudra.example.invalid:14443
probe() {
  curl --silent --show-error --noproxy '*' --max-time 5 \
    --resolve mudra.example.invalid:14443:127.0.0.1 --cacert "$fixture/cert.pem" \
    -H "Host: ${PROBE_HOST:-mudra.example.invalid}" "$@"
}
ready=0
for attempt in $(seq 1 15); do
  if probe --fail "$origin/sign-in" > /dev/null 2>&1; then ready=1; break; fi
  sleep 1
done
test "$ready" = 1
docker exec "$proxy" nginx -p /fixture/ -c nginx.conf -t
probe --fail -D "$fixture/headers" "$origin/settings/profile" | grep -F 'Mudra synthetic preview'
grep -i '^Content-Security-Policy:.*frame-ancestors' "$fixture/headers"
grep -i '^Cache-Control: no-store' "$fixture/headers"
probe --fail -D "$fixture/asset-headers" "$origin/assets/fixture.css" >/dev/null
grep -i '^Content-Type: text/css' "$fixture/asset-headers"
for client in 127.0.0.2 127.0.0.3; do
  probe --interface "$client" --fail \
    -H 'X-Mudra-Ingress-Peer: 192.0.2.9' -H 'X-Mudra-Ingress-Peer: 192.0.2.10' \
    -H 'X-Forwarded-For: 192.0.2.11' -H 'Forwarded: for=192.0.2.12' \
    -H 'X-Forwarded-Host: foreign.example.invalid' -H 'X-Forwarded-Proto: http' \
    -H 'X-Forwarded-Port: 9999' -H 'X-Real-IP: 192.0.2.13' \
    "$origin/api/auth/get-session?probe=MUDRA_PREVIEW_QUERY_CANARY" > "$fixture/peer.json"
  python3 - "$fixture/peer.json" "$client" <<'PY'
import json, sys
with open(sys.argv[1]) as file:
    result = json.load(file)
assert result == {
    "peer": [sys.argv[2]], "host": "mudra.example.invalid",
    "forwarded": [None] * 6
}, "Ingress peer or forwarding mismatch"
PY
done
printf '%s\n' 'Two separate peer assertions passed.'
status=$(PROBE_HOST=foreign.example.invalid probe -o /dev/null -w '%{http_code}' "$origin/sign-in")
test "$status" = 421 || { printf 'Foreign Host expected 421, got %s\n' "$status"; exit 1; }
printf '%s\n' 'Foreign Host denied.'
status=$(probe -o /dev/null -w '%{http_code}' "$origin/fixture/inbox/MUDRA_PREVIEW_PATH_CANARY")
test "$status" = 404 || { printf 'Fixture path expected 404, got %s\n' "$status"; exit 1; }
printf '%s\n' 'Fixture route denied.'
probe -o /dev/null -H 'Cookie: fixture=MUDRA_PREVIEW_COOKIE_CANARY' \
  -H 'Authorization: Bearer MUDRA_PREVIEW_AUTH_CANARY' \
  -H 'X-Mudra-CSRF: MUDRA_PREVIEW_CSRF_CANARY' "$origin/api/auth/get-session"
probe -o /dev/null -X MUDRAPREVIEWMETHODCANARY "$origin/api/MUDRA_PREVIEW_PATH_CANARY"
kill "$upstream"; wait "$upstream" 2>/dev/null || true; upstream=''
test "$(probe -o /dev/null -w '%{http_code}' "$origin/api/auth/get-session?probe=MUDRA_PREVIEW_FAILURE_CANARY")" = 502
docker logs "$proxy" >"$fixture/container.log" 2>&1
test -r "$fixture/access.log" && test -r "$fixture/error.log" && test -r "$fixture/container.log"
if grep -E 'MUDRA_PREVIEW_.*CANARY|MUDRAPREVIEWMETHODCANARY' \
  "$fixture/access.log" "$fixture/error.log" "$fixture/container.log"; then
  exit 1
else
  test "$?" = 1
fi
printf '%s\n' 'PREVIEW_NGINX_SYNTHETIC_PASS: TLS, routes, headers, peer replacement, two clients, failure and log canaries.'
