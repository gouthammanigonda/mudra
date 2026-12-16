import type { Pool as LockPool } from 'mysql2';
import type { Pool } from 'mysql2/promise';
import { timingSafeEqual } from 'node:crypto';
import { createIdentity } from './identity.js';
import { createAccountCsrf } from './account-csrf.js';
import { createAccountProfile } from './account-profile.js';
import { createProfileHttpBoundary } from './profile-http-boundary.js';
import { createRecoveryBridge } from './recovery-bridge.js';
import { createIdentityTokenGate } from './token-gate.js';
import { createRecoveryDelivery, type RecoveryMailTransport } from './recovery-delivery.js';
import { createRateLimiter } from './rate-limit.js';
import { createCoreAdmission } from './core-admission.js';
import { createPasswordChangeAdmission } from './password-change-admission.js';
import { createRecoveryAdmission } from './recovery-admission.js';
import { createRecoveryRequest } from './recovery-request.js';
import { createSignupVerification } from './signup-verification.js';
import { createCoreHttpBoundary } from './core-http-boundary.js';
import { createRecoveryHttpBoundary } from './recovery-http-boundary.js';
import { createIdentityRouter, type IdentityPeerMode } from './http-router.js';
import { createGoogleHttpBoundary } from './google-http-boundary.js';
import { createGoogleLink } from './google-link.js';
import type { GoogleCredentials } from './google-provider.js';
import { withPinnedIdentityConnection } from './pinned-identity-connection.js';
import { createDeletionAdmission } from './deletion-admission.js';
import { createDeletionChallengeStore } from './deletion-challenge-store.js';
import { createDeletionDelivery } from './deletion-delivery.js';
import { createDeletionHttpBoundary } from './deletion-http-boundary.js';
import type { createDeletionRecovery } from './deletion-recovery.js';
import { createDeletionService } from './deletion-service.js';
import { createGuardedCredentialLogin } from './guarded-credential-login.js';
import { lockUnfencedAccount } from './account-authority.js';

interface Config {
  database: Pool;
  locks: LockPool;
  origin: string;
  secret: string;
  gateKey: Buffer;
  rateKey: Buffer;
  csrfKey: Buffer;
  transport: RecoveryMailTransport;
  reservationMs?: number;
  google?: GoogleCredentials;
  peerMode?: IdentityPeerMode;
  // Controlled integration only; no startup entrypoint supplies this dependency.
  deletionRecovery?: Pick<ReturnType<typeof createDeletionRecovery>, 'settleFence'>;
}

