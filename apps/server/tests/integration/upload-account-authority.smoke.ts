import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { sql } from 'kysely';
import { createPool } from 'mysql2';
import { loadConfig } from '../../src/app/config.js';
import { checkUploadAcceptance } from '../../src/domains/documents/upload-quota.js';
import { withAccountAuthority } from '../../src/domains/identity/account-authority.js';
import { prepareDeletionFence } from '../../src/domains/identity/deletion-fence.js';
import { readLockedSessionClock } from '../../src/domains/identity/session-activity.js';
import { seedLimits } from '../../src/domains/runtime-config/limits.js';
import {
  assertEffectivePolicyV2,
  pinRetention,
} from '../../src/domains/runtime-config/retention-policy.js';
import { createDatabase, databasePoolOptions } from '../../src/infrastructure/database/database.js';
import { readReservationSnapshot } from '../../src/infrastructure/database/document-reservation-snapshot.js';
import { readActiveV2 } from '../../src/infrastructure/database/runtime-config-repository.js';

assert.equal(process.env.CI, 'true');
const config = loadConfig();
assert.equal(config.DB_HOST, '127.0.0.1');
assert.equal(config.DB_NAME, 'mudra_combined_fresh_test');
assert.equal(config.DB_USER, 'mudra_test');
assert.equal(config.DB_PASSWORD, 'synthetic-test-only');

const db = createDatabase(config);
const pool = createPool(databasePoolOptions(config));
const rollback = new Error('Fixture acceptance rollback');

