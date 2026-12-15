import type { RecoveryMailTransport } from './recovery-delivery.js';

// Sender ownership and disabled provider-side tracking are deployment acceptance checks.
export function createResendTransport(
  config: { apiKey: string; from: string },
  send: typeof fetch = fetch,
): RecoveryMailTransport {
  return async (mail, signal) => {
    try {
      const response = await send('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          authorization: 'Bearer ' + config.apiKey,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          from: 'Mudra <' + config.from + '>',
          to: [mail.to],
          subject: mail.subject,
          text: mail.text,
        }),
        redirect: 'error',
        signal,
      });
      await response.body?.cancel();
      if (response.ok) return 'accepted';
      if ([400, 401, 403, 404, 422].includes(response.status)) return 'rejected';
    } catch {
      // Never log or forward a provider response or exception containing private mail.
    }
    return 'unknown';
  };
}
