import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:https';
import { sql } from 'kysely';
import { createPool } from 'mysql2';
import { loadConfig } from '../../src/app/config.js';
import { newObjectIdentity } from '../../src/domains/documents/private-object.js';
import { createUploadFingerprinter } from '../../src/domains/documents/upload-idempotency.js';
import { withAccountTransaction } from '../../src/domains/identity/account-authority.js';
import { prepareDeletionFence } from '../../src/domains/identity/deletion-fence.js';
import { createSettlementWorker } from '../../src/infrastructure/cleanup/object-settlement.js';
import { createS3CleanupProvider } from '../../src/infrastructure/cleanup/s3-cleanup-provider.js';
import {
  composeCleanupReadiness,
  inspectAccountUploadCleanupReadiness,
} from '../../src/infrastructure/database/account-cleanup-readiness.js';
import {
  inspectFencedDraftCleanup,
  inspectFencedUploadReservation,
} from '../../src/infrastructure/database/document-cleanup-inspection.js';
import { createUploadReplayCleanup } from '../../src/infrastructure/database/upload-replay-cleanup.js';
import { combinedDevelopmentKeys } from '../../src/infrastructure/database/combined-migration-candidate.js';
import { createDatabase, databasePoolOptions } from '../../src/infrastructure/database/database.js';
import {
  requireMigrationLock,
  withMigrationConnection,
} from '../../src/infrastructure/database/migration-connection.js';
import { resolveOwnerDraftOriginal } from '../../src/infrastructure/database/owner-original-read.js';
import {
  recordUploadReceipt,
  reserveUpload,
} from '../../src/infrastructure/database/upload-reservation-service.js';
import {
  accountDeletionIntentSchema,
  type AccountDeletionIntent,
} from '../../src/infrastructure/recovery/recovery-ledger.js';
import { proposedCleanupJobKey } from './cleanup-job-schema.js';
import { createJobTrial } from './cleanup-job-trial.js';

const config = loadConfig();
assert.equal(process.env.CI, 'true');
assert.equal(config.DB_HOST, '127.0.0.1');
assert.equal(config.DB_USER, 'mudra_test');
assert.equal(config.DB_PASSWORD, 'synthetic-test-only');
assert.ok(
  config.DB_NAME === 'mudra_bfr02_e2e_test' || config.DB_NAME === 'mudra_bfr02_e2e_restore_test',
);
const certPath = process.env.BFR02_TLS_CERT;
const keyPath = process.env.BFR02_TLS_KEY;
const statePath = process.env.BFR02_E2E_STATE;
assert.ok(certPath && keyPath && statePath);

// This standalone disposable smoke runs against the registered 23-key development schema.
const allowedJobDbs = new Set(['mudra_bfr02_e2e_test', 'mudra_bfr02_e2e_restore_test']);
assert.ok(allowedJobDbs.has(config.DB_NAME));

const db = createDatabase(config);
const pool = createPool(databasePoolOptions(config));
const fingerprint = createUploadFingerprinter(Buffer.alloc(32, 9));
const signal = new AbortController().signal;

async function verifyRegistered23Schema() {
  await withMigrationConnection(config, async (conn) => {
    const expected = await combinedDevelopmentKeys();
    assert.equal(expected.length, 23);
    assert.equal(expected.at(-3), '0021_custom_theme');
    assert.equal(expected.at(-2), '0022_theme_preference');
    assert.equal(expected.at(-1), proposedCleanupJobKey);

    const prefix = (
      await sql<{ name: string }>`SELECT name FROM kysely_migration ORDER BY name`.execute(conn)
    ).rows.map((row) => row.name);
    assert.deepEqual(prefix, expected);
    await requireMigrationLock(conn);
  });
}

