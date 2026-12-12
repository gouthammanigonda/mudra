import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createServer } from 'node:https';
import { createPool as createLockPool } from 'mysql2';
import { createPool } from 'mysql2/promise';
import { z } from 'zod';
import { loadConfig } from '../../src/app/config.js';
import { createApp } from '../../src/app/createApp.js';
import { createIdentityComposition } from '../../src/domains/identity/identity-composition.js';
import { createAcceptanceMailTransport } from './resend-transport.js';

const host = '127.0.0.1';
const settings = z.object({
  MUDRA_TEST_TLS_CERT: z.string().min(1),
  MUDRA_TEST_TLS_KEY: z.string().min(1),
  MUDRA_TEST_MODE: z.enum(['live', 'local']).default('live'),
  MUDRA_TEST_WEB: z.enum(['0', '1']).default('0'),
});
const liveSettings = z.object({
  MUDRA_TEST_GOOGLE_ID: z.string().min(1),
  MUDRA_TEST_GOOGLE_SECRET: z.string().min(1),
  MUDRA_TEST_RESEND_KEY: z.string().min(1),
  MUDRA_TEST_INBOX: z.email().transform((email) => email.toLowerCase()),
});

async function run() {
  const config = loadConfig();
  const result = settings.safeParse(process.env);
  if (!result.success) throw new Error('Invalid acceptance settings');
  if (config.DB_HOST !== host || config.DB_NAME !== 'mudra_test') {
    throw new Error('The acceptance runner requires a dedicated loopback mudra_test database');
  }

  const env = result.data;
  const local = env.MUDRA_TEST_MODE === 'local';
  const serveWeb = env.MUDRA_TEST_WEB === '1';
  if (serveWeb && !local && (process.env.MUDRA_TEST_MODE !== 'live' || config.PORT !== 3443)) {
    throw new Error('Live web acceptance requires explicit opt-in on the registered HTTPS port');
  }
  const live = local ? undefined : liveSettings.parse(process.env);
  const tls = {
    cert: await readFile(env.MUDRA_TEST_TLS_CERT),
    key: await readFile(env.MUDRA_TEST_TLS_KEY),
  };
  const origin = new URL('https://' + host + ':' + config.PORT).origin;
  const poolOptions = {
    host,
    port: config.DB_PORT,
    database: config.DB_NAME,
    user: config.DB_USER,
    password: config.DB_PASSWORD,
    timezone: 'Z',
    connectTimeout: 3000,
  };
  const database = createPool({ ...poolOptions, connectionLimit: 8 });
  const locks = createLockPool({ ...poolOptions, connectionLimit: 4 });

  try {
    await database.query('SELECT 1 FROM `user` LIMIT 0');
    const identity = createIdentityComposition({
      database,
      locks,
      origin,
      secret: randomBytes(32).toString('hex'),
      gateKey: randomBytes(32),
      rateKey: randomBytes(32),
      csrfKey: randomBytes(32),
      ...(live
        ? {
            google: {
              clientId: live.MUDRA_TEST_GOOGLE_ID,
              clientSecret: live.MUDRA_TEST_GOOGLE_SECRET,
            },
          }
        : {}),
      // Local mode never sends mail or claims successful delivery.
      transport: live
        ? createAcceptanceMailTransport(live.MUDRA_TEST_RESEND_KEY, live.MUDRA_TEST_INBOX)
        : async () => 'rejected',
    });
    const app = createApp(async () => {
      await database.query('SELECT 1');
    }, identity.router);
    const web = express();
    web.disable('x-powered-by');
    if (serveWeb) {
      const authority = new URL(origin).host;
      const webBuild = new URL('../../../web/dist-identity-acceptance/', import.meta.url);
      const dist = fileURLToPath(webBuild);
      const index = fileURLToPath(new URL('index.html', webBuild));
      // Fail startup if the frontend has not been built; only serve the fixed dist directory.
      await readFile(index);
      web.use((req, res, next) => {
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Referrer-Policy', 'no-referrer');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        if (req.headers.host !== authority) {
          res.status(421).end();
          return;
        }
        if (/^\/api(?:\/|\?|$)/i.test(req.originalUrl)) app(req, res);
        else next();
      });
      web.use(
        express.static(dist, {
          cacheControl: false,
          dotfiles: 'deny',
          index: false,
          redirect: false,
        }),
      );
      web.get('/{*path}', (_req, res) => res.sendFile(index, { cacheControl: false }));
    } else {
      web.use(app);
    }
    const server = createServer(tls, web);
    server.requestTimeout = 15_000;
    const stop = () => server.close();
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    try {
      server.listen(config.PORT, host);
      await once(server, 'listening');
      console.log((local ? 'Local identity ready at ' : 'Identity acceptance ready at ') + origin);
      await once(server, 'close');
    } finally {
      process.off('SIGINT', stop);
      process.off('SIGTERM', stop);
      if (!(await identity.stopAndDrain(15_000))) process.exitCode = 1;
    }
  } finally {
    const ended = await Promise.allSettled([
      database.end(),
      new Promise<void>((resolve, reject) =>
        locks.end((error) => (error ? reject(error) : resolve())),
      ),
    ]);
    if (ended.some((result) => result.status === 'rejected')) process.exitCode = 1;
  }
}

try {
  await run();
} catch {
  console.error(
    'Identity acceptance startup failed. Check the test settings, certificate and migrated database.',
  );
  process.exitCode = 1;
}
