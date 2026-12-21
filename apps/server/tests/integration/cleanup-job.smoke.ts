import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { sql } from 'kysely';
import { createPool } from 'mysql2';
import { loadConfig } from '../../src/app/config.js';
import { newObjectIdentity } from '../../src/domains/documents/private-object.js';
import { createDatabase, databasePoolOptions } from '../../src/infrastructure/database/database.js';
import { accountDeletionIntentSchema } from '../../src/infrastructure/recovery/recovery-ledger.js';
import {
  createSettlementWorker,
  type SettlementClaim,
} from '../../src/infrastructure/cleanup/object-settlement.js';
import { createSettlementJobRunner } from '../../src/infrastructure/cleanup/run-settlement-job.js';
import { rehearseCleanupJobMigration } from './cleanup-job-schema.js';
import { createJobTrial, requireJobTrial } from './cleanup-job-trial.js';

const config = loadConfig();
requireJobTrial(config);
const path = process.env.BFR_UPLOAD_RESTORE_FIXTURE;
assert.ok(path);
const fixture = JSON.parse(await readFile(path, 'utf8'));
const intent = accountDeletionIntentSchema.parse(fixture.fenced);
const otherIntent = accountDeletionIntentSchema.parse(fixture.unrelatedFence);
const authorized = new Set<string>();
const pool = createPool(databasePoolOptions(config));
const db = createDatabase(config);
const ledger = {
  async readDurableAccountIntent(id: string) {
    if (id === intent.intentId) return intent;
    if (id === otherIntent.intentId) return otherIntent;
    return null;
  },
};
// Seeded independently of the job rows so a valid fence alone cannot grant object authority.
const trial = createJobTrial(
  config,
  pool,
  ledger,
  (intentId, objectId) => intentId === intent.intentId && authorized.has(objectId),
);
let removals = 0;
let uncertain = true;
let expireOnVerify: string | null = null;
let beforeSettlement: (() => Promise<void>) | undefined;
const worker = createSettlementWorker(ledger, trial.store, {
  async writes() {
    const intervene = beforeSettlement;
    beforeSettlement = undefined;
    await intervene?.();
    return 'settled';
  },
  async remove() {
    removals++;
    return uncertain ? 'unknown' : 'acknowledged';
  },
  async verify() {
    if (expireOnVerify) await expire(expireOnVerify);
    return 'absent-all-versions';
  },
});
const runJob = createSettlementJobRunner(trial.claim, worker);
const signal = new AbortController().signal;
const expire = async (id: string) =>
  sql`UPDATE job SET lease_until=UTC_TIMESTAMP(3)-INTERVAL 1 SECOND WHERE id=${id}`.execute(db);
