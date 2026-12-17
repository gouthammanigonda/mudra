#!/usr/bin/env bash
# Disposable CI-only TLS database and production preview image. No live provider calls.
set -euo pipefail
test "$CI" = true && test "$GITHUB_ACTIONS" = true
image="mudra-preview:$GITHUB_SHA"
fixture=$(mktemp -d)
db=mudra-preview-db-ci
api=mudra-preview-api-ci
proxy=mudra-preview-proxy-ci
cleanup() {
  docker rm -f "$proxy" "$api" "$db" >/dev/null 2>&1 || true
  rm -rf "$fixture"
}
trap cleanup EXIT
chmod 755 "$fixture"
mkdir "$fixture/proxy"
openssl req -new -newkey rsa:2048 -nodes -x509 -days 1 -sha256 \
  -subj /CN=Mudra-Preview-DB-CA -addext basicConstraints=critical,CA:TRUE \
  -addext keyUsage=critical,keyCertSign,cRLSign -keyout "$fixture/ca.key" -out "$fixture/ca.pem" 2>/dev/null
openssl req -new -newkey rsa:2048 -nodes -subj /CN=mudra-preview-db.test \
  -keyout "$fixture/server-key.pem" -out "$fixture/server.csr" 2>/dev/null
printf '%s\n' 'basicConstraints=critical,CA:FALSE' 'keyUsage=critical,digitalSignature,keyEncipherment' \
  'extendedKeyUsage=serverAuth' 'subjectAltName=DNS:mudra-preview-db.test' > "$fixture/ext.cnf"
openssl x509 -req -in "$fixture/server.csr" -CA "$fixture/ca.pem" -CAkey "$fixture/ca.key" \
  -CAcreateserial -days 1 -sha256 -extfile "$fixture/ext.cnf" -out "$fixture/server.pem"
chmod 644 "$fixture/ca.pem" "$fixture/server.pem" "$fixture/server-key.pem"
docker run -d --name "$db" -p 127.0.0.1::3306 \
  -e MYSQL_ROOT_PASSWORD=synthetic-root-only -e MYSQL_DATABASE=mudra_preview_test \
  -v "$fixture:/tls:ro" mysql:8.4 \
  --ssl-ca=/tls/ca.pem --ssl-cert=/tls/server.pem --ssl-key=/tls/server-key.pem \
  --require-secure-transport=ON >/dev/null
ready=0
for attempt in $(seq 1 60); do
  if docker exec "$db" mysql --protocol=tcp -h127.0.0.1 --ssl-mode=REQUIRED \
    -uroot -psynthetic-root-only -e 'SELECT 1' >/dev/null 2>&1; then ready=1; break; fi
  sleep 2
done
test "$ready" = 1
docker exec -i "$db" mysql -uroot -psynthetic-root-only <<'SQL'
CREATE USER 'preview_migrator'@'%' IDENTIFIED BY 'synthetic-migrator-only' REQUIRE SSL;
CREATE USER 'preview_app'@'%' IDENTIFIED BY 'synthetic-runtime-only' REQUIRE SSL;
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES, DROP ON mudra_preview_test.* TO 'preview_migrator'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON mudra_preview_test.* TO 'preview_app'@'%';
SQL
port=$(docker port "$db" 3306/tcp | sed 's/.*://')
umask 077
printf '%s\n' "DB_PORT=$port" DB_HOST=mudra-preview-db.test DB_NAME=mudra_preview_test \
  DB_USER=preview_app DB_PASSWORD=synthetic-runtime-only DB_TLS_CA_FILE=/run/mudra/db-ca.pem \
  PORT=13001 NODE_ENV=production NODE_OPTIONS=--max-old-space-size=96 \
  MUDRA_PREVIEW_ENABLED=1 MUDRA_PUBLIC_ORIGIN=https://mudra.example.invalid \
  "MUDRA_AUTH_SECRET=$(openssl rand -hex 32)" "MUDRA_GATE_KEY=$(openssl rand -hex 32)" \
  "MUDRA_RATE_KEY=$(openssl rand -hex 32)" "MUDRA_CSRF_KEY=$(openssl rand -hex 32)" \
  MUDRA_GOOGLE_ID=fixture.apps.googleusercontent.com MUDRA_GOOGLE_SECRET=synthetic-google \
  MUDRA_RESEND_KEY=synthetic-mail MUDRA_RESEND_FROM=no-reply@example.invalid > "$fixture/runtime.env"
