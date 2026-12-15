import type { RuntimeConfigDb } from '../infrastructure/database/runtime-config-repository.js';
import { createIdentityComposition } from '../domains/identity/identity-composition.js';
import { createApp } from './createApp.js';
import {
  createReadLifecycle,
  createRuntimeConfigReadComposition,
} from './runtime-config-prototype.js';

type Options = Parameters<typeof createIdentityComposition>[0] & {
  db: RuntimeConfigDb;
};

// Controlled application startup. The caller owns the existing pools and the HTTP listener.
export async function createConfiguredServer(options: Options) {
  for (const table of [
    'user',
    'account',
    'session',
    'verification',
    'rate_limit_counter',
    'identity_token_gate',
  ]) {
    await options.database.query('SELECT 1 FROM ?? LIMIT 0', [table]);
  }
  const identity = createIdentityComposition(options);
  const configuration = await createRuntimeConfigReadComposition({
    db: options.db,
    locks: options.locks,
    identity: options,
    csrfKey: options.csrfKey,
    rateKey: options.rateKey,
    accountCsrf: identity.csrf,
    ...(options.peerMode === undefined ? {} : { peerMode: options.peerMode }),
  });
  // Track the existing identity database readiness probe through the same shutdown deadline.
  const readiness = createReadLifecycle(async () => {});
  const app = createApp(
    () =>
      readiness.run(async () => {
        await configuration.checkReady();
        await options.database.query('SELECT 1');
      }),
    identity.router,
    configuration.router,
  );

  return {
    app,
    async stopAndDrain(timeoutMs: number) {
      if (!Number.isInteger(timeoutMs) || timeoutMs < 0 || timeoutMs > 120000)
        throw new Error('Invalid shutdown budget');
      // Close admission to every component before awaiting any drain result.
      const results = await Promise.allSettled([
        readiness.stopAndDrain(timeoutMs),
        configuration.stopAndDrain(timeoutMs),
        identity.stopAndDrain(timeoutMs),
      ]);
      return results.every((result) => result.status === 'fulfilled' && result.value);
    },
  };
}
