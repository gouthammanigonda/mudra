import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { AccountDeletionIntent } from './recovery-ledger.js';

const { send, destroy } = vi.hoisted(() => ({ send: vi.fn(), destroy: vi.fn() }));
vi.mock('@aws-sdk/client-s3', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@aws-sdk/client-s3')>();
  return {
    ...actual,
    S3Client: class {
      send = send;
      destroy = destroy;
    },
  };
});

import { createS3RecoveryLedger } from './s3-recovery-ledger.js';

const settings = {
  endpoint: 'https://storage.example.invalid',
  region: 'synthetic',
  bucket: 'synthetic-ledger',
  accessKeyId: 'synthetic',
  secretAccessKey: 'synthetic',
  timeoutMs: 1000,
};
const intent: AccountDeletionIntent = {
  kind: 'account-deletion',
  accountId: randomUUID(),
  intentId: randomUUID(),
  preparedAt: '2026-12-16T00:00:00.000Z',
};
const bytes = Buffer.from(JSON.stringify(intent));
const key = `v1/account-deletion/${intent.intentId}.json`;

function response(body: Buffer, length = body.length) {
  return { Body: Readable.from([body]), ContentLength: length };
}

describe('REC-02 development S3 ledger', () => {
  let ledger: ReturnType<typeof createS3RecoveryLedger>;
  beforeEach(() => {
    vi.resetAllMocks();
    ledger = createS3RecoveryLedger(settings);
  });
  afterEach(() => ledger.close());

  test('uses conditional create only and distinct immutable record keys', async () => {
    send.mockResolvedValue({});
    await ledger.appendOnce(intent);
    expect(send.mock.calls[0]?.[0].input).toMatchObject({
      Bucket: settings.bucket,
      Key: key,
      Body: bytes,
      ContentLength: bytes.length,
      IfNoneMatch: '*',
    });
    const documentId = randomUUID();
    await ledger.appendOnce({
      kind: 'document-purge',
      documentId,
      generation: '1',
      preparedAt: intent.preparedAt,
    });
    expect(send.mock.calls[1]?.[0].input.Key).toBe(`v1/document-purge/${documentId}/1.json`);
    expect(send).toHaveBeenCalledTimes(2);
  });

  test('does not acknowledge conflict or retry uncertain writes', async () => {
    send.mockRejectedValueOnce({ $metadata: { httpStatusCode: 412 } });
    await expect(ledger.appendOnce(intent)).rejects.toThrow('Recovery record write unconfirmed');
    send.mockRejectedValueOnce(new Error('private provider diagnostic'));
    await expect(ledger.appendOnce(intent)).rejects.toThrow('Recovery record write unconfirmed');
    expect(send).toHaveBeenCalledTimes(2);
  });

  test('reads exact canonical intent after an uncertain write', async () => {
    send.mockRejectedValueOnce(new Error('lost acknowledgement'));
    await expect(ledger.appendOnce(intent)).rejects.toThrow();
    send.mockResolvedValueOnce(response(bytes));
    await expect(ledger.readDurableAccountIntent(intent.intentId)).resolves.toEqual(intent);
    expect(send.mock.calls[1]?.[0].input).toEqual({ Bucket: settings.bucket, Key: key });
    expect(send).toHaveBeenCalledTimes(2);
  });

  test('rejects mismatched keys, unexpected fields and noncanonical bodies', async () => {
    for (const bad of [
      Buffer.from(JSON.stringify({ ...intent, intentId: randomUUID() })),
      Buffer.from(JSON.stringify({ ...intent, email: 'fixture@example.invalid' })),
      Buffer.from(JSON.stringify(intent, null, 2)),
      Buffer.from([255]),
    ]) {
      send.mockResolvedValueOnce(response(bad));
      await expect(ledger.readDurableAccountIntent(intent.intentId)).rejects.toThrow(
        'Recovery record unavailable',
      );
    }
  });

  test('rejects incomplete, oversized and missing data without revealing errors', async () => {
    send.mockResolvedValueOnce(response(bytes, bytes.length + 1));
    await expect(ledger.readDurableAccountIntent(intent.intentId)).rejects.toThrow();
    send.mockResolvedValueOnce(response(bytes, 1025));
    await expect(ledger.readDurableAccountIntent(intent.intentId)).rejects.toThrow();
    send.mockRejectedValueOnce(new Error('private provider diagnostic'));
    await expect(ledger.readDurableAccountIntent(intent.intentId)).rejects.toThrow(
      'Recovery record unavailable',
    );
  });

  test('rejects invalid requests and fails closed on unverified restore', async () => {
    await expect(ledger.readDurableAccountIntent('invalid')).rejects.toThrow();
    await expect(ledger.appendOnce({ ...intent, intentId: 'invalid' })).rejects.toThrow();
    await expect(ledger.readVerifiedRestoreSnapshot()).rejects.toThrow(
      'Recovery snapshot completeness unverified',
    );
    expect(send).not.toHaveBeenCalled();
    expect(() =>
      createS3RecoveryLedger({ ...settings, endpoint: 'http://example.invalid' }),
    ).toThrow();
  });
});
