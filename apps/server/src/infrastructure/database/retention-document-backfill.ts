import { sql, type Transaction } from 'kysely';
import { assertEffectivePolicy } from '../../domains/runtime-config/limits.js';
import {
  pinRetention,
  retentionStatusSchema,
  upgradeQuotaPolicyV1,
} from '../../domains/runtime-config/retention-policy.js';
import { readActive } from './runtime-config-repository.js';

type Db = Transaction<Record<string, never>>;
type LegacyRow = {
  id: string;
  status: string;
  last_meaningful_at: string;
  terminal_at: string | null;
  first_failed_at: string | null;
  purge_at: string | null;
  fenced: number;
  purge_generation: string;
  retention_config_revision: string | null;
  retention_days: number | null;
};

// Only run under write quiescence in the same transaction as the v1-to-v2 upgrade.
// Historical retention was fixed at approved 30/90 days. Never use v2 live defaults
// to reinterpret a legacy deadline, and never repair a fenced row by assumption.
export async function backfillLegacyRetentionPins(tx: Db) {
  const legacy = await readActive(tx, 'update');
  assertEffectivePolicy(legacy.limits);
  const policy = upgradeQuotaPolicyV1(legacy.limits);
  let after = '';
  let count = 0;

  for (;;) {
    const { rows } = await sql<LegacyRow>`SELECT id, status,
      CONCAT(LEFT(DATE_FORMAT(last_meaningful_at, '%Y-%m-%dT%H:%i:%s.%f'), 23), 'Z') AS last_meaningful_at,
      CONCAT(LEFT(DATE_FORMAT(terminal_at, '%Y-%m-%dT%H:%i:%s.%f'), 23), 'Z') AS terminal_at,
      CONCAT(LEFT(DATE_FORMAT(first_failed_at, '%Y-%m-%dT%H:%i:%s.%f'), 23), 'Z') AS first_failed_at,
      CONCAT(LEFT(DATE_FORMAT(purge_at, '%Y-%m-%dT%H:%i:%s.%f'), 23), 'Z') AS purge_at,
      purge_started_at IS NOT NULL AS fenced, CAST(purge_generation AS CHAR) AS purge_generation,
      CAST(retention_config_revision AS CHAR) AS retention_config_revision, retention_days
      FROM document WHERE id > ${after} ORDER BY id LIMIT 100 FOR UPDATE`.execute(tx);
    if (rows.length === 0) return count;

    for (const row of rows) {
      if (
        row.fenced !== 0 ||
        row.purge_generation !== '0' ||
        row.retention_config_revision !== null ||
        row.retention_days !== null
      )
        throw new Error('Legacy retention fence or pin requires reconciliation');

      const retry = row.status === 'FINALIZING' && row.first_failed_at !== null;
      const active = ['AWAITING', 'PARTIAL', 'FINALIZING'].includes(row.status);
      if (active && !retry) {
        if (row.purge_at !== null || row.first_failed_at !== null || row.terminal_at !== null)
          throw new Error('Unexpected active retention state');
      } else {
        const status = retentionStatusSchema.parse(retry ? 'FINALIZATION_FAILED' : row.status);
        const anchor =
          status === 'DRAFT'
            ? row.last_meaningful_at
            : status === 'FINALIZATION_FAILED'
              ? row.first_failed_at
              : row.terminal_at;
        if (anchor === null) throw new Error('Missing legacy retention anchor');
        if (status === 'DRAFT' && (row.terminal_at !== null || row.first_failed_at !== null))
          throw new Error('Unexpected draft retention state');
        const pin = pinRetention(status, policy, legacy.revision, anchor);
        if (row.purge_at !== null && row.purge_at !== pin.purgeAt)
          throw new Error('Legacy retention deadline requires reconciliation');

        const changed = await sql`UPDATE document SET
          retention_config_revision = ${pin.configRevision}, retention_days = ${pin.days},
          purge_at = ${pin.purgeAt.replace('T', ' ').slice(0, -1)}
          WHERE id = ${row.id} AND purge_started_at IS NULL AND retention_config_revision IS NULL
            AND retention_days IS NULL`.execute(tx);
        if (changed.numAffectedRows !== 1n) throw new Error('Legacy pin update lost');
        count += 1;
      }
      after = row.id;
    }
  }
}
