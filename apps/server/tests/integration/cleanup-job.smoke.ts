import assert from 'node:assert/strict';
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
import { createJobTrial, requireJobTrial } from './cleanup-job-trial.js';

const config = loadConfig();
requireJobTrial(config);
const path = process.env.BFR_UPLOAD_RESTORE_FIXTURE;
assert.ok(path);
const fixture = JSON.parse(await readFile(path, 'utf8'));
const intent = accountDeletionIntentSchema.parse(fixture.fenced);
const pool = createPool(databasePoolOptions(config));
const db = createDatabase(config);
const ledger = {
  async readDurableAccountIntent(id: string) {
    assert.equal(id, intent.intentId);
    return intent;
  },
};
const trial = createJobTrial(config, pool, ledger);
let removals = 0;
let uncertain = true;
let expireOnVerify: string | null = null;
const worker = createSettlementWorker(ledger, trial.store, {
  async writes() {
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
const signal = new AbortController().signal;
const expire = async (id: string) =>
  sql`UPDATE job SET lease_until=UTC_TIMESTAMP(3)-INTERVAL 1 SECOND WHERE id=${id}`.execute(db);
try {
  if (config.DB_NAME === 'mudra_combined_fresh_test') {
    // Explicit trial, after the normal 20-entry baseline and recovery checks.
    await sql`CREATE TABLE job (
 id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 document_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
 type VARCHAR(32) NOT NULL, logical_key VARCHAR(191) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
 payload JSON NOT NULL, state VARCHAR(24) NOT NULL, run_at DATETIME(3) NOT NULL,
 lease_until DATETIME(3) NULL, lease_owner VARCHAR(80) NULL,
 fence BIGINT UNSIGNED NOT NULL, attempt INT UNSIGNED NOT NULL, max_attempts INT UNSIGNED NOT NULL,
 error_code VARCHAR(80) NULL, created_at DATETIME(3) NOT NULL, updated_at DATETIME(3) NOT NULL,
 INDEX job_due_idx (state,run_at,id), INDEX job_lease_idx (state,lease_until,id), INDEX job_document_idx (document_id,state),
 FOREIGN KEY (document_id) REFERENCES document(id)
 ) ENGINE=InnoDB`.execute(db);
    const original = newObjectIdentity('ORIGINAL');
    const objectId = original.id;
    await sql`INSERT INTO storage_object(id,object_key,kind,state,created_at,delete_after)
 VALUES(${objectId},${original.key},'ORIGINAL','STAGED',UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`.execute(
      db,
    );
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
    try {
      await assert.rejects(
        trial.enqueue(intent.intentId, fixture.sharedObject),
        /References remain/,
      );
    } finally {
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
    const exhausted = await trial.enqueue(intent.intentId, orphan.id);
    for (let i = 1; i <= 3; i++) {
      const next = await trial.claim(intent.intentId, exhausted, 'exhaust');
      assert.equal(next?.claim.fence, String(i));
      await expire(exhausted);
    }
    assert.equal(await trial.claim(intent.intentId, exhausted, 'exhaust'), null);
    await writeFile(
      path + '.job',
      JSON.stringify({ id, objectId, first: first.claim, exhausted }),
      {
        flag: 'wx',
        mode: 0o600,
        flush: true,
      },
    );
    console.info('BFR02_JOB_ENQUEUE_CLAIM_EXHAUSTION_PASS');
  } else {
    const { id, objectId, first, exhausted } = JSON.parse(
      await readFile(path + '.job', 'utf8'),
    ) as {
      id: string;
      objectId: string;
      first: SettlementClaim;
      exhausted: string;
    };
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
    const last = await trial.claim(intent.intentId, id, 'final');
    assert.ok(last);
    assert.equal(last.claim.fence, '3');
    assert.equal(await worker(last.attempt, last.claim, signal), 'absence-recorded');
    assert.equal(removals, 2);
    assert.equal(await trial.claim(intent.intentId, id, 'duplicate'), null);
    assert.equal(await trial.claim(intent.intentId, exhausted, 'exhaust'), null);
    const rows = await sql<{ state: string }>`SELECT state FROM job WHERE id=${id}`.execute(db);
    assert.equal(rows.rows[0]?.state, 'SUCCEEDED');
    const storage = await sql<{
      state: string;
    }>`SELECT state FROM storage_object WHERE id=${objectId}`.execute(db);
    assert.equal(storage.rows[0]?.state, 'DELETING');
    console.info('BFR02_JOB_RESTORE_STALE_CLAIM_PASS');
  }
} finally {
  await pool.promise().end();
  await db.destroy();
}
