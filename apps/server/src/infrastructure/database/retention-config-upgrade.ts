import { sql, type Transaction } from 'kysely';
import {
  assertEffectivePolicy,
  maximumRevision,
  revisionSchema,
  sameLimits,
} from '../../domains/runtime-config/limits.js';
import { upgradeQuotaPolicyV1 } from '../../domains/runtime-config/retention-policy.js';
import { decodeVersionedHistory } from './runtime-config-history.js';
import { readActive } from './runtime-config-repository.js';

type Db = Transaction<Record<string, never>>;

// Controlled, quiesced migration only, after verifying ledger and history CHECK.
export async function upgradeRetentionConfigData(tx: Db) {
  const previous = await readActive(tx, 'update');
  assertEffectivePolicy(previous.limits);
  if (previous.revision === maximumRevision) throw new Error('Configuration revision exhausted');

  const { rows } = await sql<Parameters<typeof decodeVersionedHistory>[0]>`SELECT
    CAST(revision AS CHAR) AS revision, schema_version, actor_user_id,
    CONCAT(LEFT(DATE_FORMAT(changed_at, '%Y-%m-%dT%H:%i:%s.%f'), 23), 'Z') AS changed_at,
    previous_limits_json IS NULL AS previous_is_null,
    CASE WHEN JSON_STORAGE_SIZE(previous_limits_json) <= 1024 THEN previous_limits_json END AS previous_limits,
    CASE WHEN JSON_STORAGE_SIZE(new_limits_json) <= 1024 THEN new_limits_json END AS new_limits
    FROM runtime_product_config_history ORDER BY runtime_product_config_history.revision DESC LIMIT 1001 FOR UPDATE`.execute(
    tx,
  );
  const latest = BigInt(previous.revision);
  const expectedCount = Number(latest < 1000n ? latest : 1000n);
  if (rows.length !== expectedCount) throw new Error('Invalid configuration history length');

  let expected = latest;
  let nextLimits = previous.limits;
  for (const row of rows) {
    const entry = decodeVersionedHistory(row);
    if (
      entry.schemaVersion !== 1 ||
      BigInt(entry.revision) !== expected ||
      !sameLimits(entry.newLimits, nextLimits)
    ) {
      throw new Error('Invalid configuration history chain');
    }
    expected -= 1n;
    if (entry.previousLimits !== null) nextLimits = entry.previousLimits;
  }

  const nextRevision = revisionSchema.parse((latest + 1n).toString());
  const next = upgradeQuotaPolicyV1(previous.limits);
  const clock = await sql<{ now: string }>`SELECT
    LEFT(DATE_FORMAT(UTC_TIMESTAMP(3), '%Y-%m-%d %H:%i:%s.%f'), 23) AS now`.execute(tx);
  const now = clock.rows[0]?.now;
  if (!now) throw new Error('Database clock is unavailable');

  await sql`INSERT INTO runtime_product_config_history
    (revision, schema_version, actor_user_id, changed_at, previous_limits_json, new_limits_json)
    VALUES (${nextRevision}, 2, NULL, ${now}, ${JSON.stringify(previous.limits)}, ${JSON.stringify(next)})`.execute(
    tx,
  );
  const changed = await sql`UPDATE runtime_product_config SET
    schema_version = 2, revision = ${nextRevision}, limits_json = ${JSON.stringify(next)}, updated_at = ${now}
    WHERE id = 1 AND schema_version = 1 AND revision = CAST(${previous.revision} AS UNSIGNED)`.execute(
    tx,
  );
  if (changed.numAffectedRows !== 1n) throw new Error('Configuration upgrade did not advance');
  const cutoff = BigInt(nextRevision) - 1000n;
  if (cutoff > 0n) {
    await sql`DELETE FROM runtime_product_config_history WHERE revision <= CAST(${cutoff.toString()} AS UNSIGNED)`.execute(
      tx,
    );
  }
  return { revision: nextRevision, limits: next };
}
