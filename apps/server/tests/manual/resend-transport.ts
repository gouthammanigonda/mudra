import type { RecoveryMailTransport } from '../../src/domains/identity/recovery-delivery.js';

export function createAcceptanceMailTransport(
  apiKey: string,
  inbox: string,
  send: typeof fetch = fetch,
): RecoveryMailTransport {
  return async (mail, signal) => {
    if (mail.to !== inbox) return 'rejected';

    try {
      const response = await send('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          authorization: 'Bearer ' + apiKey,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          from: 'Mudra Test <onboarding@resend.dev>',
          to: [inbox],
          subject: mail.subject,
          text: mail.text,
        }),
        redirect: 'error',
        signal,
      });
      await response.body?.cancel();
      if (response.ok) return 'accepted';
      // Retryable or ambiguous responses do not prove that the message was rejected.
      if ([400, 401, 403, 404, 422].includes(response.status)) return 'rejected';
    } catch {
      // A response may include private mail content. Retain only the outcome.
    }
    return 'unknown';
  };
}