printf '%s\n' "DB_PORT=$port" DB_HOST=mudra-preview-db.test DB_NAME=mudra_preview_test \
  DB_USER=preview_migrator DB_PASSWORD=synthetic-migrator-only DB_TLS_CA_FILE=/run/mudra/db-ca.pem \
  NODE_ENV=production > "$fixture/migrator.env"
umask 022
runtime_flags=(--network host --add-host mudra-preview-db.test:127.0.0.1
  --user 1000:1000 --init --read-only --cap-drop ALL --security-opt no-new-privileges:true
  --memory 192m --memory-swap 192m --cpus 0.5 --pids-limit 64
  -v "$fixture/ca.pem:/run/mudra/db-ca.pem:ro")
run_image() { docker run --rm "${runtime_flags[@]}" "$@"; }
# Fail before serving when the runtime schema is absent.
set +e
output=$(run_image --env-file "$fixture/runtime.env" "$image" 2>&1)
status=$?
set -e
test "$status" = 1
test "$output" = 'Identity preview failed; inspect private deployment configuration'
run_image --env-file "$fixture/migrator.env" "$image" \
  node dist/entrypoints/migrate.js > "$fixture/migrate.log"
grep -F '"applied":6' "$fixture/migrate.log"
run_image --env-file "$fixture/migrator.env" "$image" \
  node dist/entrypoints/migrate.js > "$fixture/repeat.log"
grep -F '"applied":0' "$fixture/repeat.log"
run_image -i --env-file "$fixture/runtime.env" "$image" node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { createPool as createLockPool } from 'mysql2';
import { createPool } from 'mysql2/promise';
import { loadConfig } from './dist/app/config.js';
import { databasePoolOptions } from './dist/infrastructure/database/database.js';
const options = databasePoolOptions(loadConfig());
const data = createPool(options);
const lock = createLockPool(options).promise();
try {
  for (const pool of [data, lock]) {
    const [rows] = await pool.query("SHOW SESSION STATUS LIKE 'Ssl_cipher'");
    assert.ok(rows[0]?.Value);
    await assert.rejects(pool.query('CREATE TABLE forbidden_preview_ddl (id INT)'), { code: 'ER_TABLEACCESS_DENIED_ERROR' });
  }
  console.log('PREVIEW_BOTH_TLS_POOLS_PASS');
} finally {
  await Promise.all([data.end(), lock.end()]);
}
JS
docker create --name "$api" "${runtime_flags[@]}" --env-file "$fixture/runtime.env" "$image" >/dev/null
docker cp "$api:/app/preview-web" "$fixture/proxy/preview-web"
chmod -R a+rX "$fixture/proxy/preview-web"
cp deploy/preview/nginx.rehearsal.conf "$fixture/proxy/nginx.conf"
openssl req -new -newkey rsa:2048 -nodes -x509 -days 1 -sha256 \
  -subj /CN=mudra.example.invalid -addext subjectAltName=DNS:mudra.example.invalid \
  -keyout "$fixture/proxy/key.pem" -out "$fixture/proxy/cert.pem" 2>/dev/null
docker start "$api" >/dev/null
wait_api() {
  for attempt in $(seq 1 30); do
    if curl --silent --fail --max-time 2 http://127.0.0.1:13001/api/v1/health/ready >/dev/null; then return; fi
    sleep 1
  done
  printf '%s\n' 'Preview readiness failed' >&2
  return 1
}
wait_api
test "$(curl -s -o /dev/null -w '%{http_code}' -H 'X-Mudra-CSRF: bootstrap' \
  http://127.0.0.1:13001/api/auth/get-session)" = 403
