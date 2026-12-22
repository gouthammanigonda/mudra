import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { createPool } from 'mysql2';
import { loadConfig } from '../../src/app/config.js';
import { newObjectIdentity } from '../../src/domains/documents/private-object.js';
import { createUploadFingerprinter } from '../../src/domains/documents/upload-idempotency.js';
import { withAccountTransaction } from '../../src/domains/identity/account-authority.js';
import { prepareDeletionFence } from '../../src/domains/identity/deletion-fence.js';
import {
  detectUnmountedReferenceTables,
  inspectAccountUploadCleanupReadiness,
} from '../../src/infrastructure/database/account-cleanup-readiness.js';
import { createDatabase, databasePoolOptions } from '../../src/infrastructure/database/database.js';
import {
  dbProp001LedgerName,
  proposedDbProp001Keys,
  rehearseDbProp001Migrations,
  requireDbProp001Trial,
} from '../../src/infrastructure/database/db-prop-001-migration-candidate.js';
import { withRetryableAccountTransaction } from '../../src/infrastructure/database/transaction-retry.js';
import { accountDeletionIntentSchema } from '../../src/infrastructure/recovery/recovery-ledger.js';

const config = loadConfig();
requireDbProp001Trial(config);
const db = createDatabase(config);
const pool = createPool(databasePoolOptions(config));
const fingerprint = createUploadFingerprinter(Buffer.alloc(32, 0x51));

async function seedUser(userId: string) {
  const sessionId = randomUUID();
  await sql`INSERT INTO \`user\` (id, name, email, emailVerified)
    VALUES (${userId}, 'DB Prop Fixture', ${userId + '@example.invalid'}, 1)`.execute(db);
  await sql`INSERT INTO session (id, userId, expiresAt, createdAt, updatedAt, token)
    VALUES (${sessionId}, ${userId}, UTC_TIMESTAMP(3) + INTERVAL 1 DAY,
      UTC_TIMESTAMP(3), UTC_TIMESTAMP(3), ${randomUUID()})`.execute(db);
  return { userId, sessionId };
}

