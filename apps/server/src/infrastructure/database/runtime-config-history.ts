import {
  limitsSchema,
  operatorIdSchema,
  revisionSchema,
  sameLimits,
  seedLimits,
} from '../../domains/runtime-config/limits.js';
import {
  policyV2Schema,
  samePolicyV2,
  upgradeQuotaPolicyV1,
} from '../../domains/runtime-config/retention-policy.js';

type HistoryRow = {
  revision: string;
  schema_version: number;
  actor_user_id: string | null;
  changed_at: string;
  previous_limits: unknown;
  previous_is_null: number;
  new_limits: unknown;
};

function json(value: unknown): unknown {
  return typeof value === 'string' ? JSON.parse(value) : value;
}

// Preserve the historical shape: do not synthesize retention keys in v1 records.
export function decodeVersionedHistory(row: HistoryRow) {
  const revision = revisionSchema.parse(row.revision);
  const schemaVersion = row.schema_version;
  const isBootstrap = revision === '1';
  const isMigration = !isBootstrap && row.actor_user_id === null;
  const validInstant =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(row.changed_at) &&
    Number.isFinite(Date.parse(row.changed_at)) &&
    new Date(row.changed_at).toISOString() === row.changed_at;
  if (
    !validInstant ||
    (schemaVersion !== 1 && schemaVersion !== 2) ||
    (row.previous_is_null !== 0 && row.previous_is_null !== 1) ||
    Boolean(row.previous_is_null) !== isBootstrap ||
    (isBootstrap && (schemaVersion !== 1 || row.actor_user_id !== null)) ||
    (isMigration && schemaVersion !== 2)
  ) {
    throw new Error('Invalid configuration history row');
  }

  const actorUserId =
    isBootstrap || isMigration ? null : operatorIdSchema.parse(row.actor_user_id);
  const previousSchemaVersion = isBootstrap ? null : isMigration ? 1 : schemaVersion;
  const previousLimits =
    previousSchemaVersion === null
      ? null
      : previousSchemaVersion === 1
        ? limitsSchema.parse(json(row.previous_limits))
        : policyV2Schema.parse(json(row.previous_limits));
  const newLimits =
    schemaVersion === 1
      ? limitsSchema.parse(json(row.new_limits))
      : policyV2Schema.parse(json(row.new_limits));

  if (isBootstrap && !sameLimits(limitsSchema.parse(newLimits), seedLimits))
    throw new Error('Invalid configuration seed history');
  if (
    isMigration &&
    !samePolicyV2(policyV2Schema.parse(newLimits), upgradeQuotaPolicyV1(previousLimits))
  )
    throw new Error('Invalid configuration migration history');

  return {
    revision,
    schemaVersion,
    previousSchemaVersion,
    actorUserId,
    changedAt: row.changed_at,
    previousLimits,
    newLimits,
  };
}
