import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { newObjectIdentity } from '../../domains/documents/private-object.js';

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

import { createS3Storage } from './s3-storage.js';

const bytes = Buffer.from('%PDF-1.7\nsynthetic\n');
const receipt = {
  byteLength: bytes.length,
  sha256: createHash('sha256').update(bytes).digest('hex'),
};
const settings = {
  endpoint: 'https://storage.example.invalid',
  region: 'auto',
  bucket: 'synthetic',
  accessKeyId: 'synthetic',
  secretAccessKey: 'synthetic',
  maxBytes: 1000,
  timeoutMs: 1000,
};
const identity = newObjectIdentity('ORIGINAL');
const signal = () => new AbortController().signal;

describe('private S3 transport', () => {
  let storage: ReturnType<typeof createS3Storage>;
  beforeEach(() => {
    vi.resetAllMocks();
    storage = createS3Storage(settings);
  });
  afterEach(() => storage.close());

  test('rejects insecure endpoints and invalid bounds', () => {
    expect(() => createS3Storage({ ...settings, endpoint: 'http://example.invalid' })).toThrow();
    expect(() => createS3Storage({ ...settings, maxBytes: 0 })).toThrow();
  });

  test('streams exact bytes with conditional write and no overwrite', async () => {
    send.mockImplementation(async (command) => {
      expect(command.input.IfNoneMatch).toBe('*');
      expect(command.input.Key).toBe(identity.key);
      expect(command.input.ContentLength).toBe(bytes.length);
      const chunks: Buffer[] = [];
      for await (const chunk of command.input.Body) chunks.push(chunk);
      expect(Buffer.concat(chunks)).toEqual(bytes);
      return {};
    });
    expect(await storage.createOnce(identity, Readable.from([bytes]), receipt, signal())).toEqual({
      kind: 'created',
    });
    expect(send).toHaveBeenCalledTimes(1);
  });

  test('distinguishes collision from ambiguous transport failure without retries', async () => {
    send.mockRejectedValueOnce({ $metadata: { httpStatusCode: 412 } });
    expect(await storage.createOnce(identity, Readable.from([bytes]), receipt, signal())).toEqual({
      kind: 'exists',
    });
    send.mockRejectedValueOnce(new Error('synthetic private provider diagnostic'));
    expect(await storage.createOnce(identity, Readable.from([bytes]), receipt, signal())).toEqual({
      kind: 'uncertain',
    });
    expect(send).toHaveBeenCalledTimes(2);
  });

  test('does not report creation on byte or hash mismatch', async () => {
    send.mockImplementation(async (command) => {
      for await (const chunk of command.input.Body) {
        expect(Buffer.isBuffer(chunk)).toBe(true);
      }
      return {};
    });
    expect(
      await storage.createOnce(
        identity,
        Readable.from([bytes]),
        { ...receipt, sha256: '0'.repeat(64) },
        signal(),
      ),
    ).toEqual({ kind: 'uncertain' });
  });

  test('does not send a cancelled request', async () => {
    const controller = new AbortController();
    controller.abort();
    expect(
      await storage.createOnce(identity, Readable.from([bytes]), receipt, controller.signal),
    ).toEqual({
      kind: 'uncertain',
    });
    expect(send).not.toHaveBeenCalled();
  });

  test('streams bounded reads and rejects inconsistent lengths', async () => {
    send.mockResolvedValueOnce({ Body: Readable.from([bytes]), ContentLength: bytes.length });
    const chunks: Buffer[] = [];
    for await (const chunk of await storage.open(identity, signal())) chunks.push(chunk);
    expect(Buffer.concat(chunks)).toEqual(bytes);
    send.mockResolvedValueOnce({ Body: Readable.from([bytes]), ContentLength: bytes.length - 1 });
    const stream = await storage.open(identity, signal());
    await expect(async () => {
      for await (const chunk of stream) {
        expect(Buffer.isBuffer(chunk)).toBe(true);
      }
    }).rejects.toThrow();
  });

  test('rejects missing length and conceals provider errors', async () => {
    send.mockResolvedValueOnce({ Body: Readable.from([bytes]) });
    await expect(storage.open(identity, signal())).rejects.toThrow('Private storage unavailable');
    send.mockRejectedValueOnce(new Error('synthetic private provider diagnostic'));
    await expect(storage.open(identity, signal())).rejects.toThrow('Private storage unavailable');
  });
});
