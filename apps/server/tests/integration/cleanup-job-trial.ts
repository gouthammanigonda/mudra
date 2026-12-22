import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { z } from 'zod';
import type { Pool } from 'mysql2';
import type { Config } from '../../src/app/config.js';
import {
  withAccountTransaction,
  type AccountAuthorityScope,
} from '../../src/domains/identity/account-authority.js';
import { objectIdentity } from '../../src/domains/documents/private-object.js';
import { requireFencedDocumentCleanup } from '../../src/infrastructure/database/document-cleanup-inspection.js';
import {
  accountDeletionIntentSchema,
  canonicalUuidV4Schema,
  type AccountDeletionIntent,
  type IndependentRecoveryLedger,
} from '../../src/infrastructure/recovery/recovery-ledger.js';
import type {
  CleanupAttempt,
  SettlementStore,
} from '../../src/infrastructure/cleanup/object-settlement.js';

export function requireJobTrial(config: Config) {
  if (
    process.env.CI !== 'true' ||
    config.DB_HOST !== '127.0.0.1' ||
    config.DB_USER !== 'mudra_test' ||
    config.DB_PASSWORD !== 'synthetic-test-only' ||
    ![
      'mudra_combined_fresh_test',
      'mudra_bfr02_job_restore_test',
      'mudra_bfr02_e2e_test',
      'mudra_bfr02_e2e_restore_test',
      'mudra_db_prop_001_test',
    ].includes(config.DB_NAME)
  )
    throw Error('Disposable job trial required');
}
const payloadSchema = z.strictObject({
  version: z.literal(1),
  intentId: canonicalUuidV4Schema,
  objectId: canonicalUuidV4Schema,
});
const type = 'ORIGINAL_SETTLEMENT';
const key = (intentId: string, objectId: string) =>
  'original-settlement:' + intentId + ':' + objectId;
