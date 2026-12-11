import type { Pool } from 'mysql2';
import type { RuntimeConfigDb } from '../infrastructure/database/runtime-config-repository.js';
import { createIdentity, type IdentityConfig } from '../domains/identity/identity.js';
import { createAccountCsrf } from '../domains/identity/account-csrf.js';
import { createConfigurationOperator } from '../domains/identity/configuration-operator.js';
import { createPasswordChangeAdmission } from '../domains/identity/password-change-admission.js';
import { createRateLimiter } from '../domains/identity/rate-limit.js';
import { createConfigurationService } from '../domains/runtime-config/configuration-service.js';
import { createRuntimeConfigHttpBoundary } from '../domains/runtime-config/http-boundary.js';
import type { LimitsPolicy } from '../domains/runtime-config/limits.js';

interface Options {
  db: RuntimeConfigDb;
  locks: Pool;
  identity: IdentityConfig;
  ownerId?: string;
  csrfKey: Buffer;
  rateKey: Buffer;
  syntheticPolicy?: LimitsPolicy;
}

// Intentionally has no server, route mount or startup entrypoint.
export function createRuntimeConfigPrototype(options: Options) {
  const { identity, locks, db, ownerId, csrfKey, rateKey, syntheticPolicy } = options;
  const limits = createConfigurationService(db, syntheticPolicy);
  const csrf = createAccountCsrf({ ...identity, key: csrfKey, auth: createIdentity(identity) });
  const admitProof = createPasswordChangeAdmission(createRateLimiter(identity.database, rateKey));
  const handle = createRuntimeConfigHttpBoundary({
    origin: identity.origin,
    ...(ownerId === undefined ? {} : { ownerId }),
    csrf,
    limits,
    admitProof,
    withVerifiedOperator: createConfigurationOperator(locks, identity, ownerId),
  });
  return { handle, limits };
}