// Internal composition only. No startup environment loading, paid transport or public
// activation here. The caller owns the database pools and must drain before closing them.
export function createIdentityComposition(config: Config) {
  const keys = [config.gateKey, config.rateKey, config.csrfKey];
  if (
    keys.some((key) => key.length !== 32) ||
    keys.some((key, index) => keys.slice(0, index).some((other) => timingSafeEqual(key, other)))
  ) {
    throw new Error('Identity keys must be distinct 32-byte secrets');
  }
  const identityConfig = {
    database: config.database,
    origin: config.origin,
    secret: config.secret,
    ...(config.google ? { google: config.google } : {}),
  };
  const auth = createIdentity(identityConfig);
  const csrf = createAccountCsrf({
    database: config.database,
    origin: config.origin,
    auth,
    key: config.csrfKey,
    ...(config.deletionRecovery ? { authorityPool: config.locks } : {}),
  });
  const gate = createIdentityTokenGate(
    config.database,
    config.gateKey,
    Boolean(config.deletionRecovery),
  );
  const bridge = createRecoveryBridge({
    database: config.database,
    locks: config.locks,
    origin: config.origin,
    secret: config.secret,
    gateKey: config.gateKey,
    deletionFenceEnabled: Boolean(config.deletionRecovery),
  });
  const limiter = createRateLimiter(config.database, config.rateKey);
  const admission = createCoreAdmission(limiter);
  const deliver = createRecoveryDelivery({
    origin: config.origin,
    gate,
    transport: config.transport,
  });
  const requests = createRecoveryRequest({
    database: config.database,
    admit: createRecoveryAdmission(limiter),
    bridge,
    deliver,
    csrf,
    ...(config.reservationMs !== undefined ? { reservationMs: config.reservationMs } : {}),
  });
  const signupVerification = createSignupVerification({
    origin: config.origin,
    csrf,
    service: requests,
  });
  const core = createCoreHttpBoundary({
    auth,
    ...(config.deletionRecovery
      ? { guardedLogin: createGuardedCredentialLogin(config.locks, identityConfig) }
      : {}),
    origin: config.origin,
    csrf,
    signupVerification,
    admit: admission,
    passwordChange: { bridge, admit: createPasswordChangeAdmission(limiter) },
  });
  const recovery = createRecoveryHttpBoundary({
    origin: config.origin,
    request: requests,
    gate,
    bridge,
    limiter,
    verification: { csrf, service: requests },
  });
  let stopping = false;
  const active = new Set<Promise<Response>>();
  const guard =
    (handler: (request: Request, ip: string) => Promise<Response>) =>
    async (request: Request, ip: string): Promise<Response> => {
      if (stopping) {
        const { randomUUID } = await import('node:crypto');
        const requestId = randomUUID();
        return Response.json(
          { error: { code: 'TEMPORARY_UNAVAILABLE', message: 'Service unavailable', requestId } },
          {
            status: 503,
            headers: {
              'cache-control': 'private, no-store',
              'referrer-policy': 'no-referrer',
              'x-content-type-options': 'nosniff',
              'x-request-id': requestId,
            },
          },
        );
      }
      const work = handler(request, ip);
      active.add(work);
      try {
        return await work;
      } finally {
        active.delete(work);
      }
    };
  const google =
    config.google &&
    createGoogleHttpBoundary({
      origin: config.origin,
      clientId: config.google.clientId,
      auth,
      csrf,
      limiter,
      signupVerification,
      link: createGoogleLink({
        identity: { ...identityConfig, google: config.google },
        locks: config.locks,
        proofKey: config.gateKey,
        deletionFenceEnabled: Boolean(config.deletionRecovery),
        csrf,
        limiter,
      }),
      callback: (request, state) =>
        withPinnedIdentityConnection(config.locks, async ({ db, connection, lock }) => {
          // State is read and deleted by the library in separate queries.
          await lock('mudra-google-state:' + state);
          const callbackAuth = createIdentity(identityConfig, {
            db,
            connection,
            lockAccounts: () => lock('mudra-google-accounts'),
            ...(config.deletionRecovery
              ? {
                  async checkAccountAuthority(userId: string) {
                    // Provider resolution has already acquired the global Google lock.
                    // Retain both named locks until the library callback finishes.
                    await lock('mudra-identity-recovery:' + userId);
                    await connection.beginTransaction();
                    try {
                      const allowed = await lockUnfencedAccount(connection, userId);
                      await connection.commit();
                      return allowed;
                    } catch (error) {
                      await connection.rollback();
                      throw error;
                    }
                  },
                }
              : {}),
          });
          return callbackAuth.handler(request);
        }),
    });
  const profile = createProfileHttpBoundary({
    csrf,
    profile: createAccountProfile(
      config.database,
      config.deletionRecovery ? config.locks : undefined,
    ),
    limiter,
  });
  const deletion = config.deletionRecovery
    ? createDeletionHttpBoundary({
        origin: config.origin,
        csrf,
        service: createDeletionService({
          pool: config.locks,
          identity: identityConfig,
          admission: createDeletionAdmission(limiter),
          challenges: createDeletionChallengeStore(config.gateKey),
          recovery: config.deletionRecovery,
          sendCode: createDeletionDelivery(config.transport),
        }),
      })
    : undefined;
  const router = createIdentityRouter(
    config.origin,
    guard(core),
    guard(recovery),
    true,
    google && guard(google),
    guard(profile),
    config.peerMode,
    deletion && guard(deletion),
  );
  return {
    router,
    // Internal access for service integration tests.
    csrf,
    async stopAndDrain(timeoutMs: number): Promise<boolean> {
      if (!Number.isInteger(timeoutMs) || timeoutMs < 0 || timeoutMs > 120000)
        throw new Error('Invalid shutdown budget');
      stopping = true;
      const deadline = performance.now() + timeoutMs;
      // Stop new dispatch immediately, even if a core handler is still awaiting admission.
      const deliveryDrain = requests.stopAndDrain(timeoutMs);
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const handlers = await Promise.race([
          Promise.allSettled([...active]).then(() => true),
          new Promise<false>((resolve) => {
            timer = setTimeout(() => resolve(false), Math.max(0, deadline - performance.now()));
          }),
        ]);
        const deliveries = await deliveryDrain;
        return handlers && deliveries;
      } finally {
        if (timer) clearTimeout(timer);
      }
    },
  };
}
