import { z } from 'zod';
import type { RecoveryMailTransport } from './recovery-delivery.js';

const emailSchema = z.email().max(254);
const codeSchema = z.string().regex(/^[0-9]{8}$/);

// Reuse the existing Resend transport. The code is transient mail input only;
// never a log, job payload, API response or persisted plaintext.
export function createDeletionDelivery(transport: RecoveryMailTransport, timeoutMs = 5000) {
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 10000)
    throw new Error('Invalid deletion delivery configuration');
  let active = 0;
  return async (email: string, code: string): Promise<void> => {
    if (!emailSchema.safeParse(email).success || !codeSchema.safeParse(code).success || active >= 4)
      throw new Error('Deletion delivery unavailable');
    active++;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const delivery = Promise.resolve()
        .then(() =>
          transport(
            {
              to: email,
              subject: 'Confirm your Mudra account deletion',
              text: [
                'Use this code only to confirm deletion of your Mudra account:',
                code,
                'This code expires 10 minutes after issuance. Never share it with anyone.',
                'If you did not request this, ignore this email.',
              ].join('\n\n'),
            },
            controller.signal,
          ),
        )
        .finally(() => {
          active--;
        });
      const result = await Promise.race([
        delivery,
        new Promise<'unknown'>((resolve) => {
          timer = setTimeout(() => {
            controller.abort();
            resolve('unknown');
          }, timeoutMs);
        }),
      ]);
      if (result !== 'accepted') throw new Error('Deletion delivery unavailable');
    } catch {
      throw new Error('Deletion delivery unavailable');
    } finally {
      if (timer) clearTimeout(timer);
    }
  };
}
