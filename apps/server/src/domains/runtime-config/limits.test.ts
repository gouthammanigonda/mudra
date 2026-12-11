import { describe, expect, it } from 'vitest';
import {
  changesSchema,
  limitsSchema,
  mergeLimits,
  operatorIdSchema,
  parseSnapshot,
  revisionSchema,
  seedLimits,
} from './limits.js';

describe('CFG-T01 approved runtime limits', () => {
  it('preserves the five approved defaults and immutable snapshots', () => {
    expect(seedLimits).toEqual({
      maxPdfBytesPerRequest: 25_000_000,
      maxPdfFilesPerRequest: 10,
      maxPdfPagesPerRequest: 50,
      maxRecipientsPerRequest: 10,
      maxUploadedMarkBytes: 2_000_000,
    });
    const snapshot = parseSnapshot({ revision: '1', limits: seedLimits });
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(Object.isFrozen(snapshot.limits)).toBe(true);
  });

  it('rejects unknown, missing, fractional and out-of-range values', () => {
    for (const value of [0, -1, 25_000_001, 1.5, '100', null]) {
      expect(limitsSchema.safeParse({ ...seedLimits, maxPdfBytesPerRequest: value }).success).toBe(
        false,
      );
    }
    expect(limitsSchema.safeParse({ ...seedLimits, unexpected: 1 }).success).toBe(false);
    expect(limitsSchema.safeParse({ maxPdfPagesPerRequest: 50 }).success).toBe(false);
    expect(limitsSchema.safeParse({ ...seedLimits, maxPdfPagesPerRequest: 1 }).success).toBe(false);
    expect(changesSchema.safeParse({}).success).toBe(false);
    expect(changesSchema.safeParse({ unexpected: 1 }).success).toBe(false);
  });

  it('does not authorize changed effective product policy', () => {
    expect(mergeLimits(seedLimits, { maxPdfPagesPerRequest: 50 })).toEqual(seedLimits);
    expect(() => mergeLimits(seedLimits, { maxPdfPagesPerRequest: 20 })).toThrow();
    expect(() =>
      parseSnapshot({ revision: '2', limits: { ...seedLimits, maxPdfPagesPerRequest: 20 } }),
    ).toThrow();
  });

  it('validates exact unsigned revision strings and immutable operator IDs', () => {
    for (const revision of ['1', '9007199254740993', '18446744073709551615']) {
      expect(revisionSchema.safeParse(revision).success).toBe(true);
    }
    for (const revision of ['0', '01', '-1', '1.0', 'abc', '18446744073709551616', 1]) {
      expect(revisionSchema.safeParse(revision).success).toBe(false);
    }
    expect(operatorIdSchema.safeParse('Fixture_1-2').success).toBe(true);
    for (const id of ['', ' abc', 'abc ', 'a@example.invalid', 'a'.repeat(37)]) {
      expect(operatorIdSchema.safeParse(id).success).toBe(false);
    }
  });
});
