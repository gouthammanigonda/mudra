import { expect, test, vi } from 'vitest';
import { createAcceptanceMailTransport } from './resend-transport.js';

const inbox = 'owner@example.test';
const mail = {
  to: inbox,
  subject: 'Verify',
  text: 'https://127.0.0.1:3443/verify-email#token=test',
};
const signal = new AbortController().signal;

test('only sends plain text to the configured inbox at the fixed provider', async () => {
  const send = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 200 }));
  const transport = createAcceptanceMailTransport('test-key', inbox, send);
  expect(await transport({ ...mail, to: 'other@example.test' }, signal)).toBe('rejected');
  expect(send).not.toHaveBeenCalled();

  expect(await transport(mail, signal)).toBe('accepted');
  expect(send).toHaveBeenCalledWith('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: 'Bearer test-key', 'content-type': 'application/json' },
    body: JSON.stringify({
      from: 'Mudra Test <onboarding@resend.dev>',
      to: [inbox],
      subject: mail.subject,
      text: mail.text,
    }),
    redirect: 'error',
    signal,
  });
});

test('reports safe outcomes without returning a provider error or message body', async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response('private mail', { status: 403 }))
    .mockResolvedValueOnce(new Response('private mail', { status: 503 }))
    .mockRejectedValueOnce(new Error('private mail'));
  const transport = createAcceptanceMailTransport('test-key', inbox, send);
  expect(await transport(mail, signal)).toBe('rejected');
  expect(await transport(mail, signal)).toBe('unknown');
  expect(await transport(mail, signal)).toBe('unknown');
});
