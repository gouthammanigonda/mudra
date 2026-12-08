import type { Pool, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import type { createRecoveryAdmission } from './recovery-admission.js';
import type { createRecoveryBridge } from './recovery-bridge.js';
import type { createAccountCsrf } from './account-csrf.js';
import type { createRecoveryDelivery } from './recovery-delivery.js';
import { checkSessionActivity } from './session-activity.js';

type Result =
  | { kind: 'accepted' }
  | { kind: 'invalid' }
  | { kind: 'limited'; retryAfterSeconds: number }
  | { kind: 'unavailable' };

interface RequestConfig {
  database: Pool;
  admit: ReturnType<typeof createRecoveryAdmission>;
  bridge: Pick<ReturnType<typeof createRecoveryBridge>, 'issue'>;
  deliver: ReturnType<typeof createRecoveryDelivery>;
  maxInFlight?: number;
  reservationMs?: number;
  // Fresh authenticated cookie/session check at deferred dispatch, not just admission.
  csrf?: Pick<ReturnType<typeof createAccountCsrf>, 'authorize'>;
}

const emailSchema = z
  .string()
  .trim()
  .max(254)
  .pipe(z.email())
  .transform((email) => email.toLowerCase());

// Internal candidate, not an HTTP contract. Admission and capacity are independent of
// account existence. No token generation, account lookup or provider response is awaited
// by the acknowledgement. Work is bounded and non-durable; no raw tokens are persisted.
export function createRecoveryRequest(config: RequestConfig) {
  const maximum = config.maxInFlight ?? 8;
  if (!Number.isInteger(maximum) || maximum < 1 || maximum > 32) {
    throw new Error('Invalid recovery capacity');
  }
  // Reserve slots for the same minimum duration regardless of account existence.
  // An overrun retains its slot until completion; never release a still-running operation.
  const reservationMs = config.reservationMs ?? 12000;
  if (!Number.isInteger(reservationMs) || reservationMs < 1 || reservationMs > 60000) {
    throw new Error('Invalid recovery reservation duration');
  }
  const active = new Set<Promise<void>>();
  let stopping = false;

  function schedule(workFn: (deadline: number) => Promise<void>) {
    const deadline = performance.now() + reservationMs;
    const reservation = new Promise<void>((resolve) => {
      setTimeout(resolve, reservationMs);
    });
    const work = new Promise<void>((resolve) => {
      setImmediate(resolve);
    }).then(() => workFn(deadline));
    const slot = Promise.allSettled([reservation, work]).then(() => {});
    active.add(slot);
    void slot.then(() => {
      active.delete(slot);
    });
  }

  async function dispatch(email: string, deadline: number) {
    try {
      const [rows] = await config.database.execute<RowDataPacket[]>(
        'SELECT id FROM `user` WHERE email = ? AND BINARY email = BINARY ?',
        [email, email],
      );
      if (performance.now() >= deadline) return;
      const id = rows[0]?.id;
      if (rows.length !== 1 || typeof id !== 'string') return;
      const token = await config.bridge.issue(id, 'RESET_PASSWORD');
      if (token && performance.now() < deadline) await config.deliver(id, 'RESET_PASSWORD', token);
    } catch {
      // Do not expose or log account-specific results or provider error contents.
      // A failed or interrupted delivery requires a fresh rate-limited request.
    }
  }

  return {
    async request(rawEmail: unknown, trustedIp: string): Promise<Result> {
      const parsed = emailSchema.safeParse(rawEmail);
      if (!parsed.success) return { kind: 'invalid' };
      const email = parsed.data;
      if (stopping) return { kind: 'unavailable' };
      try {
        const decision = await config.admit('recovery', trustedIp, email);
        if (!decision.allowed) {
          return { kind: 'limited', retryAfterSeconds: decision.retryAfterSeconds };
        }
        // Recheck after awaited admission: shutdown may have started meanwhile.
        if (stopping || active.size >= maximum) return { kind: 'unavailable' };
        schedule((deadline) => dispatch(email, deadline));
        return { kind: 'accepted' };
      } catch {
        return { kind: 'unavailable' };
      }
    },
    // Server-only: the caller supplies the already authorized request and resolved account.
    async verification(
      request: Request,
      account: { userId: string; email: string; sessionId: string },
      trustedIp: string,
      activity?: 'verification-resend',
    ): Promise<Result> {
      if (stopping || !config.csrf) return { kind: 'unavailable' };
      try {
        const decision = await config.admit('verification', trustedIp, account.email);
        if (!decision.allowed)
          return { kind: 'limited', retryAfterSeconds: decision.retryAfterSeconds };
        if (stopping || active.size >= maximum) return { kind: 'unavailable' };
        const csrf = config.csrf;
        // Retain only the minimal session proof in memory until dispatch; never log or persist it.
        const headers = new Headers();
        for (const name of ['cookie', 'origin', 'x-mudra-csrf']) {
          const value = request.headers.get(name);
          if (value) headers.set(name, value);
        }
        const proof = new Request(request.url, { method: 'POST', headers });
        // SA-01–03: only the explicit HTTP resend may touch the clock. Reserve a
        // slot synchronously before starting the DB check; shutdown drains it too.
        const admitted = Promise.resolve().then(() =>
          activity === 'verification-resend'
            ? checkSessionActivity(config.database, account, true)
            : true,
        );
        schedule(async (deadline) => {
          try {
            if (!(await admitted)) return;
            const current = await csrf.authorize(proof);
            if (
              current.kind !== 'authorized' ||
              current.account.userId !== account.userId ||
              current.account.sessionId !== account.sessionId ||
              current.account.email !== account.email ||
              current.account.emailVerified ||
              performance.now() >= deadline
            )
              return;
            const token = await config.bridge.issue(
              account.userId,
              'VERIFY_EMAIL',
              headers.get('cookie') ?? undefined,
            );
            if (token && performance.now() < deadline)
              await config.deliver(account.userId, 'VERIFY_EMAIL', token);
          } catch {
            /* fail closed; no sensitive output */
          }
        });
        // A revoked/expired session cannot revive while waiting for admission.
        // A reservation admitted before shutdown is owned by the drain.
        return (await admitted) ? { kind: 'accepted' } : { kind: 'unavailable' };
      } catch {
        return { kind: 'unavailable' };
      }
    },
    // Internal observability only; never expose this value in a recovery response.
    pending(): number {
      return active.size;
    },
    // Stop accepting work immediately; drain only up to the caller's shutdown budget.
    // false means work still owns resources, NOT that it has been cancelled.
    async stopAndDrain(timeoutMs: number): Promise<boolean> {
      if (!Number.isInteger(timeoutMs) || timeoutMs < 0 || timeoutMs > 120000) {
        throw new Error('Invalid recovery drain timeout');
      }
      stopping = true;
      if (!active.size) return true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        return await Promise.race([
          Promise.all([...active]).then(() => true),
          new Promise<false>((resolve) => {
            timer = setTimeout(() => resolve(false), timeoutMs);
          }),
        ]);
      } finally {
        if (timer) clearTimeout(timer);
      }
    },
  };
}
