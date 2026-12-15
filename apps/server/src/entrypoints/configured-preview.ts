import { once } from 'node:events';
import { Kysely, MysqlDialect } from 'kysely';
import { createPool } from 'mysql2';
import { loadConfig } from '../app/config.js';
import { createConfiguredServer } from '../app/configured-server.js';
import { stopConfiguredProcess } from '../app/configured-process.js';
import { loadIdentityPreviewConfig } from '../app/identity-preview-config.js';
import { createResendTransport } from '../domains/identity/resend-transport.js';
import { databasePoolOptions } from '../infrastructure/database/database.js';

// Explicit candidate entrypoint. Existing deployment commands do not invoke this file.
async function run() {
  const preview = loadIdentityPreviewConfig();
  const config = loadConfig();
  const options = databasePoolOptions(config);
  const pool = createPool(options);
  const database = pool.promise();
  const locks = createPool(options);
  const db = new Kysely<Record<string, never>>({ dialect: new MysqlDialect({ pool }) });
  let stopping = false;
  let signal!: () => void;
  const stopped = new Promise<void>((resolve) => {
    signal = resolve;
  });
  const stop = () => {
    stopping = true;
    signal();
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);

  try {
    // No migrations, provider calls or public listener during composition.
    const configured = await createConfiguredServer({
      ...preview,
      db,
      database,
      locks,
      transport: createResendTransport(preview.resend),
      peerMode: 'trusted-loopback',
      ...(config.MUDRA_CONFIG_OWNER_USER_ID === undefined
        ? {}
        : { ownerId: config.MUDRA_CONFIG_OWNER_USER_ID }),
    });
    const server = stopping ? undefined : configured.app.listen(config.PORT, '127.0.0.1');
    if (server) {
      server.requestTimeout = 15000;
      await once(server, 'listening');
      console.info('Configured preview listening on private ingress');
    }
    await stopped;
    const drained = await stopConfiguredProcess(
      {
        ...(server ? { server } : {}),
        stopAndDrain: configured.stopAndDrain,
        async closePools() {
          // The Kysely dialect owns the shared normal pool. Do not also call database.end().
          const results = await Promise.allSettled([
            db.destroy(),
            new Promise<void>((resolve, reject) =>
              locks.end((error) => (error ? reject(error) : resolve())),
            ),
          ]);
          if (results.some((result) => result.status === 'rejected'))
            throw new Error('Pool shutdown failed');
        },
      },
      15000,
    );
    if (!drained) throw new Error('Configured process did not drain');
  } finally {
    process.off('SIGTERM', stop);
    process.off('SIGINT', stop);
  }
}

try {
  await run();
} catch {
  // Startup failure or an incomplete drain may leave unresolved DB work.
  // Exit unsuccessfully instead of reporting a clean pool shutdown.
  console.error('Configured preview failed; inspect private deployment configuration');
  process.exit(1);
}
