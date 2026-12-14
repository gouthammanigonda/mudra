import { once } from 'node:events';
import { createPool as createLockPool } from 'mysql2';
import { createPool } from 'mysql2/promise';
import { loadConfig } from '../app/config.js';
import { createApp } from '../app/createApp.js';
import { loadIdentityPreviewConfig } from '../app/identity-preview-config.js';
import { createIdentityComposition } from '../domains/identity/identity-composition.js';
import { createResendTransport } from '../domains/identity/resend-transport.js';
import { databasePoolOptions } from '../infrastructure/database/database.js';

async function run() {
  const preview = loadIdentityPreviewConfig();
  const config = loadConfig();
  const options = databasePoolOptions(config);
  const database = createPool(options);
  const locks = createLockPool(options);

  try {
    // Startup checks are read-only. The separate migrator owns all schema changes.
    for (const table of [
      'user',
      'account',
      'session',
      'verification',
      'rate_limit_counter',
      'identity_token_gate',
    ]) {
      await database.query('SELECT 1 FROM ?? LIMIT 0', [table]);
    }
    const identity = createIdentityComposition({
      ...preview,
      database,
      locks,
      transport: createResendTransport(preview.resend),
      peerMode: 'trusted-loopback',
    });
    const app = createApp(async () => {
      await database.query('SELECT 1');
    }, identity.router);
    const server = app.listen(config.PORT, '127.0.0.1');
    server.requestTimeout = 15_000;
    await once(server, 'listening');
    console.info('Identity preview listening on private ingress');
    try {
      const signal = new Promise<void>((resolve) => {
        process.once('SIGTERM', () => resolve());
        process.once('SIGINT', () => resolve());
      });
      await signal;
    } finally {
      const closed = new Promise<void>((resolve) => server.close(() => resolve()));
      const drained = await identity.stopAndDrain(15_000);
      if (!drained) process.exitCode = 1;
      server.closeAllConnections();
      await closed;
    }
  } finally {
    const results = await Promise.allSettled([
      database.end(),
      new Promise<void>((resolve, reject) =>
        locks.end((error) => (error ? reject(error) : resolve())),
      ),
    ]);
    if (results.some((result) => result.status === 'rejected')) process.exitCode = 1;
  }
}

try {
  await run();
} catch {
  console.error('Identity preview failed; inspect private deployment configuration');
  process.exitCode = 1;
}
