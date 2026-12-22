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
import { combinedDevelopmentKeys } from '../../src/infrastructure/database/combined-migration-candidate.js';
import { createDatabase, databasePoolOptions } from '../../src/infrastructure/database/database.js';
import { requireDbProp001Trial } from '../../src/infrastructure/database/db-prop-001-migration-candidate.js';
import { withRetryableAccountTransaction } from '../../src/infrastructure/database/transaction-retry.js';
import { accountDeletionIntentSchema } from '../../src/infrastructure/recovery/recovery-ledger.js';
import { createJobTrial } from './cleanup-job-trial.js';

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
  const expected23 = await combinedDevelopmentKeys();
  assert.equal(expected23.length, 23);
  assert.deepEqual(expected23.slice(-3), [
    '0021_custom_theme',
    '0022_theme_preference',
    '0023_background_job',
  ]);

  if (config.DB_NAME === 'mudra_db_prop_001_restore_test') {
    const baseKeys = await sql<{ name: string }>`
      SELECT name FROM kysely_migration ORDER BY name`.execute(db);
    assert.deepEqual(
      baseKeys.rows.map((row) => row.name),
      expected23,
    );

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
    const baseKeys = await sql<{ name: string }>`
      SELECT name FROM kysely_migration ORDER BY name`.execute(db);
    assert.deepEqual(
      baseKeys.rows.map((row) => row.name),
      expected23,
    );

    // Verify job.type is explicitly ascii_bin (case-sensitive).
    const typeCol = (
      await sql<{ charset: string; collation: string }>`
        SELECT CHARACTER_SET_NAME AS charset, COLLATION_NAME AS collation
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'job' AND COLUMN_NAME = 'type'`.execute(db)
    ).rows[0];
    assert.deepEqual(typeCol, { charset: 'ascii', collation: 'ascii_bin' });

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

    // DB-05 (ChatGPT #203 Finding #2): SQL-mode-independent original JSON validation.
    const fenceA = await prepareDeletionFence(pool, userA, async () => true);
    const fenceB = await prepareDeletionFence(pool, userB, async () => true);
    assert.ok(fenceA && fenceB);
    assert.throws(() =>
      accountDeletionIntentSchema.parse({
        ...fenceA,
        intentId: fenceA.intentId.toUpperCase(),
      }),
    );

    const objA = newObjectIdentity('ORIGINAL');
    const objB = newObjectIdentity('ORIGINAL');
    const badPayloads: Array<[string, Record<string, unknown>]> = [
      ['uppercase', { version: 1, intentId: fenceA.intentId.toUpperCase(), objectId: objA.id }],
      [
        'non-v4',
        { version: 1, intentId: '11111111-1111-1111-8111-111111111111', objectId: objA.id },
      ],
      ['missing', { version: 1, objectId: objA.id }],
      ['json-null', { version: 1, intentId: null, objectId: objA.id }],
      ['integer', { version: 1, intentId: 12345, objectId: objA.id }],
      ['boolean', { version: 1, intentId: true, objectId: objA.id }],
      ['array', { version: 1, intentId: [fenceA.intentId], objectId: objA.id }],
      ['object', { version: 1, intentId: { id: fenceA.intentId }, objectId: objA.id }],
      ['oversized-prefix', { version: 1, intentId: `${fenceA.intentId}-extra`, objectId: objA.id }],
      ['trailing-newline', { version: 1, intentId: `${fenceA.intentId}\n`, objectId: objA.id }],
      [
        'non-ascii',
        { version: 1, intentId: `${fenceA.intentId.slice(0, 35)}é`, objectId: objA.id },
      ],
    ];
    const relaxed = await pool.promise().getConnection();
    try {
      // Empty sql_mode proves chk_job_intent_uuid never relies on CHAR(36) truncation errors.
      await relaxed.query("SET SESSION sql_mode = ''");
      for (const [label, payload] of badPayloads) {
        await assert.rejects(
          relaxed.execute(
            `INSERT INTO job
              (id, document_id, type, logical_key, payload, state, run_at, fence, attempt, max_attempts, created_at, updated_at)
             VALUES (?, NULL, 'ORIGINAL_SETTLEMENT', ?, ?, 'PENDING', UTC_TIMESTAMP(3), 0, 0, 3, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`,
            [randomUUID(), `bad-${label}:${randomUUID()}`, JSON.stringify(payload)],
          ),
          (err: unknown) => (err as { errno?: number }).errno === 3819,
          `Expected ERROR 3819 for bad payload case: ${label}`,
        );
      }
      // Lowercase type is distinct under ascii_bin and must not populate intent_id.
      const wrongCaseId = randomUUID();
      await relaxed.execute(
        `INSERT INTO job
          (id, document_id, type, logical_key, payload, state, run_at, fence, attempt, max_attempts, created_at, updated_at)
         VALUES (?, NULL, 'original_settlement', ?, ?, 'PENDING', UTC_TIMESTAMP(3), 0, 0, 3, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`,
        [
          wrongCaseId,
          `wrong-case:${randomUUID()}`,
          JSON.stringify({ version: 1, intentId: fenceA.intentId, objectId: objA.id }),
        ],
      );
      const [wrongCaseRows] = await relaxed.query('SELECT intent_id FROM job WHERE id = ?', [
        wrongCaseId,
      ]);
      assert.equal((wrongCaseRows as Array<{ intent_id: string | null }>)[0]?.intent_id, null);
      await relaxed.execute('DELETE FROM job WHERE id = ?', [wrongCaseId]);
    } finally {
      relaxed.release();
    }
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
          await peer.execute('SELECT id FROM job WHERE id = ? FOR UPDATE NOWAIT', [jobEmail]);
          await peer.execute('SELECT id FROM job WHERE id = ? FOR UPDATE NOWAIT', [jobB]);
          await assert.rejects(
            peer.execute('SELECT id FROM job WHERE id = ? FOR UPDATE NOWAIT', [jobA]),
            (err: unknown) => (err as { errno?: number }).errno === 3572,
          );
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

    // ChatGPT #203 Finding #3 + #204 review:
    // Deterministic barrier tests for BOTH lock-acquisition orders with an independent
    // obligation ledger (proving zero false-ready results while an obligation is outstanding).
    // Note: final account-deletion completion composition remains PR #92 gated.
    const deferred = () => {
      let resolve!: () => void;
      const promise = new Promise<void>((r) => {
        resolve = r;
      });
      return { promise, resolve };
    };
    const makeObligationAuthority = (outstanding: Set<string>) => async () => ({
      kind: 'verified' as const,
      unresolvedObjectIds: [...outstanding].sort(),
      unresolvedJobIds: [] as const,
    });

    // Order A: enqueue acquires account lock FIRST, writes job row + commits;
    // concurrent readiness waits deterministically, then MUST observe the job row.
    const userC = await seedUser(randomUUID());
    const fenceC = await prepareDeletionFence(pool, userC, async () => true);
    assert.ok(fenceC);
    const detachedC = newObjectIdentity('ORIGINAL');
    await sql`INSERT INTO storage_object (id, object_key, kind, state, created_at, delete_after)
      VALUES (${detachedC.id}, ${detachedC.key}, 'ORIGINAL', 'DELETING', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`.execute(
      db,
    );
    const outstandingC = new Set<string>([detachedC.id]);
    const orderAEnqLocked = deferred();
    const orderAAllowCommit = deferred();
    let orderAReadyEntered = false;
    const orderAEnqJobId = randomUUID();
    const orderAEnqueue = withAccountTransaction(
      pool,
      { userId: userC.userId, isolationLevel: 'READ COMMITTED' },
      async (scope) => {
        orderAEnqLocked.resolve();
        await orderAAllowCommit.promise;
        await sql`INSERT INTO job
          (id, document_id, type, logical_key, payload, state, run_at, fence, attempt, max_attempts, created_at, updated_at)
          VALUES (${orderAEnqJobId}, NULL, 'ORIGINAL_SETTLEMENT',
            ${'original-settlement:' + fenceC.intentId + ':' + detachedC.id},
            ${JSON.stringify({ version: 1, intentId: fenceC.intentId, objectId: detachedC.id })},
            'PENDING', UTC_TIMESTAMP(3), 0, 0, 3, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`.execute(
          scope.db,
        );
      },
    );
    await orderAEnqLocked.promise;
    const orderAReadiness = withAccountTransaction(
      pool,
      { userId: userC.userId, isolationLevel: 'READ COMMITTED' },
      async (scope) => {
        orderAReadyEntered = true;
        return inspectAccountUploadCleanupReadiness(scope, fenceC, [fingerprint], {
          coveredExternalTables: ['custom_theme', 'theme_preference'],
          cleanupObligations: makeObligationAuthority(outstandingC),
        });
      },
    );
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(orderAReadyEntered, false, 'Readiness must wait on account lock held by enqueue');
    orderAAllowCommit.resolve();
    const [, orderAResult] = await Promise.all([orderAEnqueue, orderAReadiness]);
    assert.equal(orderAResult.uploadReady, false);
    assert.deepEqual(orderAResult.detachedObligations.unresolvedJobIds, [orderAEnqJobId]);
    assert.deepEqual(orderAResult.detachedObligations.unresolvedObjectIds, [detachedC.id]);
    const enqueuedJobId = orderAEnqJobId;

    // Order B: readiness acquires account lock FIRST while independent obligation is already
    // recorded (before enqueue writes its job row). Must NOT return a false-ready result.
    const userD = await seedUser(randomUUID());
    const fenceD = await prepareDeletionFence(pool, userD, async () => true);
    assert.ok(fenceD);
    const detachedD = newObjectIdentity('ORIGINAL');
    await sql`INSERT INTO storage_object (id, object_key, kind, state, created_at, delete_after)
      VALUES (${detachedD.id}, ${detachedD.key}, 'ORIGINAL', 'DELETING', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`.execute(
      db,
    );
    const outstandingD = new Set<string>([detachedD.id]);
    const trialD = createJobTrial(
      config,
      pool,
      {
        async readDurableAccountIntent(id: string) {
          return id === fenceD.intentId ? fenceD : null;
        },
      },
      (intentId, objId) => intentId === fenceD.intentId && objId === detachedD.id,
    );
    const orderBReadyLocked = deferred();
    const orderBAllowReady = deferred();
    let orderBEnqSettled = false;
    const orderBReadiness = withAccountTransaction(
      pool,
      { userId: userD.userId, isolationLevel: 'READ COMMITTED' },
      async (scope) => {
        orderBReadyLocked.resolve();
        await orderBAllowReady.promise;
        return inspectAccountUploadCleanupReadiness(scope, fenceD, [fingerprint], {
          coveredExternalTables: ['custom_theme', 'theme_preference'],
          cleanupObligations: makeObligationAuthority(outstandingD),
        });
      },
    );
    await orderBReadyLocked.promise;
    const orderBEnqueue = trialD.enqueue(fenceD.intentId, detachedD.id).finally(() => {
      orderBEnqSettled = true;
    });
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(orderBEnqSettled, false, 'Enqueue must wait on account lock held by readiness');
    orderBAllowReady.resolve();
    const [orderBResult, orderBJobId] = await Promise.all([orderBReadiness, orderBEnqueue]);
    assert.equal(orderBResult.uploadReady, false);
    assert.deepEqual(orderBResult.detachedObligations.unresolvedObjectIds, [detachedD.id]);
    assert.deepEqual(orderBResult.detachedObligations.unresolvedJobIds, []);
    await withAccountTransaction(
      pool,
      { userId: userD.userId, isolationLevel: 'READ COMMITTED' },
      async (scope) => {
        const afterOrderB = await inspectAccountUploadCleanupReadiness(
          scope,
          fenceD,
          [fingerprint],
          {
            coveredExternalTables: ['custom_theme', 'theme_preference'],
            cleanupObligations: makeObligationAuthority(outstandingD),
          },
        );
        assert.equal(afterOrderB.uploadReady, false);
        assert.deepEqual(afterOrderB.detachedObligations.unresolvedJobIds, [orderBJobId]);
      },
    );

    const okObligations = makeObligationAuthority(new Set());

    // (b) Malformed SUCCEEDED job payload (invalid, uppercase, non-string objectId) must fail closed.
    for (const badObjectId of ['NOT-A-UUID', randomUUID().toUpperCase(), 12345] as const) {
      await sql`UPDATE job SET state = 'SUCCEEDED', payload = ${JSON.stringify({
        version: 1,
        intentId: fenceC.intentId,
        objectId: badObjectId,
      })}, updated_at = UTC_TIMESTAMP(3) WHERE id = ${enqueuedJobId}`.execute(db);
      await withAccountTransaction(
        pool,
        { userId: userC.userId, isolationLevel: 'READ COMMITTED' },
        async (scope) => {
          const blocked = await inspectAccountUploadCleanupReadiness(scope, fenceC, [fingerprint], {
            coveredExternalTables: ['custom_theme', 'theme_preference'],
            cleanupObligations: okObligations,
          });
          assert.equal(blocked.detachedObligations.status, 'unavailable');
          assert.equal(blocked.inventoryComplete, false);
          assert.equal(blocked.uploadReady, false);
          assert.deepEqual(blocked.detachedObligations.unresolvedJobIds, [enqueuedJobId]);
        },
      );
    }
    console.info('DB_PROP_001_CONCURRENT_ENQUEUE_AND_MALFORMED_SUCCEEDED_PASS');
  }
} finally {
  await pool.promise().end();
  await db.destroy();
}