type Row = {
  id: string;
  logical_key: string;
  payload: string;
  state: string;
  owner: string | null;
  fence: string;
  attempt: number;
  max_attempts: number;
  due: number;
  live: number;
};
async function job(scope: AccountAuthorityScope, id: string) {
  const r =
    await sql<Row>`SELECT id,logical_key,CAST(payload AS CHAR) AS payload,state,lease_owner AS owner,
 CAST(fence AS CHAR) AS fence,attempt,max_attempts,run_at<=UTC_TIMESTAMP(3) AS due,
 COALESCE(lease_until>UTC_TIMESTAMP(3),0) AS live FROM job WHERE id=${id}
 AND type=${type} AND document_id IS NULL FOR UPDATE`.execute(scope.db);
  const row = r.rows[0];
  if (!row || Buffer.byteLength(row.payload) > 512) throw Error('Unavailable job');
  return { row, payload: payloadSchema.parse(JSON.parse(row.payload)) };
}
async function inventory(scope: AccountAuthorityScope, id: string) {
  const identity = objectIdentity('ORIGINAL', id);
  // Follow DOC-018 lock order: upload_reservation -> document_file -> storage_object.
  const holds =
    await sql`SELECT id FROM upload_reservation WHERE object_id=${id} LIMIT 1 FOR UPDATE`.execute(
      scope.db,
    );
  const files =
    await sql`SELECT id FROM document_file WHERE object_id=${id} LIMIT 1 FOR UPDATE`.execute(
      scope.db,
    );
  if (holds.rows.length || files.rows.length) throw Error('References remain');
  const r = await sql<{ object_key: string; state: string; due: number }>`SELECT object_key,state,
 COALESCE(delete_after<=UTC_TIMESTAMP(3),0) AS due FROM storage_object WHERE id=${id}
 AND kind='ORIGINAL' FOR UPDATE`.execute(scope.db);
  const object = r.rows[0];
  if (!object || object.object_key !== identity.key || object.due !== 1)
    throw Error('Invalid object');
  return object;
}
// The schema and ledger/provider are disposable only. No assertion of a complete hosted reference inventory.
export function createJobTrial(
  config: Config,
  pool: Pool,
  ledger: Pick<IndependentRecoveryLedger, 'readDurableAccountIntent'>,
  authorizedOriginal: (intentId: string, objectId: string) => boolean,
) {
  requireJobTrial(config);
  const confirm = async (intentId: string) => {
    const record = accountDeletionIntentSchema.parse(
      await ledger.readDurableAccountIntent(intentId),
    );
    if (record.intentId !== intentId) throw Error('Wrong intent');
    return record;
  };
  const locked = async <T>(
    intent: AccountDeletionIntent,
    work: (s: AccountAuthorityScope) => Promise<T>,
  ) =>
    withAccountTransaction(
      pool,
      { userId: intent.accountId, isolationLevel: 'READ COMMITTED' },
      async (scope) => {
        await requireFencedDocumentCleanup(scope, intent);
        return work(scope);
      },
    );
  const requireOriginalAuthority = (intentId: string, objectId: string) => {
    if (!authorizedOriginal(intentId, objectId)) throw Error('Original not bound to intent');
  };
  const binding = (
    id: string,
    payload: z.infer<typeof payloadSchema>,
    intent: AccountDeletionIntent,
  ): CleanupAttempt => {
    if (payload.intentId !== intent.intentId) throw Error('Wrong intent');
    requireOriginalAuthority(intent.intentId, payload.objectId);
    return { attemptId: id, objectId: payload.objectId, intent };
  };
  const enqueue = async (intentId: string, objectId: string, rollback = false) => {
    const intent = await confirm(intentId);
    const payload = payloadSchema.parse({ version: 1, intentId, objectId });
    return locked(intent, async (scope) => {
      requireOriginalAuthority(intentId, objectId);
      await inventory(scope, objectId);
      const logical = key(intentId, objectId);
      const old = await sql<{
        id: string;
      }>`SELECT id FROM job WHERE logical_key=${logical} FOR UPDATE`.execute(scope.db);
      if (old.rows[0]) {
        const existing = await job(scope, old.rows[0].id);
        if (existing.payload.intentId !== intentId || existing.payload.objectId !== objectId)
          throw Error('Binding mismatch');
        return old.rows[0].id;
      }
      const id = randomUUID();
      await sql`INSERT INTO job (id,document_id,type,logical_key,payload,state,run_at,fence,attempt,max_attempts,created_at,updated_at)
 VALUES (${id},NULL,${type},${logical},${JSON.stringify(payload)},'PENDING',UTC_TIMESTAMP(3),0,0,3,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`.execute(
        scope.db,
      );
      if (rollback) throw Error('Synthetic rollback');
      return id;
    });
  };
  const claim = async (intentId: string, id: string, owner: string) => {
    const intent = await confirm(intentId);
    z.string().min(1).max(80).parse(owner);
    return locked(intent, async (scope) => {
      const { row, payload } = await job(scope, id);
      const attempt = binding(id, payload, intent);
      if (row.logical_key !== key(intentId, attempt.objectId)) throw Error('Binding mismatch');
      if (
        row.attempt >= row.max_attempts ||
        !((row.state === 'PENDING' && row.due === 1) || (row.state === 'RUNNING' && row.live === 0))
      )
        return null;
      await inventory(scope, attempt.objectId);
      await sql`UPDATE job SET state='RUNNING',lease_owner=${owner},lease_until=UTC_TIMESTAMP(3)+INTERVAL 60 SECOND,
 fence=fence+1,attempt=attempt+1,updated_at=UTC_TIMESTAMP(3) WHERE id=${id}`.execute(scope.db);
      const next = await job(scope, id);
      return { attempt, claim: { jobId: id, owner, fence: next.row.fence } };
    });
  };
  const store: SettlementStore = {
    async locked(candidate, claim, work) {
      const intent = await confirm(candidate.intent.intentId);
      return locked(intent, async (scope) => {
        const { row, payload } = await job(scope, claim.jobId);
        const durable = binding(row.id, payload, intent);
        if (
          row.logical_key !== key(intent.intentId, payload.objectId) ||
          row.state !== 'RUNNING' ||
          row.live !== 1 ||
          !row.owner
        )
          throw Error('Not leased');
        const object = await inventory(scope, durable.objectId);
        const owned = async () => {
          const latest = await job(scope, row.id);
          return (
            latest.row.state === 'RUNNING' &&
            latest.row.live === 1 &&
            latest.row.owner === claim.owner &&
            latest.row.fence === claim.fence
          );
        };
        return work(
          {
            binding: durable,
            claim: { jobId: row.id, owner: row.owner, fence: row.fence },
            leaseActive: true,
            key: object.object_key,
            kind: 'ORIGINAL',
            state: object.state,
            due: true,
            files: 0,
            reservations: 0,
            marks: 0,
            attempts: 0,
            finals: 0,
            inventoryComplete: true,
            writesClosed: true,
          },
          {
            async markDeleting() {
              if (!(await owned())) return false;
              const marked = await sql`UPDATE storage_object o JOIN job j ON j.id=${row.id}
 SET o.state='DELETING' WHERE o.id=${durable.objectId} AND j.state='RUNNING'
 AND BINARY j.lease_owner=BINARY ${claim.owner} AND j.fence=${claim.fence}
 AND j.lease_until>UTC_TIMESTAMP(3)`.execute(scope.db);
              return marked.numAffectedRows === 1n;
            },
            async recordAbsence() {
              if (!(await owned())) return false;
              const result =
                await sql`UPDATE job SET state='SUCCEEDED',lease_owner=NULL,lease_until=NULL,updated_at=UTC_TIMESTAMP(3)
 WHERE id=${row.id} AND state='RUNNING' AND BINARY lease_owner=BINARY ${claim.owner}
 AND fence=${claim.fence} AND lease_until>UTC_TIMESTAMP(3)`.execute(scope.db);
              return result.numAffectedRows === 1n;
            },
          },
        );
      });
    },
  };
  return { enqueue, claim, store };
}
