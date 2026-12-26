import type { Pool } from 'mysql2';
import type { RuntimeConfigDb } from '../infrastructure/database/runtime-config-repository.js';
import { createIdentity, type IdentityConfig } from '../domains/identity/identity.js';
import { createAccountCsrf } from '../domains/identity/account-csrf.js';
import { createConfigurationOperator } from '../domains/identity/configuration-operator.js';
import { createPasswordChangeAdmission } from '../domains/identity/password-change-admission.js';
import { createRateLimiter } from '../domains/identity/rate-limit.js';
import {
  createConfigurationService,
  createConfigurationServiceV2,
} from '../domains/runtime-config/configuration-service.js';
import { createRuntimeConfigHttpBoundary } from '../domains/runtime-config/http-boundary.js';
import type { LimitsPolicy } from '../domains/runtime-config/limits.js';
import type { PolicyV2 } from '../domains/runtime-config/retention-policy.js';
import { createRuntimeConfigAdminRouter } from '../domains/runtime-config/admin-router.js';
import { createRuntimeConfigReadRouter } from '../domains/runtime-config/read-router.js';
import type { IdentityPeerMode } from '../domains/identity/http-router.js';

interface Options {
  db: RuntimeConfigDb;
  locks: Pool;
  identity: IdentityConfig;
  ownerId?: string;
  csrfKey: Buffer;
  rateKey: Buffer;
  syntheticPolicy?: LimitsPolicy;
  accountCsrf?: ReturnType<typeof createAccountCsrf>;
  deletionFenceEnabled?: boolean;
}

function boundaryOptions(options: Omit<Options, 'syntheticPolicy'>) {
  const { identity, locks, ownerId, csrfKey, rateKey } = options;
  const csrf =
    options.accountCsrf ??
    createAccountCsrf({
      ...identity,
      key: csrfKey,
      auth: createIdentity(identity),
      ...(options.deletionFenceEnabled ? { authorityPool: locks } : {}),
    });
  return {
    origin: identity.origin,
    ...(ownerId === undefined ? {} : { ownerId }),
    csrf,
    admitProof: createPasswordChangeAdmission(createRateLimiter(identity.database, rateKey)),
    withVerifiedOperator: createConfigurationOperator(
      locks,
      identity,
      ownerId,
      options.deletionFenceEnabled,
    ),
  };
}

// Intentionally has no server, route mount or startup entrypoint.
export function createRuntimeConfigPrototype(options: Options) {
  const limits = createConfigurationService(options.db, options.syntheticPolicy);
  const handle = createRuntimeConfigHttpBoundary({ ...boundaryOptions(options), limits });
  return { handle, limits };
}

type V2Options = Omit<Options, 'syntheticPolicy'> & {
  syntheticPolicy?: (policy: PolicyV2) => boolean;
};

export function createRuntimeConfigPrototypeV2(options: V2Options) {
  const limits = createConfigurationServiceV2(options.db, options.syntheticPolicy);
  const handle = createRuntimeConfigHttpBoundary({
    ...boundaryOptions(options),
    version: 2,
    limits,
  });
  return { handle, limits };
}

type ReadCompositionOptions = Omit<Options, 'syntheticPolicy' | 'accountCsrf'> & {
  accountCsrf: ReturnType<typeof createAccountCsrf>;
  peerMode?: IdentityPeerMode;
  configurationVersion?: 1 | 2;
};

// Reuse the running identity composition and its pools. Admin transport requires an explicit binding.
export async function createRuntimeConfigReadComposition(options: ReadCompositionOptions) {
  const createPrototype =
    options.configurationVersion === 2
      ? createRuntimeConfigPrototypeV2
      : createRuntimeConfigPrototype;
  const { handle, limits } = createPrototype({
    db: options.db,
    locks: options.locks,
    identity: options.identity,
    csrfKey: options.csrfKey,
    rateKey: options.rateKey,
    accountCsrf: options.accountCsrf,
    ...(options.deletionFenceEnabled ? { deletionFenceEnabled: true } : {}),
    ...(options.ownerId === undefined ? {} : { ownerId: options.ownerId }),
  });
  // A new service must read a valid installed snapshot before it can be mounted.
  // Never repair or seed the database on application startup.
  await limits.readAdvisory();
  const lifecycle = createReadLifecycle(async () => {
    await Promise.all([limits.waitForAdvisoryIdle(), limits.waitForHistoryIdle()]);
  });
  const guarded = (request: Request, ip: string) => lifecycle.run(() => handle(request, ip));
  return {
    router: createRuntimeConfigReadRouter(options.identity.origin, guarded, options.peerMode),
    adminRouter:
      options.ownerId === undefined
        ? undefined
        : createRuntimeConfigAdminRouter(options.identity.origin, guarded, options.peerMode),
    limits,
    async checkReady() {
      // Readiness shares the validated five-second advisory snapshot; it does not poll the DB.
      await lifecycle.run(() => limits.readAdvisory());
    },
    stopAndDrain: lifecycle.stopAndDrain,
  };
}

// Stop admission synchronously, then wait for handlers and any DB reads that outlive their response.
export function createReadLifecycle(waitForDatabase: () => Promise<void>) {
  let stopping = false;
  const active = new Set<Promise<unknown>>();

  async function run<T>(operation: () => Promise<T>): Promise<T> {
    if (stopping) throw new Error('Configuration service is stopping');
    const work = Promise.resolve().then(operation);
    active.add(work);
    try {
      return await work;
    } finally {
      active.delete(work);
    }
  }

  async function stopAndDrain(timeoutMs: number): Promise<boolean> {
    if (!Number.isInteger(timeoutMs) || timeoutMs < 0 || timeoutMs > 120000)
      throw new Error('Invalid shutdown budget');
    stopping = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        Promise.allSettled([...active])
          .then(waitForDatabase)
          .then(() => true),
        new Promise<false>((resolve) => {
          timer = setTimeout(() => resolve(false), timeoutMs);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

  return { run, stopAndDrain };
}
