import { describe, expect, test } from 'vitest';
import {
  createUploadFingerprinter,
  sameUploadFingerprint,
  uploadResultRefSchema,
} from './upload-idempotency.js';

const documentId = '11111111-1111-4111-8111-111111111111';
const fileId = '22222222-2222-4222-8222-222222222222';
const key = 'synthetic-operation-key';
const receipt = { byteLength: 32, sha256: 'a'.repeat(64) };
const first = {
  accountId: 'synthetic-owner',
  target: { kind: 'first' as const },
  key,
  filename: 'synthetic.pdf',
  allowDuplicate: false,
};
const additional = {
  ...first,
  target: { kind: 'additional' as const, documentId, expectedRevision: '1' },
};

describe('UP-IDEM v0.1 upload fingerprint', () => {
  const fingerprint = createUploadFingerprinter(Buffer.alloc(32, 7));

  test('deterministic, domain-separated digests without raw input', () => {
    const result = fingerprint(first, receipt);
    expect(result).toEqual(fingerprint({ ...first }, { ...receipt }));
    expect(result.operation).toBe('upload-first');
    expect(fingerprint.identify(first)).toEqual({
      operation: result.operation,
      scopeDigest: result.scopeDigest,
      keyDigest: result.keyDigest,
    });
    expect(new Set([result.scopeDigest, result.keyDigest, result.requestFingerprint]).size).toBe(3);
    expect(JSON.stringify(result)).not.toContain(first.filename);
    expect(JSON.stringify(result)).not.toContain(key);
    expect(sameUploadFingerprint(result.requestFingerprint, result.requestFingerprint)).toBe(true);
  });

  test('scope is actor and document bound but independent of session and revision', () => {
    const result = fingerprint(additional, receipt);
    expect(fingerprint({ ...additional, accountId: 'other' }, receipt).scopeDigest).not.toBe(
      result.scopeDigest,
    );
    expect(fingerprint(first, receipt).scopeDigest).not.toBe(result.scopeDigest);
    const revised = fingerprint(
      { ...additional, target: { ...additional.target, expectedRevision: '2' } },
      receipt,
    );
    expect(revised.scopeDigest).toBe(result.scopeDigest);
    expect(revised.requestFingerprint).not.toBe(result.requestFingerprint);
    expect(revised.keyDigest).toBe(result.keyDigest);
  });

  test('actual bytes and all accepted request metadata affect fingerprint', () => {
    const result = fingerprint(first, receipt);
    for (const changed of [
      fingerprint({ ...first, filename: 'different.pdf' }, receipt),
      fingerprint({ ...first, allowDuplicate: true }, receipt),
      fingerprint(first, { ...receipt, byteLength: 33 }),
      fingerprint(first, { ...receipt, sha256: 'b'.repeat(64) }),
      fingerprint(additional, receipt),
    ]) {
      expect(sameUploadFingerprint(result.requestFingerprint, changed.requestFingerprint)).toBe(
        false,
      );
    }
    expect(fingerprint({ ...first, key: 'different-operation-key' }, receipt).keyDigest).not.toBe(
      result.keyDigest,
    );
    expect(createUploadFingerprinter(Buffer.alloc(32, 8))(first, receipt)).not.toEqual(result);
  });

  test('rejects malformed secrets, keys, revisions, filename and receipt', () => {
    expect(() => createUploadFingerprinter(Buffer.alloc(31))).toThrow();
    expect(() => fingerprint({ ...first, key: 'short' }, receipt)).toThrow();
    expect(() => fingerprint({ ...first, filename: 'x\n.pdf' }, receipt)).toThrow();
    expect(() => fingerprint({ ...first, filename: '\ud800.pdf' }, receipt)).toThrow();
    expect(() => fingerprint(first, { ...receipt, sha256: 'bad' })).toThrow();
    expect(() =>
      fingerprint(
        {
          ...additional,
          target: { ...additional.target, expectedRevision: '18446744073709551616' },
        },
        receipt,
      ),
    ).toThrow();
  });

  test('safe result reference excludes whole response or private content', () => {
    const result = { fileId, revision: '2', duplicateWarning: false };
    expect(uploadResultRefSchema.parse(result)).toEqual(result);
    expect(uploadResultRefSchema.safeParse({ ...result, filename: 'private.pdf' }).success).toBe(
      false,
    );
    expect(uploadResultRefSchema.safeParse({ ...result, revision: '0' }).success).toBe(false);
    expect(() => sameUploadFingerprint('invalid', 'invalid')).toThrow();
  });
});
