import { describe, expect, it } from 'vitest';
import { limitsSchema, seedLimits } from './limits.js';
import {
  advanceDraftRetention,
  assertEffectivePolicyV2,
  isRetentionDue,
  pinRetention,
  policyV2ChangesSchema,
  policyV2Schema,
  projectQuotaLimits,
  seedPolicyV2,
  upgradeQuotaPolicyV1,
} from './retention-policy.js';

describe('RET-01 and RET-05 versioned policy', () => {
  it('extends v1 without changing its strict five-key projection', () => {
    expect(upgradeQuotaPolicyV1(seedLimits)).toEqual(seedPolicyV2);
    expect(projectQuotaLimits(seedPolicyV2)).toEqual(seedLimits);
    expect(limitsSchema.safeParse(seedPolicyV2).success).toBe(false);
    expect(policyV2Schema.safeParse(seedLimits).success).toBe(false);
    expect(seedPolicyV2.inactiveDraftRetentionDays).toBe(30);
    expect(seedPolicyV2.completedRetentionDays).toBe(90);
    expect(seedPolicyV2.cancelledRetentionDays).toBe(90);
    expect(seedPolicyV2.expiredRetentionDays).toBe(90);
    expect(seedPolicyV2.failedRetentionDays).toBe(90);
  });

  it('rejects invalid or unapproved policies and accepts strict partial shape', () => {
    for (const days of [0, -1, 31, 1.5, null, '30']) {
      expect(
        policyV2Schema.safeParse({ ...seedPolicyV2, inactiveDraftRetentionDays: days }).success,
      ).toBe(false);
    }
    expect(policyV2Schema.safeParse({ ...seedPolicyV2, unknown: 1 }).success).toBe(false);
    expect(policyV2ChangesSchema.safeParse({}).success).toBe(false);
    expect(policyV2ChangesSchema.safeParse({ unknown: 1 }).success).toBe(false);
    expect(policyV2ChangesSchema.safeParse({ completedRetentionDays: 60 }).success).toBe(true);
    expect(() =>
      assertEffectivePolicyV2({ ...seedPolicyV2, completedRetentionDays: 60 }),
    ).toThrow();
    expect(() => assertEffectivePolicyV2(seedPolicyV2)).not.toThrow();
  });
});

describe('RET-02 retention pin primitives', () => {
  const now = '2026-03-07T12:34:56.789Z';

  it('pins independently and does not change old pins after policy change', () => {
    const synthetic = {
      ...seedPolicyV2,
      completedRetentionDays: 60,
      cancelledRetentionDays: 50,
      expiredRetentionDays: 40,
      failedRetentionDays: 20,
    };
    const original = pinRetention('COMPLETED', seedPolicyV2, '1', now);
    expect(original.days).toBe(90);
    expect(pinRetention('COMPLETED', synthetic, '2', now).days).toBe(60);
    expect(pinRetention('CANCELLED', synthetic, '2', now).days).toBe(50);
    expect(pinRetention('EXPIRED', synthetic, '2', now).days).toBe(40);
    expect(pinRetention('FINALIZATION_FAILED', synthetic, '2', now).days).toBe(20);
    expect(original.days).toBe(90);
    expect(Object.isFrozen(original)).toBe(true);
  });

  it('uses UTC 24-hour arithmetic and an inclusive millisecond boundary', () => {
    const pin = pinRetention('DRAFT', seedPolicyV2, '1', now);
    expect(pin.purgeAt).toBe('2026-04-06T12:34:56.789Z');
    expect(isRetentionDue(pin, '2026-04-06T12:34:56.788Z')).toBe(false);
    expect(isRetentionDue(pin, pin.purgeAt)).toBe(true);
    expect(() => advanceDraftRetention(pin, pin.purgeAt)).toThrow();
    const advanced = advanceDraftRetention(pin, '2026-03-08T12:34:56.789Z');
    expect(advanced).toEqual({
      configRevision: '1',
      days: 30,
      purgeAt: '2026-04-07T12:34:56.789Z',
    });
    expect(() => pinRetention('DRAFT', seedPolicyV2, '0', now)).toThrow();
    expect(() => pinRetention('DRAFT', seedPolicyV2, '1', '2026-02-30T00:00:00.000Z')).toThrow();
  });
});
