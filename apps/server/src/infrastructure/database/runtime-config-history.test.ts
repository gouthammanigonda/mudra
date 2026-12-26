import { describe, expect, it } from 'vitest';
import { seedLimits } from '../../domains/runtime-config/limits.js';
import { seedPolicyV2 } from '../../domains/runtime-config/retention-policy.js';
import { decodeVersionedHistory } from './runtime-config-history.js';

const bootstrap = {
  revision: '1',
  schema_version: 1,
  actor_user_id: null,
  changed_at: '2026-12-15T21:00:00.000Z',
  previous_limits: null,
  previous_is_null: 1,
  new_limits: seedLimits,
};
const migration = {
  ...bootstrap,
  revision: '2',
  schema_version: 2,
  previous_limits: seedLimits,
  previous_is_null: 0,
  new_limits: seedPolicyV2,
};

describe('RET-04 versioned configuration history', () => {
  it('keeps the original v1 bootstrap shape and actor', () => {
    expect(decodeVersionedHistory(bootstrap)).toEqual({
      revision: '1',
      schemaVersion: 1,
      previousSchemaVersion: null,
      actorUserId: null,
      changedAt: bootstrap.changed_at,
      previousLimits: null,
      newLimits: seedLimits,
    });
  });

  it('decodes a system migration without inventing an operator', () => {
    const result = decodeVersionedHistory(migration);
    expect(result.actorUserId).toBeNull();
    expect(result.previousSchemaVersion).toBe(1);
    expect(result.schemaVersion).toBe(2);
    expect(result.previousLimits).toEqual(seedLimits);
    expect(result.newLimits).toEqual(seedPolicyV2);
  });

  it('decodes operator changes under their actual version', () => {
    const row = {
      ...migration,
      revision: '3',
      actor_user_id: 'fixture-operator',
      previous_limits: seedPolicyV2,
      new_limits: { ...seedPolicyV2, completedRetentionDays: 60 },
    };
    const result = decodeVersionedHistory(row);
    expect(result.previousSchemaVersion).toBe(2);
    expect(result.actorUserId).toBe('fixture-operator');
    expect(result.newLimits).toEqual(row.new_limits);
  });

  it('rejects corrupt or misclassified history rows', () => {
    for (const row of [
      { ...migration, schema_version: 3 },
      { ...migration, schema_version: 1, new_limits: seedLimits },
      { ...migration, previous_limits: seedPolicyV2 },
      { ...migration, new_limits: { ...seedPolicyV2, completedRetentionDays: 60 } },
      { ...migration, actor_user_id: 'fixture-operator' },
      { ...migration, previous_is_null: 1 },
      { ...migration, changed_at: '2026-02-30T00:00:00.000Z' },
      { ...bootstrap, new_limits: { ...seedLimits, maxPdfFilesPerRequest: 9 } },
    ]) {
      expect(() => decodeVersionedHistory(row)).toThrow();
    }
  });
});
