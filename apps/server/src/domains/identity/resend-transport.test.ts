import { expect, test, vi } from 'vitest';
import { createResendTransport } from './resend-transport.js';

const config = { apiKey: 'synthetic-only', from: 'no-reply@example.invalid' };
const mail = { to: 'recipient@example.invalid', subject: 'Fixture', text: 'Synthetic only' };

test('sends to the supplied recipient at the fixed provider endpoint with abort support', async () => {
  const send = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 200 }));
  const signal = new AbortController().signal;
  expect(await createResendTransport(config, send)(mail, signal)).toBe('accepted');
  expect(send).toHaveBeenCalledExactlyOnceWith('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      authorization: 'Bearer synthetic-only',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      from: 'Mudra <no-reply@example.invalid>',
      to: [mail.to],
      subject: mail.subject,
      text: mail.text,
    }),
    redirect: 'error',
    signal,
  });
});

test.each([400, 401, 403, 404, 422])('classifies definite rejection %i', async (status) => {
  const send = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status }));
  expect(await createResendTransport(config, send)(mail, new AbortController().signal)).toBe(
    'rejected',
  );
});

test.each([429, 500, 503])('preserves ambiguous outcome %i without retry', async (status) => {
  const send = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status }));
  expect(await createResendTransport(config, send)(mail, new AbortController().signal)).toBe(
    'unknown',
  );
  expect(send).toHaveBeenCalledTimes(1);
});

test('does not expose transport failures', async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockRejectedValue(new Error('synthetic private provider body'));
  expect(await createResendTransport(config, send)(mail, new AbortController().signal)).toBe(
    'unknown',
  );
});