try {
  for (const first of ['fence', 'acceptance', 'rollback'] as const) {
    const userId = randomUUID();
    const sessionId = randomUUID();
    const draft = randomUUID();
    const object = randomUUID();
    const reservation = randomUUID();
    const file = randomUUID();
    const session = { userId, sessionId };
    await sql`INSERT INTO \`user\` (id,name,email,emailVerified)
      VALUES (${userId},'Synthetic',${userId + '@example.invalid'},1)`.execute(db);
    await sql`INSERT INTO session (id,userId,expiresAt,updatedAt,token)
      VALUES (${sessionId},${userId},UTC_TIMESTAMP(3) + INTERVAL 1 DAY,UTC_TIMESTAMP(3),${randomUUID()})`.execute(
      db,
    );
    await sql`INSERT INTO document (id,owner_id,status,revision,resume_step,purge_generation,
      finalization_generation,last_meaningful_at,created_at,updated_at)
      VALUES (${draft},${userId},'DRAFT',0,1,0,0,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`.execute(
      db,
    );
    await sql`INSERT INTO storage_object (id,object_key,kind,state,byte_size,sha256,created_at)
      VALUES (${object},${object},'ORIGINAL','VERIFIED',32,UNHEX(REPEAT('00',32)),UTC_TIMESTAMP(3))`.execute(
      db,
    );
    await sql`INSERT INTO upload_reservation (id,owner_id,document_id,object_id,reserved_bytes,
      state,config_revision,limits_schema_version,limits_json,expires_at,created_at,updated_at)
      VALUES (${reservation},${userId},${draft},${object},64,'RESERVED',1,1,${JSON.stringify(seedLimits)},
      UTC_TIMESTAMP(3) + INTERVAL 1 MINUTE,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`.execute(db);

    const entered = Promise.withResolvers<void>();
    const resume = Promise.withResolvers<void>();
    async function pauseWithLocks() {
      entered.resolve();
      await resume.promise;
    }

    // SQL here is a transaction fixture. The upload repository remains owned by BE-A.
    const accept = () =>
      withAccountAuthority(pool, { userId, session }, async (scope) => {
        const pinnedDb = scope.db;
        const live = await readActiveV2(pinnedDb, 'admission');
        assertEffectivePolicyV2(live.limits);
        const document = await sql`SELECT id FROM document WHERE id = ${draft}
        AND BINARY owner_id = BINARY ${userId} AND status = 'DRAFT' AND revision = 0 FOR UPDATE`.execute(
          pinnedDb,
        );
        assert.equal(document.rows.length, 1);
        const pending = await sql`SELECT id FROM upload_reservation WHERE id = ${reservation}
        AND BINARY owner_id = BINARY ${userId} AND document_id = ${draft} AND object_id = ${object}
        AND state = 'RESERVED' FOR UPDATE`.execute(pinnedDb);
        assert.equal(pending.rows.length, 1);
        const staged = await sql`SELECT id FROM storage_object WHERE id = ${object}
        AND state = 'VERIFIED' AND byte_size = 32 FOR UPDATE`.execute(pinnedDb);
        assert.equal(staged.rows.length, 1);
        const snapshot = await readReservationSnapshot(pinnedDb, reservation);
        assert.equal(snapshot.revision, '1');
        const usage = {
          acceptedBytes: 0,
          acceptedFiles: 0,
          acceptedPages: 0,
          reservedBytes: 0,
          reservedFiles: 0,
        };
        assert.equal(checkUploadAcceptance(snapshot, usage, 64, 32, 1).allowed, true);
        const clock = await sql<{ now: string }>`SELECT
        CONCAT(LEFT(DATE_FORMAT(UTC_TIMESTAMP(3), '%Y-%m-%dT%H:%i:%s.%f'),23),'Z') AS now
        FROM upload_reservation WHERE id = ${reservation} AND expires_at > UTC_TIMESTAMP(3)`.execute(
          pinnedDb,
        );
        assert.ok(clock.rows[0]?.now);
        assert.ok(await readLockedSessionClock(scope.connection, session));
        const pin = pinRetention('DRAFT', live.limits, live.revision, clock.rows[0].now);
        const mysqlTime = (value: string) => value.slice(0, -1).replace('T', ' ');
        await sql`INSERT INTO document_file (id,document_id,object_id,filename,position,page_count,created_at)
        VALUES (${file},${draft},${object},'synthetic.pdf',1,1,${mysqlTime(clock.rows[0].now)})`.execute(
          pinnedDb,
        );
        await sql`UPDATE document SET revision = 1, retention_config_revision = ${pin.configRevision},
        retention_days = ${pin.days}, purge_at = ${mysqlTime(pin.purgeAt)},
        last_meaningful_at = ${mysqlTime(clock.rows[0].now)} WHERE id = ${draft}`.execute(pinnedDb);
        await sql`DELETE FROM upload_reservation WHERE id = ${reservation}`.execute(pinnedDb);
        if (first !== 'fence') await pauseWithLocks();
        if (first === 'rollback') throw rollback;
      });
    const readFiles = (database = db) =>
      sql`SELECT id FROM document_file WHERE document_id = ${draft}`.execute(database);
    const fence = () =>
      prepareDeletionFence(pool, session, async ({ db: pinnedDb }) => {
        assert.equal((await readFiles(pinnedDb)).rows.length, first === 'acceptance' ? 1 : 0);
        if (first === 'fence') await pauseWithLocks();
        return true;
      });

    const firstTransaction = first === 'fence' ? fence() : accept();
    await Promise.race([
      entered.promise,
      firstTransaction.then(() => assert.fail('Expected held transaction')),
    ]);
    const secondTransaction = first === 'fence' ? accept() : fence();
    resume.resolve();
    const [a, b] = await Promise.allSettled([firstTransaction, secondTransaction]);
    const committedFile = first === 'acceptance';
    if (first === 'fence') {
      assert.equal(a.status === 'fulfilled' && a.value?.kind, 'account-deletion');
      assert.deepEqual(b, { status: 'fulfilled', value: { kind: 'denied' } });
    } else {
      if (committedFile)
        assert.deepEqual(a, {
          status: 'fulfilled',
          value: { kind: 'authorized', value: undefined },
        });
      else assert.deepEqual(a, { status: 'rejected', reason: rollback });
      assert.equal(b.status === 'fulfilled' && b.value?.kind, 'account-deletion');
    }
    assert.deepEqual(await accept(), { kind: 'denied' });
    assert.equal((await readFiles()).rows.length, committedFile ? 1 : 0);
    const remaining =
      await sql`SELECT id FROM upload_reservation WHERE id = ${reservation}`.execute(db);
    assert.equal(remaining.rows.length, committedFile ? 0 : 1);
    const pins = await sql<{
      revision: string;
      retention_days: number | null;
      anchored: number | null;
    }>`
      SELECT CAST(revision AS CHAR) AS revision, retention_days,
      purge_at = DATE_ADD(last_meaningful_at, INTERVAL 30 DAY) AS anchored
      FROM document WHERE id = ${draft}`.execute(db);
    assert.deepEqual(
      pins.rows,
      committedFile
        ? [{ revision: '1', retention_days: 30, anchored: 1 }]
        : [{ revision: '0', retention_days: null, anchored: null }],
    );
  }
  console.info('DEL_UP_RET_SHARED_AUTHORITY_PASS');
  // Hold the account row, not the session row: the shared guard must sample
  // the session clock again after waiting for the account lock.
  const userId = randomUUID();
  const sessionId = randomUUID();
  const session = { userId, sessionId };
  await sql`INSERT INTO \`user\` (id,name,email,emailVerified)
    VALUES (${userId},'Synthetic',${userId + '@example.invalid'},1)`.execute(db);
  await sql`INSERT INTO session (id,userId,expiresAt,updatedAt,token)
    VALUES (${sessionId},${userId},UTC_TIMESTAMP(3) + INTERVAL 1 DAY,UTC_TIMESTAMP(3),${randomUUID()})`.execute(
    db,
  );
  for (const boundary of ['absolute', 'idle'] as const) {
    await sql`UPDATE session SET createdAt = UTC_TIMESTAMP(3) - INTERVAL 2 DAY,
      updatedAt = UTC_TIMESTAMP(3), expiresAt = UTC_TIMESTAMP(3) + INTERVAL 1 DAY
      WHERE id = ${sessionId}`.execute(db);
    if (boundary === 'absolute') {
      await sql`UPDATE session SET expiresAt = UTC_TIMESTAMP(3) + INTERVAL 2 SECOND
        WHERE id = ${sessionId}`.execute(db);
    } else {
      await sql`UPDATE session SET updatedAt = UTC_TIMESTAMP(3) - INTERVAL 24 HOUR + INTERVAL 2 SECOND
        WHERE id = ${sessionId}`.execute(db);
    }
    const held = await pool.promise().getConnection();
    let waiting: Promise<unknown> | undefined;
    let called = false;
    let settled = false;
    try {
      await held.beginTransaction();
      await held.execute('SELECT id FROM `user` WHERE id = ? FOR UPDATE', [userId]);
      waiting = withAccountAuthority(pool, { userId, session }, async () => {
        called = true;
      }).finally(() => {
        settled = true;
      });
      await delay(200);
      assert.equal(settled, false);
      await delay(2200);
      await held.commit();
      assert.deepEqual(await waiting, { kind: 'denied' });
      assert.equal(called, false);
    } finally {
      await held.rollback();
      held.release();
      await waiting?.catch(() => {});
    }
  }
  console.info('BFR03_ACCOUNT_AUTHORITY_POST_WAIT_EXPIRY_PASS');
} finally {
  await pool.promise().end();
  await db.destroy();
}