test "$(curl -s -o /dev/null -w '%{http_code}' -H 'X-Mudra-Ingress-Peer: 192.0.2.1' \
  -H 'X-Mudra-Ingress-Peer: 192.0.2.2' -H 'X-Mudra-CSRF: bootstrap' \
  http://127.0.0.1:13001/api/auth/get-session)" = 403
test "$(ss -lntH '( sport = :13001 )' | awk '{print $4}')" = '127.0.0.1:13001'
docker run -d --name "$proxy" --network host --user "$(id -u):$(id -g)" --entrypoint nginx \
  -v "$fixture/proxy:/fixture" nginx:1.26.3-alpine \
  -p /fixture/ -c nginx.conf -e /fixture/error.log -g 'daemon off;' >/dev/null
origin=https://mudra.example.invalid:14443
probe() {
  curl --silent --show-error --noproxy '*' --max-time 8 \
    --resolve mudra.example.invalid:14443:127.0.0.1 --cacert "$fixture/proxy/cert.pem" \
    -H 'Host: mudra.example.invalid' "$@"
}
ready=0
for attempt in $(seq 1 15); do
  if probe --fail "$origin/api/v1/health/ready" >/dev/null 2>&1; then ready=1; break; fi
  sleep 1
done
test "$ready" = 1
probe --fail "$origin/sign-in" > "$fixture/index.html"
asset=$(grep -oE 'src="/assets/[^"]+\.js"' "$fixture/index.html" | cut -d '"' -f 2)
test -n "$asset"
probe --fail "$origin$asset" >/dev/null
test "$(probe -o /dev/null -w '%{http_code}' -H 'Origin: https://foreign.example.invalid' \
  -H 'X-Mudra-CSRF: bootstrap' "$origin/api/auth/get-session")" = 403
