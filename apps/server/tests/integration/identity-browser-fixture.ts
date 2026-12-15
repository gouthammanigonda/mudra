import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createPool as createLockPool } from 'mysql2';
import { createPool } from 'mysql2/promise';
import { createApp } from '../../src/app/createApp.js';
import { identityFixturePoolOptions } from './identity-fixture-database.js';
import { createIdentityComposition } from '../../src/domains/identity/identity-composition.js';

const origin = 'https://127.0.0.1:3443';
const hosted = process.env.MUDRA_HOSTED_IDENTITY_FIXTURE === '1';
const clientId = 'synthetic-browser.apps.googleusercontent.com';
const frontendEmail = 'browser-frontend@example.invalid';
const frontendGoogleEmail = 'browser-frontend-google@example.invalid';
const ownerEmail = 'browser-owner@example.invalid';
const googleEmail = 'browser-google@example.invalid';
const restrictedEmail = 'browser-restricted@example.invalid';
const options = identityFixturePoolOptions();
const database = createPool(options);
const locks = createLockPool(options);
const mailbox = new Map<string, string>();
const identity = createIdentityComposition({
  database,
  locks,
  origin,
  secret: randomBytes(32).toString('hex'),
  gateKey: randomBytes(32),
  rateKey: randomBytes(32),
  csrfKey: randomBytes(32),
  google: { clientId, clientSecret: 'synthetic-browser-only' },
  transport: async (mail) => {
    if (mail.to !== ownerEmail && mail.to !== restrictedEmail && mail.to !== frontendEmail) {
      return 'rejected';
    }
    const value = mail.text.split('\n\n')[1];
    if (!value) return 'rejected';
    const url = new URL(value);
    if (url.origin !== origin || url.search || !url.hash) return 'rejected';
    if (url.pathname === '/verify-email') {
      const purpose =
        mail.to === restrictedEmail
          ? 'restricted-verify'
          : mail.to === frontendEmail
            ? 'frontend-verify'
            : 'verify';
      mailbox.set(purpose, url.href);
    } else if (url.pathname === '/reset-password') {
      mailbox.set(mail.to === frontendEmail ? 'frontend-reset' : 'reset', url.href);
    } else return 'rejected';
    return 'accepted';
  },
});

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = {
  ...publicKey.export({ format: 'jwk' }),
  kid: 'browser-fixture',
  alg: 'RS256',
  use: 'sig',
};
const originalFetch = globalThis.fetch;
const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

// All provider traffic is synthetic. No external network or real credentials are allowed.
globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  if (request.url === 'https://www.googleapis.com/oauth2/v3/certs')
    return Response.json({ keys: [jwk] });
  if (request.url !== 'https://oauth2.googleapis.com/token' || request.method !== 'POST')
    throw new Error('Unexpected browser fixture outbound request');
  const form = new URLSearchParams(await request.text());
  const code = form.get('code') ?? '';
  const match = /^(signin|link|restricted|frontend)\.([A-Za-z0-9_-]{43})$/.exec(code);
  const verifier = form.get('code_verifier');
  if (
    !match ||
    !verifier ||
    form.get('redirect_uri') !== origin + '/api/auth/callback/google' ||
    createHash('sha256').update(verifier).digest('base64url') !== match[2]
  )
    return Response.json({ error: 'invalid_grant' }, { status: 400 });
  const linking = match[1] === 'link';
  const restricted = match[1] === 'restricted';
  const frontend = match[1] === 'frontend';
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: 'https://accounts.google.com',
    aud: clientId,
    sub: 'browser-google-' + match[1],
    email: linking
      ? ownerEmail
      : restricted
        ? restrictedEmail
        : frontend
          ? frontendGoogleEmail
          : googleEmail,
    email_verified: true,
    ...(restricted ? {} : { hd: 'example.invalid' }),
    name: 'Synthetic browser identity',
    iat: now,
    exp: now + 300,
  };
  const unsigned = encode({ alg: 'RS256', kid: jwk.kid }) + '.' + encode(claims);
  return Response.json({
    id_token:
      unsigned + '.' + sign('RSA-SHA256', Buffer.from(unsigned), privateKey).toString('base64url'),
    access_token: 'synthetic-browser-access',
    token_type: 'Bearer',
    expires_in: 300,
    scope: 'openid email profile',
  });
};

const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});
app.get('/fixture/ready', async (_req, res) => {
  await database.query('SELECT 1');
  res.sendStatus(204);
});
// Test-only in-memory inbox. Never mounted by the production entry point.
app.get('/fixture/inbox/:purpose', (req, res) => {
  const value = mailbox.get(req.params.purpose);
  if (!value) {
    res.sendStatus(404);
    return;
  }
  res.json({ url: value });
});
const webBuild = new URL(
  hosted ? '../../../identity-web/' : '../../../web/dist-identity-acceptance/',
  import.meta.url,
);
const webIndex = fileURLToPath(new URL('index.html', webBuild));
app.use(
  '/assets',
  express.static(fileURLToPath(new URL('assets/', webBuild)), {
    dotfiles: 'deny',
    index: false,
  }),
);
app.get(
  [
    '/',
    '/dashboard',
    '/sign-in',
    '/register',
    '/verify-email',
    '/forgot-password',
    '/reset-password',
    '/settings/profile',
  ],
  (req, res) => {
    // Existing raw API browser cases retain their inert HTML surface.
    if (req.get('X-Mudra-Test-Web') === 'react') {
      res.sendFile(webIndex);
      return;
    }
    res
      .type('html')
      .send(
        '<!doctype html><html lang="en"><title>Identity acceptance fixture</title><main>Test-only browser surface</main></html>',
      );
  },
);
app.use(
  createApp(async () => {
    await database.query('SELECT 1');
  }, identity.router),
);

const server = hosted ? app.listen(3444, '127.0.0.1') : listenDirectly();

function listenDirectly() {
  // A disposable certificate is used only by the isolated browser test.
  const temporary = mkdtempSync(join(tmpdir(), 'mudra-identity-browser-'));
  let cert: Buffer;
  let key: Buffer;
  try {
    const certPath = join(temporary, 'cert.pem');
    const keyPath = join(temporary, 'key.pem');
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-days',
        '1',
        '-subj',
        '/CN=127.0.0.1',
        '-addext',
        'subjectAltName=IP:127.0.0.1',
        '-keyout',
        keyPath,
        '-out',
        certPath,
      ],
      { stdio: 'ignore' },
    );
    cert = readFileSync(certPath);
    key = readFileSync(keyPath);
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
  return createServer({ cert, key }, app).listen(3443, '127.0.0.1');
}
let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  server.close();
  const drained = await identity.stopAndDrain(15000);
  assert.equal(drained, true);
  globalThis.fetch = originalFetch;
  await new Promise<void>((resolve, reject) =>
    locks.end((error) => (error ? reject(error) : resolve())),
  );
  await database.end();
}
for (const signal of ['SIGTERM', 'SIGINT'] as const)
  process.on(signal, () => {
    void stop().catch(() => {
      process.exitCode = 1;
    });
  });