try {
  if (config.DB_NAME === 'mudra_combined_fresh_test') {
    // Explicit trial, after the normal 20-entry baseline and recovery checks.
    const migrations = await Promise.all([
      rehearseCleanupJobMigration(config),
      rehearseCleanupJobMigration(config),
    ]);
    assert.deepEqual(migrations.sort(), [0, 1]);
    assert.equal(await rehearseCleanupJobMigration(config), 0);
    console.info('BFR02_JOB_CANDIDATE_CONCURRENT_APPLICATION_PASS');
    const prefix = await sql<{
      name: string;
    }>`SELECT name FROM kysely_migration ORDER BY name`.execute(db);
    assert.equal(prefix.rows.length, 20);
    assert.equal(prefix.rows.at(-1)?.name, '0020_upload_idempotency_record');
    const original = newObjectIdentity('ORIGINAL');
    const objectId = original.id;
    await sql`INSERT INTO storage_object(id,object_key,kind,state,created_at,delete_after)
 VALUES(${objectId},${original.key},'ORIGINAL','STAGED',UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`.execute(
      db,
    );
    await assert.rejects(trial.enqueue(otherIntent.intentId, objectId), /Original not bound/);
    authorized.add(objectId);
    await assert.rejects(trial.enqueue(intent.intentId, objectId, true), /Synthetic rollback/);
    assert.equal((await sql`SELECT id FROM job`.execute(db)).rows.length, 0);
    const [id, duplicate] = await Promise.all([
      trial.enqueue(intent.intentId, objectId),
      trial.enqueue(intent.intentId, objectId),
    ]);
    assert.equal(id, duplicate);
    // The shared fixture is otherwise not due. Make it due in this isolated trial
    // to prove references still prevent enqueue, then restore its metadata.
    await sql`UPDATE storage_object SET delete_after=UTC_TIMESTAMP(3) WHERE id=${fixture.sharedObject}`.execute(
      db,
    );
    authorized.add(fixture.sharedObject);
    try {
      await assert.rejects(
        trial.enqueue(intent.intentId, fixture.sharedObject),
        /References remain/,
      );
    } finally {
      authorized.delete(fixture.sharedObject);
      await sql`UPDATE storage_object SET delete_after=NULL WHERE id=${fixture.sharedObject}`.execute(
        db,
      );
    }
    const claims = await Promise.all([
      trial.claim(intent.intentId, id, 'first'),
      trial.claim(intent.intentId, id, 'second'),
    ]);
    const won = claims.filter((x) => x !== null);
    assert.equal(won.length, 1);
    const first = won[0]!;
    assert.equal(first.claim.fence, '1');
    // A synthetic administrator can bypass domain writes. The worker must still
    // observe the new reference under lock before requesting physical removal.
    const competingFile = randomUUID();
    beforeSettlement = async () => {
      const result =
        await sql`INSERT INTO document_file (id,document_id,object_id,filename,position,page_count,created_at)
        VALUES(${competingFile},${fixture.unrelatedDocument},${objectId},'synthetic.pdf',9,1,UTC_TIMESTAMP(3))`.execute(
          db,
        );
      assert.equal(result.numAffectedRows, 1n);
    };
    assert.equal(await worker(first.attempt, first.claim, signal), 'pending');
    assert.equal(removals, 0);
    const survivingReference =
      await sql`DELETE FROM document_file WHERE id = ${competingFile}`.execute(db);
    assert.equal(survivingReference.numAffectedRows, 1n);
    console.info('BFR02_JOB_LATE_REFERENCE_DENIES_PROVIDER_REMOVAL_PASS');
    assert.equal(await worker(first.attempt, first.claim, signal), 'pending');
    assert.equal(removals, 1);
    await expire(id);
    assert.equal(await worker(first.attempt, first.claim, signal), 'pending');
    assert.equal(removals, 1);
    // Separate row for bounded retry exhaustion, with no provider calls.
    const orphan = newObjectIdentity('ORIGINAL');
    await sql`INSERT INTO storage_object(id,object_key,kind,state,created_at,delete_after)
 VALUES(${orphan.id},${orphan.key},'ORIGINAL','STAGED',UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`.execute(
      db,
    );
    authorized.add(orphan.id);
    const exhausted = await trial.enqueue(intent.intentId, orphan.id);
    for (let i = 1; i <= 3; i++) {
      const next = await trial.claim(intent.intentId, exhausted, 'exhaust');
      assert.equal(next?.claim.fence, String(i));
      await expire(exhausted);
    }
    assert.equal(await trial.claim(intent.intentId, exhausted, 'exhaust'), null);
    await writeFile(
      path + '.job',
      JSON.stringify({ id, objectId, first: first.claim, exhausted, exhaustedObjectId: orphan.id }),
      {
        flag: 'wx',
        mode: 0o600,
        flush: true,
      },
    );
    console.info('BFR02_JOB_ENQUEUE_CLAIM_EXHAUSTION_PASS');
  } else {
    const { id, objectId, first, exhausted, exhaustedObjectId } = JSON.parse(
      await readFile(path + '.job', 'utf8'),
    ) as {
      id: string;
      objectId: string;
      first: SettlementClaim;
      exhausted: string;
      exhaustedObjectId: string;
    };
    authorized.add(objectId);
    authorized.add(exhaustedObjectId);
    const next = await trial.claim(intent.intentId, id, 'restored');
    assert.ok(next);
    assert.equal(next.claim.fence, '2');
    assert.equal(next.attempt.attemptId, id);
    assert.equal(next.attempt.objectId, objectId);
    assert.equal(await worker(next.attempt, first, signal), 'pending');
    assert.equal(removals, 0);
    uncertain = false;
    expireOnVerify = id;
    assert.equal(await worker(next.attempt, next.claim, signal), 'pending');
    assert.equal(removals, 1);
    expireOnVerify = null;
    const selection = { intentId: intent.intentId, jobId: id, owner: 'final' };
    assert.equal(await runJob({ ...selection, intentId: otherIntent.intentId }, signal), 'pending');
    assert.equal(await runJob(selection, AbortSignal.abort()), 'pending');
    assert.equal(await runJob(selection, signal), 'absence-recorded');
    assert.equal(removals, 2);
    assert.equal(await trial.claim(intent.intentId, id, 'duplicate'), null);
    assert.equal(await trial.claim(intent.intentId, exhausted, 'exhaust'), null);
    const rows = await sql<{
      state: string;
      fence: string;
    }>`SELECT state, CAST(fence AS CHAR) AS fence FROM job WHERE id=${id}`.execute(db);
    assert.deepEqual(rows.rows, [{ state: 'SUCCEEDED', fence: '3' }]);
    const storage = await sql<{
      state: string;
    }>`SELECT state FROM storage_object WHERE id=${objectId}`.execute(db);
    assert.equal(storage.rows[0]?.state, 'DELETING');
    console.info('BFR02_JOB_RESTORE_STALE_CLAIM_PASS');
    console.info('BFR02_BOUND_JOB_RUNNER_RESTORE_PASS');
  }
} finally {
  await pool.promise().end();
  await db.destroy();
}