function xmlEscape(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function startSyntheticTlsPeer(
  cert: Buffer,
  key: Buffer,
  initial: Array<{ key: string; versionId: string; kind: 'version' | 'delete-marker' }>,
) {
  let versions = initial.map((item) => ({ ...item }));
  let failNextDelete = false;
  let deleteCalls = 0;
  let fixtureError: unknown;
  const server = createServer({ cert, key }, (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'https://127.0.0.1');
      assert.match(req.headers.authorization ?? '', /^AWS4-HMAC-SHA256 /);
      if (req.method === 'GET' && url.searchParams.has('uploads')) {
        assert.ok(String(req.headers.authorization).includes('Credential=verify-access/'));
        const prefix = url.searchParams.get('prefix') ?? '';
        res.writeHead(200, { 'content-type': 'application/xml' });
        res.end(
          `<?xml version="1.0" encoding="UTF-8"?><ListMultipartUploadsResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Bucket>probe-bucket</Bucket><Prefix>${xmlEscape(prefix)}</Prefix><IsTruncated>false</IsTruncated></ListMultipartUploadsResult>`,
        );
        return;
      }
      if (req.method === 'GET' && url.searchParams.has('versions')) {
        assert.ok(String(req.headers.authorization).includes('Credential=verify-access/'));
        const prefix = url.searchParams.get('prefix') ?? '';
        const matching = versions
          .filter((item) => item.key.startsWith(prefix))
          .sort((a, b) =>
            a.key === b.key ? a.versionId.localeCompare(b.versionId) : a.key.localeCompare(b.key),
          );
        const keyMarker = url.searchParams.get('key-marker');
        const versionMarker = url.searchParams.get('version-id-marker');
        let start = 0;
        if (keyMarker && versionMarker) {
          const idx = matching.findIndex(
            (item) => item.key === keyMarker && item.versionId === versionMarker,
          );
          start = idx >= 0 ? idx + 1 : matching.length;
        }
        const page = matching.slice(start, start + 2);
        const truncated = start + 2 < matching.length;
        const last = page.at(-1);
        const continuation =
          truncated && last
            ? `<NextKeyMarker>${xmlEscape(last.key)}</NextKeyMarker><NextVersionIdMarker>${xmlEscape(last.versionId)}</NextVersionIdMarker>`
            : '';
        const vXml = page
          .filter((item) => item.kind === 'version')
          .map(
            (item) =>
              `<Version><Key>${xmlEscape(item.key)}</Key><VersionId>${xmlEscape(item.versionId)}</VersionId><IsLatest>true</IsLatest></Version>`,
          )
          .join('');
        const dXml = page
          .filter((item) => item.kind === 'delete-marker')
          .map(
            (item) =>
              `<DeleteMarker><Key>${xmlEscape(item.key)}</Key><VersionId>${xmlEscape(item.versionId)}</VersionId><IsLatest>true</IsLatest></DeleteMarker>`,
          )
          .join('');
        res.writeHead(200, { 'content-type': 'application/xml' });
        res.end(
          `<?xml version="1.0" encoding="UTF-8"?><ListVersionsResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Name>probe-bucket</Name><Prefix>${xmlEscape(prefix)}</Prefix><IsTruncated>${truncated}</IsTruncated>${continuation}${vXml}${dXml}</ListVersionsResult>`,
        );
        return;
      }
      if (req.method === 'DELETE') {
        assert.ok(String(req.headers.authorization).includes('Credential=cleanup-access/'));
        deleteCalls += 1;
        const objKey = url.pathname.slice('/probe-bucket/'.length);
        const versionId = url.searchParams.get('versionId');
        assert.ok(versionId);
        versions = versions.filter(
          (item) => !(item.key === objKey && item.versionId === versionId),
        );
        if (failNextDelete) {
          failNextDelete = false;
          res.writeHead(500);
          res.end();
          return;
        }
        res.writeHead(204);
        res.end();
        return;
      }
      throw new Error(`Unexpected ${req.method} ${url.pathname}`);
    } catch (error) {
      fixtureError = error;
      res.writeHead(500);
      res.end();
    }
  });
  return {
    server,
    setFailNextDelete(value: boolean) {
      failNextDelete = value;
    },
    getDeleteCalls: () => deleteCalls,
    getVersions: () => versions.map((item) => ({ ...item })),
    getError: () => fixtureError,
  };
}

async function seedUser(userId: string) {
  const sessionId = randomUUID();
  await sql`INSERT INTO \`user\` (id, name, email, emailVerified)
    VALUES (${userId}, 'Synthetic', ${userId + '@example.invalid'}, 1)`.execute(db);
  await sql`INSERT INTO session (id, userId, expiresAt, createdAt, updatedAt, token)
    VALUES (${sessionId}, ${userId}, UTC_TIMESTAMP(3) + INTERVAL 1 DAY,
      UTC_TIMESTAMP(3), UTC_TIMESTAMP(3), ${randomUUID()})`.execute(db);
  return { userId, sessionId };
}

