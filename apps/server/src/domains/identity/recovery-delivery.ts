import type { createIdentityTokenGate, IdentityTokenPurpose } from './token-gate.js';

export type DeliveryOutcome = 'accepted' | 'rejected' | 'unknown' | 'stale';

// Sensitive in-memory transport input, never a DTO, job payload or logging field.
// Transport must use a fixed approved HTTPS provider, honor abort and disable link tracking.
export interface RecoveryMail {
  to: string;
  subject: string;
  text: string;
}
export type RecoveryMailTransport = (
  mail: RecoveryMail,
  signal: AbortSignal,
) => Promise<'accepted' | 'rejected' | 'unknown'>;

interface DeliveryConfig {
  origin: string;
  gate: Pick<ReturnType<typeof createIdentityTokenGate>, 'deliveryTarget'>;
  transport: RecoveryMailTransport;
  timeoutMs?: number;
}

export function createRecoveryDelivery(config: DeliveryConfig) {
  const origin = new URL(config.origin);
  const timeout = config.timeoutMs ?? 5000;
  if (
    origin.protocol !== 'https:' ||
    origin.origin !== config.origin ||
    !Number.isInteger(timeout) ||
    timeout < 1 ||
    timeout > 10000
  )
    throw new Error('Invalid recovery delivery configuration');

  return async (
    userId: string,
    purpose: IdentityTokenPurpose,
    token: string,
  ): Promise<DeliveryOutcome> => {
    if (
      (purpose !== 'VERIFY_EMAIL' && purpose !== 'RESET_PASSWORD') ||
      !userId ||
      Buffer.byteLength(userId) > 144 ||
      !token ||
      Buffer.byteLength(token) > 8192
    )
      return 'rejected';
    try {
      const to = await config.gate.deliveryTarget(userId, purpose, token);
      if (!to) return 'stale';
      const url = new URL(purpose === 'VERIFY_EMAIL' ? '/verify-email' : '/reset-password', origin);
      // Proposed browser handoff; GET is read-only. F-02 confirmation contract remains pending.
      url.hash = new URLSearchParams({ userId, token }).toString();
      const verification = purpose === 'VERIFY_EMAIL';
      const mail: RecoveryMail = {
        to,
        subject: verification ? 'Verify your Mudra email' : 'Reset your Mudra password',
        text: [
          verification
            ? 'Open this link to verify your email address.'
            : 'Open this link to reset your password.',
          url.href,
          'Only use the latest link. If you did not request this, you can ignore this email.',
        ].join('\n\n'),
      };
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const outcome = await Promise.race([
          Promise.resolve().then(() => config.transport(mail, controller.signal)),
          new Promise<'unknown'>((resolve) => {
            timer = setTimeout(() => {
              controller.abort();
              resolve('unknown');
            }, timeout);
          }),
        ]);
        return outcome === 'accepted' || outcome === 'rejected' ? outcome : 'unknown';
      } finally {
        if (timer) clearTimeout(timer);
      }
    } catch {
      // Provider errors may echo sensitive content. Never return or log them.
      return 'unknown';
    }
  };
}
