import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { sql } from 'kysely';
import { createPool } from 'mysql2';
import { loadConfig } from '../../src/app/config.js';
import { prepareDeletionFence } from '../../src/domains/identity/deletion-fence.js';
import { createDatabase, databasePoolOptions } from '../../src/infrastructure/database/database.js';
import {
  withDeadlockRetry,
  withRetryableAccountAuthority,
} from '../../src/infrastructure/database/transaction-retry.js';
import {
  expireRejectedUpload,
  recordUploadReceipt,
  reserveUpload,
} from '../../src/infrastructure/database/upload-reservation-service.js';
import { createExpensiveOperationAdmission } from '../../src/infrastructure/resources/expensive-operation-admission.js';

assert.equal(process.env.CI, 'true');
const config = loadConfig();
assert.equal(config.DB_HOST, '127.0.0.1');
assert.equal(config.DB_NAME, 'mudra_combined_fresh_test');
assert.equal(config.DB_USER, 'mudra_test');
assert.equal(config.DB_PASSWORD, 'synthetic-test-only');

const db = createDatabase(config);
const pool = createPool(databasePoolOptions(config));

async function seedVerifiedUser() {
  const userId = randomUUID();
  const sessionId = randomUUID();
  await sql`INSERT INTO \`user\` (id, name, email, emailVerified)
    VALUES (${userId}, 'Synthetic BFR03', ${userId + '@bfr03.example.invalid'}, 1)`.execute(db);
  await sql`INSERT INTO session (id, userId, expiresAt, createdAt, updatedAt, token)
    VALUES (${sessionId}, ${userId}, UTC_TIMESTAMP(3) + INTERVAL 1 DAY,
      UTC_TIMESTAMP(3), UTC_TIMESTAMP(3), ${randomUUID()})`.execute(db);
  return { userId, sessionId };
}

