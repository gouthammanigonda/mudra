import { describe, expect, it, vi } from 'vitest';
import { createDeletionDelivery } from './deletion-delivery.js';
import type { RecoveryMailTransport } from './recovery-delivery.js';

describe('DEL-P02 deletion email delivery', () => {
  it('sends only the transient code to the stored mailbox with a fixed template', async () => {
    const transport = vi.fn<RecoveryMailTransport>(async () => 'accepted');
    await createDeletionDelivery(transport)('fixture@example.invalid', '00001234');
    expect(transport).toHaveBeenCalledOnce();
    const [mail, signal] = transport.mock.calls[0]!;
    expect(mail.to).toBe('fixture@example.invalid');
    expect(mail.subject).toBe('Confirm your Mudra account deletion');
    expect(mail.text).toContain('00001234');
    expect(mail.text).toContain('Never share');
    expect(signal.aborted).toBe(false);
  });

  it('does not send malformed code or email', async () => {
    const transport = vi.fn<RecoveryMailTransport>(async () => 'accepted');
    const send = createDeletionDelivery(transport);
    await expect(send('fixture@example.invalid', '123')).rejects.toThrow(
      'Deletion delivery unavailable',
    );
    await expect(send('not-an-email', '12345678')).rejects.toThrow('Deletion delivery unavailable');
    expect(transport).not.toHaveBeenCalled();
  });

  it('treats rejection, uncertainty and provider exceptions as unavailable', async () => {
    const transport = vi.fn<RecoveryMailTransport>(async () => 'accepted');
    const send = createDeletionDelivery(transport);
    transport.mockResolvedValueOnce('rejected').mockResolvedValueOnce('unknown');
    transport.mockRejectedValueOnce(new Error('Private provider detail'));
    for (let i = 0; i < 3; i++)
      await expect(send('fixture@example.invalid', '12345678')).rejects.toThrow(
        'Deletion delivery unavailable',
      );
  });

  it('aborts timed-out requests and bounds active provider work', async () => {
    vi.useFakeTimers();
    try {
      let finish!: (value: 'accepted') => void;
      const delivery = new Promise<'accepted'>((resolve) => {
        finish = resolve;
      });
      const transport = vi.fn<RecoveryMailTransport>(() => delivery);
      const send = createDeletionDelivery(transport, 10);
      const pending = Array.from({ length: 4 }, () =>
        send('fixture@example.invalid', '12345678').catch((error: unknown) => error),
      );
      await expect(send('fixture@example.invalid', '12345678')).rejects.toThrow(
        'Deletion delivery unavailable',
      );
      await vi.advanceTimersByTimeAsync(10);
      expect(await Promise.all(pending)).toEqual(
        Array.from({ length: 4 }, () => new Error('Deletion delivery unavailable')),
      );
      expect(transport.mock.calls.every(([, signal]) => signal.aborted)).toBe(true);
      // A provider ignoring abort does not free an in-flight slot prematurely.
      await expect(send('fixture@example.invalid', '12345678')).rejects.toThrow(
        'Deletion delivery unavailable',
      );
      finish('accepted');
      await vi.advanceTimersByTimeAsync(0);
      await expect(send('fixture@example.invalid', '12345678')).resolves.toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
});