try {
  const cert = await readFile(certPath);
  const key = await readFile(keyPath);

  if (config.DB_NAME === 'mudra_bfr02_e2e_test') {
    await verifyRegistered23Schema();
    console.info('BFR02_E2E_MIGRATION_COMPATIBILITY_PASS');

    // Order A: clean account fenced first denies subsequent upload & original read.
    const cleanSession = await seedUser(randomUUID());
    const cleanFence = await prepareDeletionFence(pool, cleanSession, async () => true);
    assert.ok(cleanFence);
    assert.deepEqual(await reserveUpload(pool, cleanSession, { kind: 'first' }, 32, 60_000), {
      kind: 'denied',
    });
    assert.deepEqual(
      await resolveOwnerDraftOriginal(pool, cleanSession, randomUUID(), randomUUID()),
      { kind: 'denied' },
    );
    await withAccountTransaction(
      pool,
      { userId: cleanSession.userId, isolationLevel: 'READ COMMITTED' },
      async (scope) => {
        const okObligations = async () => ({
          kind: 'verified' as const,
          unresolvedObjectIds: [] as const,
          unresolvedJobIds: [] as const,
        });

        // Missing obligation check must fail closed even when attached state is clean.
        const withoutObligations = await inspectAccountUploadCleanupReadiness(scope, cleanFence, [
          fingerprint,
        ]);
        assert.equal(withoutObligations.attachedUploadClear, true);
        assert.equal(withoutObligations.detachedObligations.status, 'unavailable');
        assert.equal(withoutObligations.inventoryComplete, false);
        assert.equal(withoutObligations.uploadReady, false);

        // Throwing obligation check must fail closed.
        const failedObligations = await inspectAccountUploadCleanupReadiness(
          scope,
          cleanFence,
          [fingerprint],
          {
            async cleanupObligations() {
              throw new Error('Synthetic obligation store unavailable');
            },
          },
        );
        assert.equal(failedObligations.inventoryComplete, false);
        assert.equal(failedObligations.uploadReady, false);

        // Omitting theme coverage must fail closed on the registered 23-key schema.
        const uncoveredThemes = await inspectAccountUploadCleanupReadiness(
          scope,
          cleanFence,
          [fingerprint],
          { cleanupObligations: okObligations },
        );
        assert.deepEqual(uncoveredThemes.unmountedReferenceTables, [
          'custom_theme',
          'theme_preference',
        ]);
        assert.equal(uncoveredThemes.inventoryComplete, false);
        assert.equal(uncoveredThemes.uploadReady, false);

        // Detached unresolved object reported by independent evidence blocks readiness.
        const reportedDetached = randomUUID();
        const blockedByEvidence = await inspectAccountUploadCleanupReadiness(
          scope,
          cleanFence,
          [fingerprint],
          {
            coveredExternalTables: ['custom_theme', 'theme_preference'],
            async cleanupObligations() {
              return {
                kind: 'verified',
                unresolvedObjectIds: [reportedDetached],
                unresolvedJobIds: [],
              };
            },
          },
        );
        assert.equal(blockedByEvidence.attachedUploadClear, true);
        assert.equal(blockedByEvidence.inventoryComplete, true);
        assert.equal(blockedByEvidence.uploadReady, false);
        assert.deepEqual(blockedByEvidence.detachedObligations.unresolvedObjectIds, [
          reportedDetached,
        ]);

        // Clean attached state + zero detached obligations passes readiness.
        const readiness = await inspectAccountUploadCleanupReadiness(
          scope,
          cleanFence,
          [fingerprint],
          {
            coveredExternalTables: ['custom_theme', 'theme_preference'],
            cleanupObligations: okObligations,
          },
        );
        assert.equal(readiness.inventoryComplete, true);
        assert.deepEqual(readiness.unmountedReferenceTables, []);
        assert.equal(readiness.uploadReady, true);
        const composed = composeCleanupReadiness([
          async (s, i) =>
            (
              await inspectAccountUploadCleanupReadiness(s, i, [fingerprint], {
                coveredExternalTables: ['custom_theme', 'theme_preference'],
                cleanupObligations: okObligations,
              })
            ).uploadReady,
          async () => false,
        ]);
        assert.equal(await composed(scope, cleanFence), false);
      },
    );

    // Detached object with an unresolved durable job blocks readiness even with zero attached rows.
    const detachedObj = newObjectIdentity('ORIGINAL');
    const detachedJobId = randomUUID();
    await sql`INSERT INTO storage_object (id, object_key, kind, state, created_at, delete_after)
      VALUES (${detachedObj.id}, ${detachedObj.key}, 'ORIGINAL', 'DELETING', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`.execute(
      db,
    );
    await sql`INSERT INTO job
      (id, document_id, type, logical_key, payload, state, run_at, fence, attempt, max_attempts, created_at, updated_at)
      VALUES (${detachedJobId}, NULL, 'ORIGINAL_SETTLEMENT',
        ${'original-settlement:' + cleanFence.intentId + ':' + detachedObj.id},
        ${JSON.stringify({ version: 1, intentId: cleanFence.intentId, objectId: detachedObj.id })},
        'PENDING', UTC_TIMESTAMP(3), 0, 0, 3, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`.execute(db);
    await withAccountTransaction(
      pool,
      { userId: cleanSession.userId, isolationLevel: 'READ COMMITTED' },
      async (scope) => {
        const blocked = await inspectAccountUploadCleanupReadiness(
          scope,
          cleanFence,
          [fingerprint],
          {
            async cleanupObligations() {
              return { kind: 'verified', unresolvedObjectIds: [], unresolvedJobIds: [] };
            },
          },
        );
        assert.equal(blocked.attachedUploadClear, true);
        assert.equal(blocked.uploadReady, false);
        assert.deepEqual(blocked.detachedObligations.unresolvedJobIds, [detachedJobId]);
        assert.deepEqual(blocked.detachedObligations.unresolvedObjectIds, [detachedObj.id]);
      },
    );
    await sql`UPDATE job SET state = 'SUCCEEDED', updated_at = UTC_TIMESTAMP(3)
      WHERE id = ${detachedJobId}`.execute(db);
    await withAccountTransaction(
      pool,
      { userId: cleanSession.userId, isolationLevel: 'READ COMMITTED' },
      async (scope) => {
        const cleared = await inspectAccountUploadCleanupReadiness(
          scope,
          cleanFence,
          [fingerprint],
          {
            coveredExternalTables: ['custom_theme', 'theme_preference'],
            async cleanupObligations() {
              return { kind: 'verified', unresolvedObjectIds: [], unresolvedJobIds: [] };
            },
          },
        );
        assert.equal(cleared.uploadReady, true);
      },
    );
    console.info('BFR02_E2E_CLEAN_ACCOUNT_FENCE_AND_READINESS_PASS');
    console.info('BFR02_E2E_DETACHED_JOB_OBLIGATION_PASS');

    // Order B: upload reservation committed before fence stays visible in read-only inventory.
    const ownerSession = await seedUser(randomUUID());
    const otherSession = await seedUser(randomUUID());
    const unstarted = await reserveUpload(pool, ownerSession, { kind: 'first' }, 32, 60_000);
    assert.equal(unstarted.kind, 'reserved');
    const staged = await reserveUpload(pool, ownerSession, { kind: 'first' }, 64, 60_000);
    assert.equal(staged.kind, 'reserved');
    await recordUploadReceipt(
      pool,
      ownerSession,
      { kind: 'first' },
      staged,
      { byteLength: 64, sha256: 'a'.repeat(64) },
      signal,
    );
    const ownerDoc = randomUUID();
    const otherDoc = randomUUID();
    const sharedObj = newObjectIdentity('ORIGINAL');
    const exclusiveObj = newObjectIdentity('ORIGINAL');
    const deletingObj = newObjectIdentity('ORIGINAL');
    await db.transaction().execute(async (tx) => {
      for (const [obj, state] of [
        [sharedObj, 'VERIFIED'],
        [exclusiveObj, 'VERIFIED'],
        [deletingObj, 'DELETING'],
      ] as const) {
        await sql`INSERT INTO storage_object
          (id, object_key, kind, state, byte_size, sha256, content_type, created_at, verified_at, delete_after)
          VALUES (${obj.id}, ${obj.key}, 'ORIGINAL', ${state}, 16, UNHEX(${'b'.repeat(64)}),
            'application/pdf', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3),
            ${state === 'DELETING' ? sql`UTC_TIMESTAMP(3)` : null})`.execute(tx);
      }
      for (const [docId, ownerId] of [
        [ownerDoc, ownerSession.userId],
        [otherDoc, otherSession.userId],
      ] as const) {
        await sql`INSERT INTO document
          (id, owner_id, status, revision, resume_step, purge_generation, finalization_generation,
           last_meaningful_at, created_at, updated_at, purge_at, retention_config_revision, retention_days)
          VALUES (${docId}, ${ownerId}, 'DRAFT', 1, 1, 0, 0, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3),
            UTC_TIMESTAMP(3), UTC_TIMESTAMP(3) + INTERVAL 30 DAY, 1, 30)`.execute(tx);
      }
      await sql`INSERT INTO document_file (id, document_id, object_id, filename, position, page_count, created_at)
        VALUES
          (${randomUUID()}, ${ownerDoc}, ${sharedObj.id}, 'shared.pdf', 0, 1, UTC_TIMESTAMP(3)),
          (${randomUUID()}, ${ownerDoc}, ${exclusiveObj.id}, 'excl.pdf', 1, 1, UTC_TIMESTAMP(3)),
          (${randomUUID()}, ${ownerDoc}, ${deletingObj.id}, 'del.pdf', 2, 1, UTC_TIMESTAMP(3)),
          (${randomUUID()}, ${otherDoc}, ${sharedObj.id}, 'other.pdf', 0, 1, UTC_TIMESTAMP(3))`.execute(
        tx,
      );
    });
    const ownerFence = await prepareDeletionFence(pool, ownerSession, async () => true);
    assert.ok(ownerFence);
    await sql`UPDATE upload_reservation SET expires_at = UTC_TIMESTAMP(3) - INTERVAL 1 SECOND
      WHERE owner_id = ${ownerSession.userId}`.execute(db);

    const beforeCount = (
      await sql<{ c: string }>`SELECT CAST(COUNT(*) AS CHAR) AS c FROM upload_reservation`.execute(
        db,
      )
    ).rows[0]?.c;
    await withAccountTransaction(
      pool,
      { userId: ownerSession.userId, isolationLevel: 'READ COMMITTED' },
      async (scope) => {
        await assert.rejects(
          inspectAccountUploadCleanupReadiness(scope, { ...ownerFence, intentId: randomUUID() }, [
            fingerprint,
          ]),
          /Matching account deletion fence required/,
        );
        const report = await inspectAccountUploadCleanupReadiness(
          scope,
          ownerFence,
          [fingerprint],
          {
            coveredExternalTables: ['custom_theme', 'theme_preference'],
            async cleanupObligations() {
              return { kind: 'verified', unresolvedObjectIds: [], unresolvedJobIds: [] };
            },
          },
        );
        assert.equal(report.uploadReady, false);
        assert.equal(report.inventoryComplete, true);
        assert.equal(report.uploadBlockers.hasAttachedDocuments, true);
        assert.equal(report.uploadBlockers.hasPendingReservations, true);
        assert.deepEqual(report.objectInventory.sharedObjectIds, [sharedObj.id]);
        assert.deepEqual(report.objectInventory.exclusiveObjectIds, [exclusiveObj.id]);
        assert.deepEqual(report.objectInventory.deletingObjectIds, [deletingObj.id]);
        assert.equal(report.objectInventory.pendingReservations.length, 2);
        assert.deepEqual(report.objectInventory.pendingReservations.map((r) => r.evidence).sort(), [
          'provider-settlement-required',
          'receipt-not-recorded',
        ]);
      },
    );
    const afterCount = (
      await sql<{ c: string }>`SELECT CAST(COUNT(*) AS CHAR) AS c FROM upload_reservation`.execute(
        db,
      )
    ).rows[0]?.c;
    assert.equal(afterCount, beforeCount);

    // REV-BFR02-14: competing cross-account lock order (document -> document_file -> storage_object)
    // must not deadlock when Account B holds otherDoc + otherFile before locking sharedObj.
    const competing = await pool.promise().getConnection();
    let inspectPromise: Promise<
      Awaited<ReturnType<typeof inspectAccountUploadCleanupReadiness>>
    > | null = null;
    try {
      await competing.beginTransaction();
      await competing.execute('SELECT id FROM document WHERE id = ? FOR UPDATE', [otherDoc]);
      await competing.execute(
        'SELECT id FROM document_file WHERE document_id = ? ORDER BY id FOR UPDATE',
        [otherDoc],
      );
      let inspectSettled = false;
      inspectPromise = withAccountTransaction(
        pool,
        { userId: ownerSession.userId, isolationLevel: 'READ COMMITTED' },
        (scope) =>
          inspectAccountUploadCleanupReadiness(scope, ownerFence, [fingerprint], {
            async cleanupObligations() {
              return { kind: 'verified', unresolvedObjectIds: [], unresolvedJobIds: [] };
            },
          }),
      ).finally(() => {
        inspectSettled = true;
      });
      void inspectPromise.catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, 150));
      assert.equal(inspectSettled, false);
      // Must succeed immediately without ER_LOCK_DEADLOCK since Account A has not locked sharedObj yet.
      await competing.execute('SELECT id FROM storage_object WHERE id = ? FOR UPDATE', [
        sharedObj.id,
      ]);
      await competing.commit();
    } finally {
      await competing.rollback();
      competing.release();
    }
    const afterRace = await inspectPromise;
    assert.deepEqual(afterRace.objectInventory.sharedObjectIds, [sharedObj.id]);

    // Rollback of a competing cross-account file reference leaves exclusiveObj exclusive.
    const rollbackConn = await pool.promise().getConnection();
    try {
      await rollbackConn.beginTransaction();
      await rollbackConn.execute(
        `INSERT INTO document_file (id, document_id, object_id, filename, position, page_count, created_at)
         VALUES (?, ?, ?, 'rolled-back.pdf', 1, 1, UTC_TIMESTAMP(3))`,
        [randomUUID(), otherDoc, exclusiveObj.id],
      );
      await rollbackConn.rollback();
    } finally {
      rollbackConn.release();
    }
    await withAccountTransaction(pool, { userId: ownerSession.userId }, async (scope) => {
      const afterRollback = await inspectAccountUploadCleanupReadiness(
        scope,
        ownerFence,
        [fingerprint],
        {
          async cleanupObligations() {
            return { kind: 'verified', unresolvedObjectIds: [], unresolvedJobIds: [] };
          },
        },
      );
      assert.deepEqual(afterRollback.objectInventory.exclusiveObjectIds, [exclusiveObj.id]);
      assert.deepEqual(afterRollback.objectInventory.sharedObjectIds, [sharedObj.id]);
    });

    // Simultaneous fenced account cleanups referencing the same shared object must not deadlock.
    const otherFence = await prepareDeletionFence(pool, otherSession, async () => true);
    assert.ok(otherFence);
    const verifiedEmpty = async () => ({
      kind: 'verified' as const,
      unresolvedObjectIds: [] as const,
      unresolvedJobIds: [] as const,
    });
    for (let round = 0; round < 10; round++) {
      const [reportA, reportB] = await Promise.all([
        withAccountTransaction(
          pool,
          { userId: ownerSession.userId, isolationLevel: 'READ COMMITTED' },
          (scope) =>
            inspectAccountUploadCleanupReadiness(scope, ownerFence, [fingerprint], {
              cleanupObligations: verifiedEmpty,
            }),
        ),
        withAccountTransaction(
          pool,
          { userId: otherSession.userId, isolationLevel: 'READ COMMITTED' },
          (scope) =>
            inspectAccountUploadCleanupReadiness(scope, otherFence, [fingerprint], {
              cleanupObligations: verifiedEmpty,
            }),
        ),
      ]);
      assert.deepEqual(reportA.objectInventory.sharedObjectIds, [sharedObj.id]);
      assert.deepEqual(reportB.objectInventory.sharedObjectIds, [sharedObj.id]);

      const [draftA, draftB] = await Promise.all([
        withAccountTransaction(pool, { userId: ownerSession.userId }, (scope) =>
          inspectFencedDraftCleanup(scope, ownerFence, ownerDoc),
        ),
        withAccountTransaction(pool, { userId: otherSession.userId }, (scope) =>
          inspectFencedDraftCleanup(scope, otherFence, otherDoc),
        ),
      ]);
      assert.equal(draftA.kind, 'inspected');
      assert.equal(draftB.kind, 'inspected');
      assert.deepEqual(draftA.shared, [sharedObj.id]);
      assert.deepEqual(draftB.shared, [sharedObj.id]);
    }

    // inspectFencedUploadReservation must lock document_file BEFORE storage_object (no deadlock).
    const resCheckConn = await pool.promise().getConnection();
    const resFileId = randomUUID();
    await sql`INSERT INTO document_file (id, document_id, object_id, filename, position, page_count, created_at)
      VALUES (${resFileId}, ${otherDoc}, ${staged.identity.id}, 'conflict.pdf', 1, 1, UTC_TIMESTAMP(3))`.execute(
      db,
    );
    let resInspect: Promise<Awaited<ReturnType<typeof inspectFencedUploadReservation>>> | null =
      null;
    try {
      await resCheckConn.beginTransaction();
      await resCheckConn.execute('SELECT id FROM document_file WHERE id = ? FOR UPDATE', [
        resFileId,
      ]);
      let resSettled = false;
      resInspect = withAccountTransaction(pool, { userId: ownerSession.userId }, (scope) =>
        inspectFencedUploadReservation(scope, ownerFence, {
          reservationId: staged.reservationId,
          documentId: null,
        }),
      ).finally(() => {
        resSettled = true;
      });
      void resInspect.catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, 150));
      assert.equal(resSettled, false);
      // Succeeds immediately only because inspectFencedUploadReservation has not locked storage_object yet.
      await resCheckConn.execute('SELECT id FROM storage_object WHERE id = ? FOR UPDATE', [
        staged.identity.id,
      ]);
      await resCheckConn.commit();
    } finally {
      await resCheckConn.rollback();
      resCheckConn.release();
    }
    const resOutcome = await resInspect;
    assert.equal(resOutcome.kind, 'inspected');
    assert.equal(resOutcome.hasFileReference, true);
    assert.equal(resOutcome.evidence, 'inconsistent');
    await sql`DELETE FROM document_file WHERE id = ${resFileId}`.execute(db);

    // REV-BFR02-15: competing DOC-018 locker holding the 2nd upload_reservation row must lock
    // idempotency_record without ER_LOCK_DEADLOCK against readiness or replayCleanup.inspect().
    const [, secondResId] = [unstarted.reservationId, staged.reservationId].sort();
    assert.ok(secondResId);
    const replayId = randomUUID();
    const replayScope = fingerprint.scopeDigest(ownerSession.userId, ownerDoc);
    const replayKey = Buffer.alloc(32, 0x42).toString('hex');
    const replayRef = JSON.stringify({
      fileId: randomUUID(),
      revision: '1',
      duplicateWarning: false,
    });
    await sql`INSERT INTO idempotency_record
      (id, document_id, scope_digest, operation, key_digest, request_fingerprint, result_ref, created_at, expires_at)
      VALUES (${replayId}, ${ownerDoc}, UNHEX(${replayScope}), 'upload-additional',
        UNHEX(${replayKey}), UNHEX(${'c'.repeat(64)}), ${replayRef},
        UTC_TIMESTAMP(3), UTC_TIMESTAMP(3) + INTERVAL 1 DAY)`.execute(db);
    const replayCleanup = createUploadReplayCleanup([fingerprint]);
    try {
      for (const label of ['readiness', 'replay-inspect'] as const) {
        const resFirst = await pool.promise().getConnection();
        let waiter: Promise<unknown> | null = null;
        try {
          await resFirst.beginTransaction();
          await resFirst.execute('SELECT id FROM upload_reservation WHERE id = ? FOR UPDATE', [
            secondResId,
          ]);
          let settled = false;
          waiter = withAccountTransaction(
            pool,
            { userId: ownerSession.userId, isolationLevel: 'READ COMMITTED' },
            (scope) =>
              label === 'readiness'
                ? inspectAccountUploadCleanupReadiness(scope, ownerFence, [fingerprint], {
                    cleanupObligations: verifiedEmpty,
                  })
                : replayCleanup.inspect(scope, ownerFence),
          ).finally(() => {
            settled = true;
          });
          void waiter.catch(() => {});
          await new Promise((resolve) => setTimeout(resolve, 150));
          assert.equal(settled, false);
          // Succeeds immediately only if caller has NOT locked idempotency_record before all reservations.
          await resFirst.execute('SELECT id FROM idempotency_record WHERE id = ? FOR UPDATE', [
            replayId,
          ]);
          await resFirst.commit();
        } finally {
          await resFirst.rollback();
          resFirst.release();
        }
        const outcome = await waiter;
        if (label === 'readiness') {
          const readiness = outcome as Awaited<
            ReturnType<typeof inspectAccountUploadCleanupReadiness>
          >;
          assert.equal(readiness.uploadBlockers.hasPendingReservations, true);
          assert.equal(readiness.uploadBlockers.hasScopedReplayRecords, true);
          assert.equal(readiness.uploadBlockers.hasResidualDocumentReplayReferences, true);
        } else {
          assert.deepEqual(outcome, {
            hasAttachedDocuments: true,
            hasPendingReservations: true,
            hasScopedReplayRecords: true,
            hasResidualDocumentReplayReferences: true,
          });
        }
      }
    } finally {
      await sql`DELETE FROM idempotency_record WHERE id = ${replayId}`.execute(db);
    }

    console.info('BFR02_E2E_RESERVATION_BEFORE_IDEMPOTENCY_PASS');
    console.info('BFR02_E2E_SIMULTANEOUS_FENCED_CLEANUP_NO_DEADLOCK_PASS');
    console.info('BFR02_E2E_LOCK_ORDER_AND_ROLLBACK_PASS');
    console.info('BFR02_E2E_ACCOUNT_READINESS_INVENTORY_PASS');

    // Wire real MySQL job store + real createS3CleanupProvider over loopback HTTPS TLS.
    const targetObj = newObjectIdentity('ORIGINAL');
    const siblingKey = `${targetObj.key}-sibling`;
    const sentinelObj = newObjectIdentity('ORIGINAL');
    await sql`INSERT INTO storage_object
      (id, object_key, kind, state, byte_size, sha256, content_type, created_at, verified_at, delete_after)
      VALUES (${targetObj.id}, ${targetObj.key}, 'ORIGINAL', 'VERIFIED', 16,
        UNHEX(${'c'.repeat(64)}), 'application/pdf', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`.execute(
      db,
    );
    const ledger = {
      async readDurableAccountIntent(id: string) {
        return id === ownerFence.intentId ? ownerFence : null;
      },
    };
    const trial = createJobTrial(
      config,
      pool,
      ledger,
      (intentId, objId) => intentId === ownerFence.intentId && objId === targetObj.id,
    );
    const jobId = await trial.enqueue(ownerFence.intentId, targetObj.id);
    // Future run_at job cannot be claimed early.
    await sql`UPDATE job SET run_at = UTC_TIMESTAMP(3) + INTERVAL 5 MINUTE WHERE id = ${jobId}`.execute(
      db,
    );
    assert.equal(await trial.claim(ownerFence.intentId, jobId, 'Worker-A'), null);
    await sql`UPDATE job SET run_at = UTC_TIMESTAMP(3) WHERE id = ${jobId}`.execute(db);
    const claimed = await trial.claim(ownerFence.intentId, jobId, 'Worker-A');
    assert.ok(claimed);
    assert.equal(claimed.claim.fence, '1');

    // Case-sensitive BINARY lease_owner mismatch cannot mutate state.
    const wrongCase = await trial.store.locked(
      claimed.attempt,
      { ...claimed.claim, owner: 'worker-a' },
      async (_snap, actions) => ({
        marked: await actions.markDeleting(),
        recorded: await actions.recordAbsence(),
      }),
    );
    assert.deepEqual(wrongCase, { marked: false, recorded: false });

    const initialVersions = [
      { key: targetObj.key, versionId: 'v1', kind: 'version' as const },
      { key: targetObj.key, versionId: 'v2', kind: 'version' as const },
      { key: targetObj.key, versionId: 'dm-1', kind: 'delete-marker' as const },
      { key: siblingKey, versionId: 'sib-1', kind: 'version' as const },
      { key: sentinelObj.key, versionId: 'sent-1', kind: 'version' as const },
    ];
    const peer = startSyntheticTlsPeer(cert, key, initialVersions);
    peer.server.listen(0, '127.0.0.1');
    await once(peer.server, 'listening');
    const addr = peer.server.address();
    assert.ok(addr && typeof addr === 'object');
    const provider = createS3CleanupProvider(
      {
        endpoint: `https://127.0.0.1:${addr.port}`,
        region: 'auto',
        bucket: 'probe-bucket',
        cleanup: { accessKeyId: 'cleanup-access', secretAccessKey: 'cleanup-secret' },
        verification: { accessKeyId: 'verify-access', secretAccessKey: 'verify-secret' },
        forbiddenAccessKeyIds: ['writer-access', 'ledger-access'],
        requestTimeoutMs: 2000,
        operationTimeoutMs: 5000,
      },
      async () => 'settled',
    );
    try {
      peer.setFailNextDelete(true);
      const worker = createSettlementWorker(ledger, trial.store, provider);
      assert.equal(await worker(claimed.attempt, claimed.claim, signal), 'pending');
      assert.equal(peer.getDeleteCalls(), 1);
      const objState = (
        await sql<{
          state: string;
        }>`SELECT state FROM storage_object WHERE id = ${targetObj.id}`.execute(db)
      ).rows[0]?.state;
      assert.equal(objState, 'DELETING');
      assert.ifError(peer.getError());
    } finally {
      provider.close();
      peer.server.closeAllConnections();
      await new Promise((resolve) => peer.server.close(resolve));
    }

    await writeFile(
      statePath,
      JSON.stringify({
        ownerFence,
        jobId,
        targetObj,
        siblingKey,
        sentinelObj,
        otherUserId: otherSession.userId,
        otherDoc,
        sharedObjId: sharedObj.id,
        firstClaim: claimed.claim,
        remainingVersions: peer.getVersions(),
      }),
      { flag: 'wx', mode: 0o600 },
    );
    console.info('BFR02_E2E_MYSQL_TLS_INTERRUPTED_PASS');
  } else {
    const saved = JSON.parse(await readFile(statePath, 'utf8')) as {
      ownerFence: AccountDeletionIntent;
      jobId: string;
      targetObj: ReturnType<typeof newObjectIdentity>;
      siblingKey: string;
      sentinelObj: ReturnType<typeof newObjectIdentity>;
      otherUserId: string;
      otherDoc: string;
      sharedObjId: string;
      firstClaim: { jobId: string; owner: string; fence: string };
      remainingVersions: Array<{
        key: string;
        versionId: string;
        kind: 'version' | 'delete-marker';
      }>;
    };
    const ownerFence = accountDeletionIntentSchema.parse(saved.ownerFence);
    const ledger = {
      async readDurableAccountIntent(id: string) {
        return id === ownerFence.intentId ? ownerFence : null;
      },
    };
    const trial = createJobTrial(
      config,
      pool,
      ledger,
      (intentId, objId) => intentId === ownerFence.intentId && objId === saved.targetObj.id,
    );
    await sql`UPDATE job SET lease_until = UTC_TIMESTAMP(3) - INTERVAL 1 SECOND
      WHERE id = ${saved.jobId}`.execute(db);
    const nextClaim = await trial.claim(ownerFence.intentId, saved.jobId, 'Worker-B');
    assert.ok(nextClaim);
    assert.equal(nextClaim.claim.fence, '2');

    const peer = startSyntheticTlsPeer(cert, key, saved.remainingVersions);
    peer.server.listen(0, '127.0.0.1');
    await once(peer.server, 'listening');
    const addr = peer.server.address();
    assert.ok(addr && typeof addr === 'object');
    const provider = createS3CleanupProvider(
      {
        endpoint: `https://127.0.0.1:${addr.port}`,
        region: 'auto',
        bucket: 'probe-bucket',
        cleanup: { accessKeyId: 'cleanup-access', secretAccessKey: 'cleanup-secret' },
        verification: { accessKeyId: 'verify-access', secretAccessKey: 'verify-secret' },
        forbiddenAccessKeyIds: ['writer-access', 'ledger-access'],
        requestTimeoutMs: 2000,
        operationTimeoutMs: 5000,
      },
      async () => 'settled',
    );
    try {
      const worker = createSettlementWorker(ledger, trial.store, provider);
      assert.equal(await worker(nextClaim.attempt, saved.firstClaim, signal), 'pending');
      assert.equal(peer.getDeleteCalls(), 0);
      assert.equal(await worker(nextClaim.attempt, nextClaim.claim, signal), 'absence-recorded');
      assert.deepEqual(peer.getVersions(), [
        { key: saved.siblingKey, versionId: 'sib-1', kind: 'version' },
        { key: saved.sentinelObj.key, versionId: 'sent-1', kind: 'version' },
      ]);
      assert.ifError(peer.getError());
    } finally {
      provider.close();
      peer.server.closeAllConnections();
      await new Promise((resolve) => peer.server.close(resolve));
    }
    const jobRow = (
      await sql<{ state: string; fence: string }>`
        SELECT state, CAST(fence AS CHAR) AS fence FROM job WHERE id = ${saved.jobId}`.execute(db)
    ).rows[0];
    assert.deepEqual(jobRow, { state: 'SUCCEEDED', fence: '2' });
    const objRow = (
      await sql<{ state: string }>`
        SELECT state FROM storage_object WHERE id = ${saved.targetObj.id}`.execute(db)
    ).rows[0];
    assert.equal(objRow?.state, 'DELETING');
    assert.equal(await trial.claim(ownerFence.intentId, saved.jobId, 'Worker-C'), null);
    const otherIntact =
      await sql`SELECT f.id FROM document d JOIN document_file f ON f.document_id = d.id
      WHERE d.id = ${saved.otherDoc} AND d.owner_id = ${saved.otherUserId} AND f.object_id = ${saved.sharedObjId}`.execute(
        db,
      );
    assert.equal(otherIntact.rows.length, 1);
    console.info('BFR02_E2E_RESTORED_MYSQL_TLS_RECOVERY_PASS');
  }
} finally {
  await pool.promise().end();
  await db.destroy();
}