test "$(probe -o /dev/null -w '%{http_code}' "$origin/api/auth/get-session")" = 403
printf '%s\n' 'Actual preview assets, readiness and rejection checks passed.'
# Seed a disposable counter at 119/120 near the beginning of the approved minute window.
# The real API must charge the final slot, deny the next and preserve independent peer scope.
run_image -i --env-file "$fixture/runtime.env" "$image" node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createPool } from 'mysql2/promise';
import { loadConfig } from './dist/app/config.js';
import { databasePoolOptions } from './dist/infrastructure/database/database.js';
const pool = createPool(databasePoolOptions(loadConfig()));
try {
  let now = 0;
  for (let i = 0; i < 65; i++) {
    const [rows] = await pool.query('SELECT FLOOR(UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3))) AS nowSeconds');
    now = Number(rows[0]?.nowSeconds);
    if (now % 60 < 15) break;
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  assert.ok(now > 0 && now % 60 < 15);
  const start = now - now % 60;
  const policy = 'session-read-ip-v1';
  const digest = createHmac('sha256', Buffer.from(process.env.MUDRA_RATE_KEY, 'hex'))
    .update(JSON.stringify([policy, '127.0.0.2'])).digest();
  await pool.execute(
    'INSERT INTO rate_limit_counter (policy, scope_digest, window_start, count, expires_at) VALUES (?, ?, FROM_UNIXTIME(?), 119, FROM_UNIXTIME(?))',
    [policy, digest, start, start + 60]);
  console.log('Disposable quota fixture seeded');
} finally { await pool.end(); }
JS
session() {
  probe --interface "$1" -H 'X-Mudra-CSRF: bootstrap' \
    -H 'X-Mudra-Ingress-Peer: 198.51.100.9' -H 'X-Forwarded-For: 198.51.100.10' \
    -D "$fixture/session.headers" -o "$fixture/session.json" -w '%{http_code}' \
    "$origin/api/auth/get-session"
}
test "$(session 127.0.0.2)" = 200
python3 - "$fixture/session.json" <<'PY'
import json, sys
assert json.load(open(sys.argv[1])) == {"data": None}
PY
test "$(session 127.0.0.2)" = 429
grep -Ei '^retry-after: [1-9][0-9]*' "$fixture/session.headers"
python3 - "$fixture/session.json" <<'PY'
import json, sys
assert json.load(open(sys.argv[1]))["error"]["code"] == "RATE_LIMIT"
PY
test "$(session 127.0.0.3)" = 200
docker stop --time 25 "$api" >/dev/null
test "$(docker inspect --format '{{.State.ExitCode}} {{.State.OOMKilled}}' "$api")" = '0 false'
docker start "$api" >/dev/null
wait_api
test "$(session 127.0.0.2)" = 429
test "$(session 127.0.0.3)" = 200
# Use the library to create a verified fixture account in the disposable schema.
# No production verification bypass, mail request, provider request or new API endpoint.
run_image -i --env-file "$fixture/runtime.env" "$image" node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { createPool } from 'mysql2/promise';
import { loadConfig } from './dist/app/config.js';
import { databasePoolOptions } from './dist/infrastructure/database/database.js';
import { createIdentity } from './dist/domains/identity/identity.js';
const database = createPool(databasePoolOptions(loadConfig()));
const origin = process.env.MUDRA_PUBLIC_ORIGIN;
const email = 'preview-browser@example.invalid';
try {
  assert.equal(process.env.DB_NAME, 'mudra_preview_test');
  const auth = createIdentity({ database, origin, secret: process.env.MUDRA_AUTH_SECRET });
  const response = await auth.handler(new Request(origin + '/api/auth/sign-up/email', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Preview Browser Fixture', email, password: 'Synthetic-preview-browser-123' }),
  }));
  assert.equal(response.status, 200);
  const [result] = await database.execute('UPDATE `user` SET emailVerified = TRUE WHERE email = ?', [email]);
  assert.equal(result.affectedRows, 1);
  await database.execute('DELETE FROM session WHERE userId IN (SELECT id FROM `user` WHERE email = ?)', [email]);
} finally { await database.end(); }
JS
# Run Chromium at the exact canonical HTTPS origin via a local resolver mapping.
# Curl already verified the disposable certificate explicitly; browser cert bypass is fixture-only.
(
  cd apps/web
  node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
const origin = 'https://mudra.example.invalid';
const email = 'preview-browser@example.invalid';
const password = 'Synthetic-preview-browser-123';
const browser = await chromium.launch({
  args: ['--no-proxy-server', '--host-resolver-rules=MAP mudra.example.invalid:443 127.0.0.1:14443'],
});
const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 900 } });
const errors = [];
try {
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === origin ? route.continue() : route.abort();
  });
  await context.addInitScript(() => {
    window.__previewViolations = [];
    document.addEventListener('securitypolicyviolation', event => {
      if (event.disposition === 'enforce') window.__previewViolations.push(event.effectiveDirective);
    });
  });
  const page = await context.newPage();
  page.on('pageerror', () => errors.push('pageerror'));
  const session = () => page.evaluate(async () => {
    const response = await fetch('/api/auth/get-session', { headers: { 'X-Mudra-CSRF': 'bootstrap' }, cache: 'no-store' });
    return { status: response.status, data: (await response.json()).data, cache: response.headers.get('cache-control') };
  });
  async function checkPage(path, width) {
    await page.setViewportSize({ width, height: 900 });
    const response = await page.goto(origin + path);
    assert.equal(response.status(), 200);
    assert.match(response.headers()['content-security-policy'], /script-src 'self'/);
    assert.match(response.headers()['cache-control'], /no-store/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const scope = page.locator('.mudra-scope');
    assert.equal(await scope.evaluate(node => node.scrollWidth <= node.clientWidth), true);
    assert.deepEqual(await page.evaluate(() => window.__previewViolations), []);
  }
  for (const width of [320, 1440]) {
    for (const path of ['/sign-in', '/register', '/verify-email', '/forgot-password', '/reset-password#token=synthetic-preview-fragment']) {
      await checkPage(path, width);
      if (path.startsWith('/reset-password')) {
        await expect(page).toHaveURL(origin + '/reset-password');
        await expect(page.getByLabel('New password')).toBeVisible();
      }
    }
  }
  await page.goto(origin + '/dashboard');
  await expect(page).toHaveURL(origin + '/sign-in');
  assert.equal((await session()).data, null);
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel(/^Password\b/).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(origin + '/dashboard', { timeout: 20000 });
  await expect(page.getByRole('heading', { name: 'Signed in and verified' })).toBeVisible();
  const signedIn = await session();
  assert.equal(signedIn.status, 200);
  assert.equal(signedIn.data.user.email, email);
  assert.equal(signedIn.data.user.emailVerified, true);
  assert.match(signedIn.cache, /no-store/);
  const cookie = (await context.cookies(origin)).find(c => c.name.includes('session_token'));
  assert.ok(cookie?.httpOnly && cookie.secure && cookie.sameSite === 'Lax' && cookie.path === '/');
  assert.equal(await page.evaluate(name => document.cookie.includes(name + '='), cookie.name), false);
  const other = await browser.newContext({ ignoreHTTPSErrors: true });
  try {
    const otherPage = await other.newPage();
    await otherPage.goto(origin + '/dashboard');
    await expect(otherPage).toHaveURL(origin + '/sign-in');
  } finally { await other.close(); }
  await page.getByRole('link', { name: 'Profile settings' }).click();
  await expect(page.getByLabel('Full name')).toHaveValue('Preview Browser Fixture');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  assert.deepEqual(await page.evaluate(() => window.__previewViolations), []);
  await page.getByRole('button', { name: /^Account menu/ }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(origin + '/sign-in');
  assert.equal((await session()).data, null);
  assert.deepEqual(errors, []);
  // Actual browser enforcement, not merely presence of a header.
  await page.evaluate(() => {
    const script = document.createElement('script');
    script.textContent = 'window.__previewInlineRan = true';
    document.body.append(script);
  });
  await expect.poll(() => page.evaluate(() => window.__previewViolations.includes('script-src-elem'))).toBe(true);
  assert.equal(await page.evaluate(() => window.__previewInlineRan === true), false);
  console.log('PREVIEW_BROWSER_CSP_PASS: actual React routes, reflow, fragment removal, login, secure cookie, isolation, dialog, logout and enforced inline-script denial.');
} finally {
  await context.close();
  await browser.close();
}
JS
)
docker stop --time 25 "$api" >/dev/null
test "$(docker inspect --format '{{.State.ExitCode}} {{.State.OOMKilled}}' "$api")" = '0 false'
test "$(probe -o /dev/null -w '%{http_code}' \
  -H 'Cookie: fixture=MUDRA_PREVIEW_RUNTIME_COOKIE_CANARY' \
  "$origin/api/MUDRA_PREVIEW_RUNTIME_PATH_CANARY?probe=MUDRA_PREVIEW_RUNTIME_QUERY_CANARY")" = 502
docker logs "$api" > "$fixture/app.log" 2>&1
docker logs "$proxy" > "$fixture/proxy.log" 2>&1
test -r "$fixture/proxy/access.log" && test -r "$fixture/proxy/error.log"
if grep -Eq 'MUDRA_PREVIEW_RUNTIME_.*CANARY|synthetic-runtime-only|synthetic-mail|synthetic-google' \
  "$fixture/app.log" "$fixture/proxy.log" "$fixture/proxy/access.log" "$fixture/proxy/error.log"; then
  printf '%s\n' 'Sensitive synthetic canary detected' >&2
  exit 1
else
  test "$?" = 1
fi
printf '%s\n' 'PREVIEW_REAL_DB_PROXY_PASS: TLS pools, migrated startup, actual assets, Origin/CSRF denial, peer quota separation, restart persistence, shutdown and safe logs.'
