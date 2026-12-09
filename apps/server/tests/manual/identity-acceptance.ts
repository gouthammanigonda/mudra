import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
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
      google: { clientId: env.MUDRA_TEST_GOOGLE_ID, clientSecret: env.MUDRA_TEST_GOOGLE_SECRET },
      transport: createAcceptanceMailTransport(env.MUDRA_TEST_RESEND_KEY, env.MUDRA_TEST_INBOX),
    });
    const app = createApp(async () => {
      await database.query('SELECT 1');
    }, identity.router);
    const server = createServer(tls, app);
    server.requestTimeout = 15_000;
    const stop = () => server.close();
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    try {
      server.listen(config.PORT, host);
      await once(server, 'listening');
      console.log('Identity acceptance ready at ' + origin);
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
