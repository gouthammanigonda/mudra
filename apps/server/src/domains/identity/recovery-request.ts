import type { Pool, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import type { createRecoveryAdmission } from './recovery-admission.js';
import type { createRecoveryBridge } from './recovery-bridge.js';
import type { createRecoveryDelivery } from './recovery-delivery.js';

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
}

const emailSchema = z.string().trim().max(254).pipe(z.email()).transform((email) => email.toLowerCase());

// Internal candidate, not an HTTP contract. Admission and capacity are independent of
// account existence. No token generation, account lookup or provider response is awaited
// by the acknowledgement. Work is bounded and non-durable; no raw tokens are persisted.
export function createRecoveryRequest(config: RequestConfig) {
  const maximum = config.maxInFlight ?? 8;
  if (!Number.isInteger(maximum) || maximum < 1 || maximum > 32) {
    throw new Error('Invalid recovery capacity');
  }
  let inFlight = 0;

  async function dispatch(email: string) {
    try {
      const [rows] = await config.database.execute<RowDataPacket[]>(
        'SELECT id FROM `user` WHERE email = ? AND BINARY email = BINARY ?',
        [email, email],
      );
      const id = rows[0]?.id;
      if (rows.length !== 1 || typeof id !== 'string') return;
      const token = await config.bridge.issue(id, 'RESET_PASSWORD');
      if (token) await config.deliver(id, 'RESET_PASSWORD', token);
    } catch {
      // Do not expose or log account-specific results or provider error contents.
      // A failed or interrupted delivery requires a fresh rate-limited request.
    } finally {
      inFlight--;
    }
  }

  return {
    async request(rawEmail: unknown, trustedIp: string): Promise<Result> {
      const parsed = emailSchema.safeParse(rawEmail);
      if (!parsed.success) return { kind: 'invalid' };
      const email = parsed.data;
      try {
        const decision = await config.admit('recovery', trustedIp, email);
        if (!decision.allowed) {
          return { kind: 'limited', retryAfterSeconds: decision.retryAfterSeconds };
        }
        if (inFlight >= maximum) return { kind: 'unavailable' };
        inFlight++;
        // The next event-loop turn performs the same dispatch path for any admitted address.
        setImmediate(() => { void dispatch(email); });
        return { kind: 'accepted' };
      } catch {
        return { kind: 'unavailable' };
      }
    },
    // Internal observability only; never expose this value in a recovery response.
    pending(): number {
      return inFlight;
    },
  };
}
