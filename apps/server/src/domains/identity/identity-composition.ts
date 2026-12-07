import type { Pool as LockPool } from 'mysql2';
import type { Pool } from 'mysql2/promise';
import { timingSafeEqual } from 'node:crypto';
import { createIdentity } from './identity.js';
import { createAccountCsrf } from './account-csrf.js';
import { createRecoveryBridge } from './recovery-bridge.js';
import { createIdentityTokenGate } from './token-gate.js';
import { createRecoveryDelivery, type RecoveryMailTransport } from './recovery-delivery.js';
import { createRateLimiter } from './rate-limit.js';
import { createLoginAdmission } from './login-admission.js';
import { createRecoveryAdmission } from './recovery-admission.js';
import { createRecoveryRequest } from './recovery-request.js';
import { createSignupVerification } from './signup-verification.js';
import { createIdentityBoundary, type AuthAction } from './http-boundary.js';
import { createRecoveryHttpBoundary } from './recovery-http-boundary.js';
import { createIdentityRouter } from './http-router.js';
import type { RateDecision } from './rate-limit.js';

interface Config {
  database: Pool;
  locks: LockPool;
  origin: string;
  secret: string;
  gateKey: Buffer;
  rateKey: Buffer;
  csrfKey: Buffer;
  transport: RecoveryMailTransport;
  // Other core admission policies still need exact review; cannot omit them.
  admitCore: (
    action: Exclude<AuthAction, 'sign-in/email'>,
    ip: string,
    email?: string,
  ) => Promise<RateDecision>;
  reservationMs?: number;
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
  const auth = createIdentity({
    database: config.database,
    origin: config.origin,
    secret: config.secret,
  });
  const csrf = createAccountCsrf({
    database: config.database,
    origin: config.origin,
    auth,
    key: config.csrfKey,
  });
  const gate = createIdentityTokenGate(config.database, config.gateKey);
  const bridge = createRecoveryBridge({
    database: config.database,
    locks: config.locks,
    origin: config.origin,
    secret: config.secret,
    gateKey: config.gateKey,
  });
  const limiter = createRateLimiter(config.database, config.rateKey);
  const login = createLoginAdmission(limiter);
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
  const core = createIdentityBoundary({
    auth,
    database: config.database,
    origin: config.origin,
    signupVerification,
    admit: (action, ip, email) =>
      action === 'sign-in/email' ? login(ip, email ?? '') : config.admitCore(action, ip, email),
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
  const router = createIdentityRouter(config.origin, guard(core), guard(recovery));
  return {
    router,
    // Internal only, until the existing get-session wire contract is approved.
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
