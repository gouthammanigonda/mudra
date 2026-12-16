import { describe, expect, test } from 'vitest';
import {
  newObjectIdentity,
  objectIdentity,
  verifyObjectIdentity,
  verifyObjectReceipt,
} from './private-object.js';

const id = '35ed2dd7-e23c-46f5-bfaa-56bd24b6091a';

describe('STOR-01 private object identity and byte receipt', () => {
  test('creates opaque keys by kind using generated UUIDs', () => {
    const first = newObjectIdentity('ORIGINAL');
    const second = newObjectIdentity('ORIGINAL');
    expect(first.id).not.toBe(second.id);
    expect(first.key).toBe('v1/original/' + first.id);
    expect(verifyObjectIdentity(first)).toEqual(first);
    expect(objectIdentity('MARK', id).key).toBe('v1/mark/' + id);
    expect(objectIdentity('FINAL', id).key).toBe('v1/final/' + id);
  });

  test('rejects paths, names and noncanonical identifiers', () => {
    for (const invalid of ['../file.pdf', 'name@example.invalid', id.toUpperCase(), '']) {
      expect(() => objectIdentity('ORIGINAL', invalid)).toThrow(RangeError);
    }
  });

  test('rejects stored keys that do not match their kind and identity', () => {
    const valid = objectIdentity('ORIGINAL', id);
    expect(() => verifyObjectIdentity({ ...valid, key: 'v1/final/' + id })).toThrow(RangeError);
    expect(() => verifyObjectIdentity({ ...valid, key: '../private.pdf' })).toThrow(RangeError);
  });

  test('accepts an exact bounded byte receipt without treating ETag as SHA-256', () => {
    const receipt = { byteLength: 100, sha256: 'ab'.repeat(32) };
    expect(verifyObjectReceipt(receipt, 100)).toEqual(receipt);
    expect(() => verifyObjectReceipt({ ...receipt, sha256: 'etag' }, 100)).toThrow(RangeError);
  });

  test('rejects over-limit and invalid lengths and limits', () => {
    for (const byteLength of [0, -1, 101, 1.5, Infinity]) {
      expect(() => verifyObjectReceipt({ byteLength, sha256: 'a'.repeat(64) }, 100)).toThrow(
        RangeError,
      );
    }
    expect(() => verifyObjectReceipt({ byteLength: 1, sha256: 'a'.repeat(64) }, 0)).toThrow(
      RangeError,
    );
  });
});