try {
  await assert.rejects(
    rehearseDbProp001Migrations({ ...config, DB_NAME: 'mudra_test' }),
    /disposable CI/,
  );

  if (config.DB_NAME === 'mudra_db_prop_001_partial_test') {
    // Model interrupted DDL: table exists without a candidate ledger entry.
    await sql`CREATE TABLE custom_theme (id CHAR(36) PRIMARY KEY)`.execute(db);
    await assert.rejects(rehearseDbProp001Migrations(config), /Unreconciled/);
    console.info('DB_PROP_001_UNRECORDED_DDL_DENIAL_PASS');
  } else if (config.DB_NAME === 'mudra_db_prop_001_fresh_test') {
    // Direct 20 -> 23 upgrade + repeat zero-op.
    assert.equal(await rehearseDbProp001Migrations(config), 3);
    assert.equal(await rehearseDbProp001Migrations(config), 0);
    console.info('DB_PROP_001_DIRECT_20_TO_23_PASS');
  } else if (config.DB_NAME === 'mudra_db_prop_001_restore_test') {
    // Restored dump must preserve all 20 base keys, 3 candidate keys, and generated intent_id.
    const baseKeys = await sql<{ name: string }>`
      SELECT name FROM kysely_migration ORDER BY name`.execute(db);
    assert.equal(baseKeys.rows.length, 20);
    assert.equal(baseKeys.rows.at(-1)?.name, '0020_upload_idempotency_record');

    const candidateKeys = await sql<{ name: string }>`
      SELECT name FROM ${sql.table(dbProp001LedgerName)} ORDER BY name`.execute(db);
    assert.deepEqual(
      candidateKeys.rows.map((row) => row.name),
      [...proposedDbProp001Keys],
    );
    assert.equal(await rehearseDbProp001Migrations(config), 0);

    const restoredJobs = await sql<{ type: string; intent_id: string | null }>`
      SELECT type, intent_id FROM job ORDER BY id`.execute(db);
    assert.ok(restoredJobs.rows.length >= 3);
    const emailRow = restoredJobs.rows.find((row) => row.type === 'EMAIL_SEND');
    assert.ok(emailRow && emailRow.intent_id === null);
    const settlementRows = restoredJobs.rows.filter((row) => row.type === 'ORIGINAL_SETTLEMENT');
    assert.ok(settlementRows.length >= 2);
    assert.ok(settlementRows.every((row) => typeof row.intent_id === 'string'));

    const restoredThemes = await sql<{ c: string }>`
      SELECT CAST(COUNT(*) AS CHAR) AS c FROM custom_theme`.execute(db);
    const restoredPrefs = await sql<{ c: string }>`
      SELECT CAST(COUNT(*) AS CHAR) AS c FROM theme_preference`.execute(db);
    assert.ok(Number(restoredThemes.rows[0]?.c) >= 1);
    assert.ok(Number(restoredPrefs.rows[0]?.c) >= 1);
    console.info('DB_PROP_001_RESTORED_STATE_PASS');
  } else {
    // Step-wise 20 -> 22 -> 23 upgrade + repeat zero-op.
    assert.equal(
      await rehearseDbProp001Migrations(config, { stopAfter: '0022_theme_preference' }),
      2,
    );
    assert.equal(
      await rehearseDbProp001Migrations(config, { stopAfter: '0022_theme_preference' }),
      0,
    );
    assert.equal(await rehearseDbProp001Migrations(config), 1);
    assert.equal(await rehearseDbProp001Migrations(config), 0);
    console.info('DB_PROP_001_STEPWISE_20_TO_22_TO_23_PASS');

    // DB-01 / DB-02 constraints: composite FK, mode exclusivity, ON DELETE RESTRICT.
    const userA = await seedUser(randomUUID());
    const userB = await seedUser(randomUUID());
    const themeA = randomUUID();
    await sql`INSERT INTO custom_theme
      (id, user_id, name, name_normalized, base_preset, schema_version, revision, tokens, created_at, updated_at)
      VALUES (${themeA}, ${userA.userId}, 'Studio', 'studio', 'Dark', 1, 1,
        '{"accent":"#ffaa00"}', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`.execute(db);
    await sql`INSERT INTO theme_preference
      (user_id, mode, preset_id, custom_theme_id, revision, updated_at)
      VALUES (${userA.userId}, 'CUSTOM', NULL, ${themeA}, 1, UTC_TIMESTAMP(3))`.execute(db);

    await assert.rejects(
      sql`INSERT INTO theme_preference
        (user_id, mode, preset_id, custom_theme_id, revision, updated_at)
        VALUES (${userB.userId}, 'CUSTOM', NULL, ${themeA}, 1, UTC_TIMESTAMP(3))`.execute(db),
      (err: unknown) => (err as { errno?: number }).errno === 1452,
    );
    await assert.rejects(
      sql`INSERT INTO theme_preference
        (user_id, mode, preset_id, custom_theme_id, revision, updated_at)
        VALUES (${userB.userId}, 'SYSTEM', 'Light', NULL, 1, UTC_TIMESTAMP(3))`.execute(db),
      (err: unknown) => (err as { errno?: number }).errno === 3819,
    );
    await assert.rejects(
      sql`DELETE FROM custom_theme WHERE id = ${themeA}`.execute(db),
      (err: unknown) => (err as { errno?: number }).errno === 1451,
    );
    assert.deepEqual(detectUnmountedReferenceTables(['custom_theme', 'theme_preference']), [
      'custom_theme',
      'theme_preference',
    ]);
    console.info('DB_PROP_001_THEME_CONSTRAINTS_PASS');

    // DB-05: canonical lowercase UUIDv4 check on DB constraint and application schema.
    const fenceA = await prepareDeletionFence(pool, userA, async () => true);
    const fenceB = await prepareDeletionFence(pool, userB, async () => true);
    assert.ok(fenceA && fenceB);
    assert.throws(() =>
      accountDeletionIntentSchema.parse({
        ...fenceA,
        intentId: fenceA.intentId.toUpperCase(),
      }),
    );

    const upperIntent = fenceA.intentId.toUpperCase();
    const objA = newObjectIdentity('ORIGINAL');
    const objB = newObjectIdentity('ORIGINAL');
    await assert.rejects(
      sql`INSERT INTO job
        (id, document_id, type, logical_key, payload, state, run_at, fence, attempt, max_attempts, created_at, updated_at)
        VALUES (${randomUUID()}, NULL, 'ORIGINAL_SETTLEMENT', ${'bad-upper:' + randomUUID()},
          ${JSON.stringify({ version: 1, intentId: upperIntent, objectId: objA.id })},
          'PENDING', UTC_TIMESTAMP(3), 0, 0, 3, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`.execute(db),
      (err: unknown) => (err as { errno?: number }).errno === 3819,
    );
    await assert.rejects(
      sql`INSERT INTO job
        (id, document_id, type, logical_key, payload, state, run_at, fence, attempt, max_attempts, created_at, updated_at)
        VALUES (${randomUUID()}, NULL, 'ORIGINAL_SETTLEMENT', ${'bad-v1:' + randomUUID()},
          ${JSON.stringify({ version: 1, intentId: '11111111-1111-1111-8111-111111111111', objectId: objA.id })},
          'PENDING', UTC_TIMESTAMP(3), 0, 0, 3, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`.execute(db),
      (err: unknown) => (err as { errno?: number }).errno === 3819,
    );
    await assert.rejects(
      sql`INSERT INTO job
        (id, document_id, type, logical_key, payload, state, run_at, fence, attempt, max_attempts, created_at, updated_at)
        VALUES (${randomUUID()}, NULL, 'ORIGINAL_SETTLEMENT', ${'missing-intent:' + randomUUID()},
          ${JSON.stringify({ version: 1, objectId: objA.id })},
          'PENDING', UTC_TIMESTAMP(3), 0, 0, 3, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`.execute(db),
      (err: unknown) => (err as { errno?: number }).errno === 3819,
    );
    console.info('DB_PROP_001_CANONICAL_UUID_CONSTRAINT_PASS');

    // DB-04 + DB-06: indexed covering lookup, zero unrelated/gap locks under READ COMMITTED,
    // and preserved REPEATABLE-READ global pool default.
    const jobA = '00000000-0000-4000-8000-000000000001';
    const jobEmail = '00000000-0000-4000-8000-000000000002';
    const jobB = '00000000-0000-4000-8000-000000000003';
    await sql`INSERT INTO job
      (id, document_id, type, logical_key, payload, state, run_at, fence, attempt, max_attempts, created_at, updated_at)
      VALUES
        (${jobA}, NULL, 'ORIGINAL_SETTLEMENT', ${'original-settlement:' + fenceA.intentId + ':' + objA.id},
          ${JSON.stringify({ version: 1, intentId: fenceA.intentId, objectId: objA.id })},
          'PENDING', UTC_TIMESTAMP(3), 0, 0, 3, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
        (${jobEmail}, NULL, 'EMAIL_SEND', 'email:unrelated-1',
          '{"version":1}', 'PENDING', UTC_TIMESTAMP(3), 0, 0, 3, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
        (${jobB}, NULL, 'ORIGINAL_SETTLEMENT', ${'original-settlement:' + fenceB.intentId + ':' + objB.id},
          ${JSON.stringify({ version: 1, intentId: fenceB.intentId, objectId: objB.id })},
          'PENDING', UTC_TIMESTAMP(3), 0, 0, 3, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`.execute(db);

    const defaultIso = (
      await sql<{ iso: string }>`SELECT @@transaction_isolation AS iso`.execute(db)
    ).rows[0]?.iso;
    assert.equal(defaultIso, 'REPEATABLE-READ');

    await withAccountTransaction(
      pool,
      { userId: userA.userId, isolationLevel: 'READ COMMITTED' },
      async (scope) => {
        // MySQL's session @@transaction_isolation stays unchanged by next-transaction SET TRANSACTION.
        const sessionIso = (
          await sql<{ iso: string }>`SELECT @@transaction_isolation AS iso`.execute(scope.db)
        ).rows[0]?.iso;
        assert.equal(sessionIso, 'REPEATABLE-READ');

        const plan = (
          await sql<{ EXPLAIN: string }>`
            EXPLAIN FORMAT=TREE
            SELECT id, state, JSON_UNQUOTE(JSON_EXTRACT(payload, '$.objectId')) AS object_id
            FROM job
            WHERE type = 'ORIGINAL_SETTLEMENT'
              AND intent_id = ${fenceA.intentId}
            ORDER BY id FOR UPDATE`.execute(scope.db)
        ).rows
          .map((row) => row.EXPLAIN)
          .join('\n');
        assert.match(plan, /job_type_intent_idx/);
        assert.doesNotMatch(plan, /using PRIMARY/);

        // Run real readiness check (acquires FOR UPDATE on jobA only) and verify Account B's
        // unrelated job row remains completely unlocked and updatable in a concurrent transaction.
        const readiness = await inspectAccountUploadCleanupReadiness(scope, fenceA, [fingerprint], {
          async cleanupObligations() {
            return { kind: 'verified', unresolvedObjectIds: [], unresolvedJobIds: [] };
          },
        });
        assert.equal(readiness.uploadReady, false);
        assert.deepEqual(readiness.detachedObligations.unresolvedJobIds, [jobA]);
        assert.deepEqual(readiness.unmountedReferenceTables, ['custom_theme', 'theme_preference']);

        const peer = await pool.promise().getConnection();
        try {
          await peer.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
          await peer.beginTransaction();
          await peer.execute('SET innodb_lock_wait_timeout = 2');
          // Must succeed immediately without waiting on Account A's readiness lock.
          await peer.execute('SELECT id FROM job WHERE id = ? FOR UPDATE NOWAIT', [jobEmail]);
          await peer.execute('SELECT id FROM job WHERE id = ? FOR UPDATE NOWAIT', [jobB]);
          // Confirm Account A truly holds a row lock on jobA.
          await assert.rejects(
            peer.execute('SELECT id FROM job WHERE id = ? FOR UPDATE NOWAIT', [jobA]),
            (err: unknown) => (err as { errno?: number }).errno === 3572,
          );
          // Zero gap lock proof (works with scoped grants): inserting immediately after jobA
          // in job_type_intent_idx blocks under REPEATABLE-READ but succeeds under READ-COMMITTED.
          await peer.execute('SET innodb_lock_wait_timeout = 1');
          await peer.execute(
            `INSERT INTO job
              (id, document_id, type, logical_key, payload, state, run_at, fence, attempt, max_attempts, created_at, updated_at)
             VALUES (?, NULL, 'ORIGINAL_SETTLEMENT', ?, ?, 'PENDING', UTC_TIMESTAMP(3), 0, 0, 3, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`,
            [
              '00000000-0000-4000-8000-000000000009',
              'original-settlement:' + fenceA.intentId + ':' + randomUUID(),
              JSON.stringify({ version: 1, intentId: fenceA.intentId, objectId: randomUUID() }),
            ],
          );
          await peer.rollback();
        } finally {
          peer.release();
        }
      },
    );

    // Confirm retryable helper also honors per-transaction READ COMMITTED (no gap lock)
    // without leaking the session default.
    await withRetryableAccountTransaction(
      pool,
      { userId: userB.userId, isolationLevel: 'READ COMMITTED' },
      async (scope) => {
        await sql`SELECT id FROM job
          WHERE type = 'ORIGINAL_SETTLEMENT' AND intent_id = ${fenceB.intentId}
          ORDER BY id FOR UPDATE`.execute(scope.db);
        const peer = await pool.promise().getConnection();
        try {
          await peer.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
          await peer.beginTransaction();
          await peer.execute('SET innodb_lock_wait_timeout = 1');
          await peer.execute(
            `INSERT INTO job
              (id, document_id, type, logical_key, payload, state, run_at, fence, attempt, max_attempts, created_at, updated_at)
             VALUES (?, NULL, 'ORIGINAL_SETTLEMENT', ?, ?, 'PENDING', UTC_TIMESTAMP(3), 0, 0, 3, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`,
            [
              '00000000-0000-4000-8000-000000000010',
              'original-settlement:' + fenceB.intentId + ':' + randomUUID(),
              JSON.stringify({ version: 1, intentId: fenceB.intentId, objectId: randomUUID() }),
            ],
          );
          await peer.rollback();
        } finally {
          peer.release();
        }
      },
    );
    const afterIso = (await sql<{ iso: string }>`SELECT @@transaction_isolation AS iso`.execute(db))
      .rows[0]?.iso;
    assert.equal(afterIso, 'REPEATABLE-READ');

    console.info('DB_PROP_001_INDEXED_LOCK_AND_ISOLATION_PASS');
  }
} finally {
  await pool.promise().end();
  await db.destroy();
}
