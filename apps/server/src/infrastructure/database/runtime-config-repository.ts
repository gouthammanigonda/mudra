import { sql, type Kysely } from 'kysely';
import {
  limitsSchema,
  limitsSchemaVersion,
  operatorIdSchema,
  revisionSchema,
  type Snapshot,
} from '../../domains/runtime-config/limits.js';

import {
  policyV2Schema,
  policyV2Version,
  type PolicyV2,
} from '../../domains/runtime-config/retention-policy.js';
import { decodeVersionedHistory } from './runtime-config-history.js';

export type RuntimeConfigDb = Kysely<Record<string, never>>;
type ActiveRow = { schema_version: number; revision: string; limits_json: unknown };
type HistoryRow = {
  revision: string;
  schema_version: number;
  actor_user_id: string | null;
  changed_at: string;
  previous_limits: unknown;
  previous_is_null: number;
  new_limits: unknown;
};

const snapshotLimitBytes = 1024;
const historyWindow = 1000n;
const pageSize = 25;
const readDeadline = sql`/*+ MAX_EXECUTION_TIME(1800) */`;

function decodeLimits(value: unknown) {
  return Object.freeze(limitsSchema.parse(typeof value === 'string' ? JSON.parse(value) : value));
}

function requireVersion(schemaVersion: number) {
  if (schemaVersion !== limitsSchemaVersion) throw new Error('Unsupported runtime configuration');
}

async function readActiveRow(db: RuntimeConfigDb, mode: 'advisory' | 'admission' | 'update') {
  const lock = mode === 'admission' ? sql`FOR SHARE` : mode === 'update' ? sql`FOR UPDATE` : sql``;
  const { rows } = await sql<ActiveRow>`SELECT ${readDeadline}
    schema_version, CAST(revision AS CHAR) AS revision,
    CASE WHEN JSON_STORAGE_SIZE(limits_json) <= ${snapshotLimitBytes} THEN limits_json END AS limits_json
    FROM runtime_product_config WHERE id = 1 ${lock}`.execute(db);
  const row = rows[0];
  if (!row) throw new Error('Runtime configuration is missing');
  return row;
}

export async function readActive(
  db: RuntimeConfigDb,
  mode: 'advisory' | 'admission' | 'update',
): Promise<Snapshot> {
  const row = await readActiveRow(db, mode);
  requireVersion(row.schema_version);
  return Object.freeze({
    revision: revisionSchema.parse(row.revision),
    limits: decodeLimits(row.limits_json),
  });
}

async function persistRevision(
  tx: RuntimeConfigDb,
  actor: string,
  previous: Snapshot | PolicySnapshot,
  next: Snapshot | PolicySnapshot,
  schemaVersion: 1 | 2,
) {
  const { rows } = await sql<{ now: string }>`SELECT
    LEFT(DATE_FORMAT(UTC_TIMESTAMP(3), '%Y-%m-%d %H:%i:%s.%f'), 23) AS now`.execute(tx);
  const now = rows[0]?.now;
  if (!now) throw new Error('Database clock is unavailable');
  const values = JSON.stringify(next.limits);
  await sql`INSERT INTO runtime_product_config_history
    (revision, schema_version, actor_user_id, changed_at, previous_limits_json, new_limits_json)
    VALUES (${next.revision}, ${schemaVersion}, ${actor}, ${now},
      ${JSON.stringify(previous.limits)}, ${values})`.execute(tx);
  const updated = await sql`UPDATE runtime_product_config
    SET revision = ${next.revision}, limits_json = ${values}, updated_at = ${now}
    WHERE id = 1 AND schema_version = ${schemaVersion}
      AND revision = CAST(${previous.revision} AS UNSIGNED)`.execute(tx);
  if (updated.numAffectedRows !== 1n) throw new Error('Configuration revision did not advance');
  const cutoff = BigInt(next.revision) - historyWindow;
  if (cutoff > 0n) {
    await sql`DELETE FROM runtime_product_config_history WHERE revision <= CAST(${cutoff.toString()} AS UNSIGNED)`.execute(
      tx,
    );
  }
}

export function storeRevision(
  tx: RuntimeConfigDb,
  actor: string,
  previous: Snapshot,
  next: Snapshot,
) {
  return persistRevision(tx, actor, previous, next, limitsSchemaVersion);
}