try {
  // 1. Real MySQL ER_LOCK_DEADLOCK (1213) recovered by withDeadlockRetry without duplicate writes.
  const owner = await seedVerifiedUser();
  const docA = randomUUID();
  const docB = randomUUID();
  for (const id of [docA, docB]) {
    await sql`INSERT INTO document
      (id, owner_id, status, revision, resume_step, purge_generation, finalization_generation,
       last_meaningful_at, created_at, updated_at, purge_at, retention_config_revision, retention_days)
      VALUES (${id}, ${owner.userId}, 'DRAFT', 0, 1, 0, 0, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3),
        UTC_TIMESTAMP(3), UTC_TIMESTAMP(3) + INTERVAL 30 DAY, 1, 30)`.execute(db);
  }
  const barrierA = Promise.withResolvers<void>();
  const barrierB = Promise.withResolvers<void>();
  let deadlockObserved = false;
  let attemptsA = 0;
  let attemptsB = 0;

  const runDeadlockTx = (
    firstDoc: string,
    secondDoc: string,
    signalMine: PromiseWithResolvers<void>,
    waitOther: PromiseWithResolvers<void>,
    bump: () => number,
  ) =>
    withDeadlockRetry(
      async ({ attempt, markCommitPhase, markRollbackConfirmed }) => {
        bump();
        const conn = await pool.promise().getConnection();
        try {
          await conn.beginTransaction();
          await conn.execute('SELECT id FROM document WHERE id = ? FOR UPDATE', [firstDoc]);
          if (attempt === 0) {
            signalMine.resolve();
            await waitOther.promise;
          }
          await conn.execute('SELECT id FROM document WHERE id = ? FOR UPDATE', [secondDoc]);
          await conn.execute('UPDATE document SET revision = revision + 1 WHERE id = ?', [
            firstDoc,
          ]);
          markCommitPhase();
          await conn.commit();
        } catch (error) {
          await conn.rollback();
          markRollbackConfirmed();
          if ((error as { errno?: number }).errno === 1213) deadlockObserved = true;
          throw error;
        } finally {
          conn.release();
        }
      },
      { maxRetries: 2, baseDelayMs: 5, maxDelayMs: 20 },
    );

  await Promise.all([
    runDeadlockTx(docA, docB, barrierA, barrierB, () => ++attemptsA),
    runDeadlockTx(docB, docA, barrierB, barrierA, () => ++attemptsB),
  ]);
  assert.equal(deadlockObserved, true);
  assert.ok(attemptsA + attemptsB >= 3);
  const revs = await sql<{ id: string; revision: string }>`
    SELECT id, CAST(revision AS CHAR) AS revision FROM document
    WHERE id IN (${docA}, ${docB}) ORDER BY id`.execute(db);
  assert.deepEqual(
    revs.rows.map((r) => r.revision),
    ['1', '1'],
  );
  console.info('BFR03_DEADLOCK_RETRY_RECOVERY_PASS');

  // 2. Real MySQL ER_LOCK_WAIT_TIMEOUT (1205) stops after 1 + 2 retries and rolls back cleanly.
  const holder = await pool.promise().getConnection();
  let timeoutAttempts = 0;
  try {
    await holder.beginTransaction();
    await holder.execute('SELECT id FROM document WHERE id = ? FOR UPDATE', [docA]);
    await assert.rejects(
      withDeadlockRetry(
        async ({ markRollbackConfirmed }) => {
          timeoutAttempts += 1;
          const waiter = await pool.promise().getConnection();
          try {
            await waiter.query('SET SESSION innodb_lock_wait_timeout = 1');
            await waiter.beginTransaction();
            await waiter.execute('SELECT id FROM document WHERE id = ? FOR UPDATE', [docA]);
            await waiter.execute('UPDATE document SET revision = revision + 100 WHERE id = ?', [
              docA,
            ]);
            await waiter.commit();
          } catch (error) {
            await waiter.rollback();
            markRollbackConfirmed();
            throw error;
          } finally {
            waiter.release();
          }
        },
        { maxRetries: 2, baseDelayMs: 0, maxDelayMs: 0 },
      ),
      (error: unknown) => (error as { errno?: number }).errno === 1205,
    );
    await holder.commit();
  } finally {
    await holder.rollback();
    holder.release();
  }
  assert.equal(timeoutAttempts, 3);
  const unchangedRev = (
    await sql<{ revision: string }>`SELECT CAST(revision AS CHAR) AS revision
      FROM document WHERE id = ${docA}`.execute(db)
  ).rows[0]?.revision;
  assert.equal(unchangedRev, '1');
  console.info('BFR03_LOCK_WAIT_TIMEOUT_BOUNDED_PASS');

  // 2b. Verify withRetryableAccountAuthority recovers a real 1213 deadlock cleanly on a fresh pinned connection.
  const retryOwner = await seedVerifiedUser();
  const retryDocA = randomUUID();
  const retryDocB = randomUUID();
  for (const id of [retryDocA, retryDocB]) {
    await sql`INSERT INTO document
      (id, owner_id, status, revision, resume_step, purge_generation, finalization_generation,
       last_meaningful_at, created_at, updated_at, purge_at, retention_config_revision, retention_days)
      VALUES (${id}, ${retryOwner.userId}, 'DRAFT', 0, 1, 0, 0, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3),
        UTC_TIMESTAMP(3), UTC_TIMESTAMP(3) + INTERVAL 30 DAY, 1, 30)`.execute(db);
  }
  const peerConn = await pool.promise().getConnection();
  const authEntered = Promise.withResolvers<void>();
  const peerReady = Promise.withResolvers<void>();
  let authCalls = 0;
  let authDeadlocked = false;
  try {
    await peerConn.beginTransaction();
    await peerConn.execute('SELECT id FROM document WHERE id = ? FOR UPDATE', [retryDocB]);
    const authOp = withRetryableAccountAuthority(
      pool,
      { userId: retryOwner.userId, session: retryOwner },
      async ({ db: txDb }) => {
        authCalls += 1;
        await sql`SELECT id FROM document WHERE id = ${retryDocA} FOR UPDATE`.execute(txDb);
        if (authCalls === 1) {
          authEntered.resolve();
          await peerReady.promise;
        }
        try {
          await sql`SELECT id FROM document WHERE id = ${retryDocB} FOR UPDATE`.execute(txDb);
        } catch (error) {
          if ((error as { errno?: number }).errno === 1213) authDeadlocked = true;
          throw error;
        }
        await sql`UPDATE document SET revision = revision + 1 WHERE id = ${retryDocA}`.execute(
          txDb,
        );
        return 'ok';
      },
      { maxRetries: 2, baseDelayMs: 5, maxDelayMs: 20 },
    );
    await authEntered.promise;
    const peerOp = peerConn
      .execute('SELECT id FROM document WHERE id = ? FOR UPDATE', [retryDocA])
      .then(() => peerConn.commit())
      .catch(async (error) => {
        await peerConn.rollback();
        if ((error as { errno?: number }).errno === 1213) authDeadlocked = true;
      });
    peerReady.resolve();
    const [authOutcome] = await Promise.all([authOp, peerOp]);
    assert.deepEqual(authOutcome, { kind: 'authorized', value: 'ok' });
    assert.equal(authDeadlocked, true);
    const retryRev = (
      await sql<{ revision: string }>`SELECT CAST(revision AS CHAR) AS revision
        FROM document WHERE id = ${retryDocA}`.execute(db)
    ).rows[0]?.revision;
    assert.equal(retryRev, '1');
  } finally {
    await peerConn.rollback();
    peerConn.release();
  }
  console.info('BFR03_RETRYABLE_ACCOUNT_AUTHORITY_PASS');

  // 3. Pre-PUT quota release preserves durable reservation + object rows and frees active quota.
  const releaseSession = await seedVerifiedUser();
  const firstRes = await reserveUpload(pool, releaseSession, { kind: 'first' }, 1024, 60_000);
  assert.equal(firstRes.kind, 'reserved');
  assert.equal(await expireRejectedUpload(pool, releaseSession, { kind: 'first' }, firstRes), true);
  const expiredRow = (
    await sql<{ expired: number; state: string }>`
      SELECT r.expires_at <= UTC_TIMESTAMP(3) AS expired, o.state
      FROM upload_reservation r JOIN storage_object o ON o.id = r.object_id
      WHERE r.id = ${firstRes.reservationId}`.execute(db)
  ).rows[0];
  assert.deepEqual(expiredRow, { expired: 1, state: 'STAGED' });
  console.info('BFR03_UPLOAD_PRE_PUT_QUOTA_RELEASE_PASS');

  // 4. Post-lock session expiry on reserveUpload and concurrent deletion fence on recordUploadReceipt.
  const expiringSession = await seedVerifiedUser();
  await sql`UPDATE session SET expiresAt = UTC_TIMESTAMP(3) + INTERVAL 1 SECOND
    WHERE id = ${expiringSession.sessionId}`.execute(db);
  const userLock = await pool.promise().getConnection();
  let reserveWait: Promise<unknown> | undefined;
  try {
    await userLock.beginTransaction();
    await userLock.execute('SELECT id FROM `user` WHERE id = ? FOR UPDATE', [
      expiringSession.userId,
    ]);
    reserveWait = reserveUpload(pool, expiringSession, { kind: 'first' }, 64, 60_000);
    await delay(1400);
    await userLock.commit();
  } finally {
    await userLock.rollback();
    userLock.release();
  }
  assert.deepEqual(await reserveWait, { kind: 'denied' });
  const leaked =
    await sql`SELECT id FROM upload_reservation WHERE owner_id = ${expiringSession.userId}`.execute(
      db,
    );
  assert.equal(leaked.rows.length, 0);

  const fencedSession = await seedVerifiedUser();
  const staged = await reserveUpload(pool, fencedSession, { kind: 'first' }, 64, 60_000);
  assert.equal(staged.kind, 'reserved');
  const fence = await prepareDeletionFence(pool, fencedSession, async () => true);
  assert.ok(fence);
  await assert.rejects(
    recordUploadReceipt(
      pool,
      fencedSession,
      { kind: 'first' },
      staged,
      { byteLength: 64, sha256: 'd'.repeat(64) },
      new AbortController().signal,
    ),
    /Upload receipt unavailable/,
  );
  const untouchedObj = (
    await sql<{ byte_size: string | null; sha256: Buffer | null }>`
      SELECT byte_size, sha256 FROM storage_object WHERE id = ${staged.identity.id}`.execute(db)
  ).rows[0];
  assert.deepEqual(untouchedObj, { byte_size: null, sha256: null });
  console.info('BFR03_UPLOAD_POST_LOCK_FENCE_AND_EXPIRY_PASS');

  // 5. Independent child process resource admission contention & safe release.
  const scratch = await mkdtemp(join(tmpdir(), 'mudra-bfr03-adm-'));
  try {
    const parentAcquire = await createExpensiveOperationAdmission(scratch);
    const childResult = await promisify(execFile)(process.execPath, [
      '--input-type=module',
      '-e',
      `import { createExpensiveOperationAdmission } from ${JSON.stringify(new URL('../../src/infrastructure/resources/expensive-operation-admission.ts', import.meta.url).href)};
       const acquire = await createExpensiveOperationAdmission(process.argv[1]);
       const lease = await acquire(new AbortController().signal);
       console.log(lease ? 'held' : 'busy');`,
      scratch,
    ]);
    assert.equal(childResult.stdout.trim(), 'held');
    assert.equal(await parentAcquire(new AbortController().signal), null);
    // Simulate verified operator recovery after child exited without releasing.
    await rm(join(scratch, '.expensive-operation-held'), { recursive: true });
    const controller = new AbortController();
    const reacquired = await parentAcquire(controller.signal);
    assert.ok(reacquired);
    controller.abort();
    assert.equal(await parentAcquire(new AbortController().signal), null);
    assert.equal(reacquired(), true);
    assert.deepEqual(await readdir(scratch), []);
    console.info('BFR03_MULTIPROCESS_ADMISSION_CONTENTION_PASS');
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
} finally {
  await pool.promise().end();
  await db.destroy();
}