function decodeHistory(row: HistoryRow) {
  requireVersion(row.schema_version);
  const revision = revisionSchema.parse(row.revision);
  const isBootstrap = revision === '1';
  if (
    (row.actor_user_id === null) !== isBootstrap ||
    Boolean(row.previous_is_null) !== isBootstrap ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(row.changed_at)
  )
    throw new Error('Invalid configuration history row');
  return {
    revision,
    actorUserId: isBootstrap ? null : operatorIdSchema.parse(row.actor_user_id),
    changedAt: row.changed_at,
    previousLimits: isBootstrap ? null : decodeLimits(row.previous_limits),
    newLimits: decodeLimits(row.new_limits),
  };
}

function readHistoryPage<T extends { revision: string }>(
  db: RuntimeConfigDb,
  beforeRevision: string | undefined,
  decode: (row: HistoryRow) => T,
) {
  return db
    .transaction()
    .setIsolationLevel('repeatable read')
    .execute(async (tx) => {
      const floor = await sql<{ revision: string }>`SELECT ${readDeadline}
      CAST(MIN(revision) AS CHAR) AS revision FROM runtime_product_config_history`.execute(tx);
      const oldestRetainedRevision = revisionSchema.parse(floor.rows[0]?.revision);
      const where =
        beforeRevision === undefined
          ? sql``
          : sql`WHERE revision < CAST(${beforeRevision} AS UNSIGNED)`;
      const page = await sql<HistoryRow>`SELECT ${readDeadline}
      CAST(revision AS CHAR) AS revision, schema_version, actor_user_id,
      CONCAT(LEFT(DATE_FORMAT(changed_at, '%Y-%m-%dT%H:%i:%s.%f'), 23), 'Z') AS changed_at,
      previous_limits_json IS NULL AS previous_is_null,
      CASE WHEN JSON_STORAGE_SIZE(previous_limits_json) <= ${snapshotLimitBytes} THEN previous_limits_json END AS previous_limits,
      CASE WHEN JSON_STORAGE_SIZE(new_limits_json) <= ${snapshotLimitBytes} THEN new_limits_json END AS new_limits
      FROM runtime_product_config_history ${where}
      ORDER BY runtime_product_config_history.revision DESC LIMIT ${pageSize + 1}`.execute(tx);
      const data = page.rows.slice(0, pageSize).map(decode);
      const nextBeforeRevision =
        page.rows.length > pageSize ? (data.at(-1)?.revision ?? null) : null;
      return { data, meta: { oldestRetainedRevision, nextBeforeRevision } };
    });
}

export function readHistory(db: RuntimeConfigDb, beforeRevision?: string) {
  return readHistoryPage(db, beforeRevision, decodeHistory);
}

export type PolicySnapshot = Readonly<{ revision: string; limits: PolicyV2 }>;

// The v2 path is explicit. Existing v1 callers still reject a v2 active row.
export async function readActiveV2(
  db: RuntimeConfigDb,
  mode: 'advisory' | 'admission' | 'update',
): Promise<PolicySnapshot> {
  const row = await readActiveRow(db, mode);
  if (row.schema_version !== policyV2Version) throw new Error('Unsupported runtime configuration');
  const value: unknown =
    typeof row.limits_json === 'string' ? JSON.parse(row.limits_json) : row.limits_json;
  return Object.freeze({
    revision: revisionSchema.parse(row.revision),
    limits: Object.freeze(policyV2Schema.parse(value)),
  });
}

export function readHistoryV2(db: RuntimeConfigDb, beforeRevision?: string) {
  return readHistoryPage(db, beforeRevision, decodeVersionedHistory);
}

export async function storeRevisionV2(
  tx: RuntimeConfigDb,
  actor: string,
  previous: PolicySnapshot,
  next: PolicySnapshot,
) {
  // The caller holds the singleton UPDATE lock and owns the enclosing transaction.
  const previousRevision = revisionSchema.parse(previous.revision);
  const nextRevision = revisionSchema.parse(next.revision);
  if (BigInt(nextRevision) !== BigInt(previousRevision) + 1n)
    throw new Error('Invalid configuration revision transition');

  const previousPolicy = policyV2Schema.parse(previous.limits);
  const nextPolicy = policyV2Schema.parse(next.limits);
  await persistRevision(
    tx,
    operatorIdSchema.parse(actor),
    { revision: previousRevision, limits: previousPolicy },
    { revision: nextRevision, limits: nextPolicy },
    policyV2Version,
  );
}
