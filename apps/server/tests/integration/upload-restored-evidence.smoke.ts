import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sql } from 'kysely';
import { createPool } from 'mysql2';
import { loadConfig } from '../../src/app/config.js';
import { createUploadFingerprinter } from '../../src/domains/documents/upload-idempotency.js';
import { withAccountTransaction } from '../../src/domains/identity/account-authority.js';
import { createIdentityCleanup } from '../../src/domains/identity/deletion-cleanup.js';
import { createThemeFingerprinter } from '../../src/domains/themes/theme-idempotency.js';
import { databasePoolOptions } from '../../src/infrastructure/database/database.js';
import {
  inspectFencedDraftCleanup,
  inspectFencedUploadReservation,
} from '../../src/infrastructure/database/document-cleanup-inspection.js';
import { resolveOwnerDraftOriginal } from '../../src/infrastructure/database/owner-original-read.js';
import { replayUploadCommand } from '../../src/infrastructure/database/upload-idempotency-command.js';
import { createUploadReplayCleanup } from '../../src/infrastructure/database/upload-replay-cleanup.js';
import { createThemeCleanup } from '../../src/infrastructure/database/theme-cleanup.js';
import { readThemes } from '../../src/infrastructure/database/theme-repository.js';
import { accountDeletionIntentSchema } from '../../src/infrastructure/recovery/recovery-ledger.js';

assert.equal(process.env.CI, 'true');
const config = loadConfig();
assert.equal(config.DB_HOST, '127.0.0.1');
assert.equal(config.DB_NAME, 'mudra_combined_fresh_restore_test');
assert.equal(config.DB_USER, 'mudra_test');
assert.equal(config.DB_PASSWORD, 'synthetic-test-only');
const fixturePath = process.env.BFR_UPLOAD_RESTORE_FIXTURE;
assert.ok(fixturePath);

// This private fixture is written by the existing synthetic upload smoke, not by a client.
const fixture = JSON.parse(await readFile(fixturePath, 'utf8')) as {
  session: Parameters<typeof replayUploadCommand>[2];
  input: Parameters<typeof replayUploadCommand>[3];
  receipt: Parameters<typeof replayUploadCommand>[4];
  fenced: unknown;
  documentId: string;
  sharedObject: string;
  fileId: string;
  pendingId: string;
  firstPendingId: string;
  unstartedId: string;
  unrelatedDocument: string;
  themeId: string;
};
const fence = accountDeletionIntentSchema.parse(fixture.fenced);
assert.equal(fixture.session.userId, fence.accountId);
const pool = createPool(databasePoolOptions(config));
const fingerprint = createUploadFingerprinter(Buffer.alloc(32, 7));
const cleanup = createUploadReplayCleanup([
  fingerprint,
  createUploadFingerprinter(Buffer.alloc(32, 6)),
]);
try {
  assert.deepEqual(
    await replayUploadCommand(
      pool,
      fingerprint,
      fixture.session,
      fixture.input,
      fixture.receipt,
      new AbortController().signal,
    ),
    { kind: 'denied' },
  );
  assert.deepEqual(
    await resolveOwnerDraftOriginal(pool, fixture.session, fixture.documentId, fixture.fileId),
    { kind: 'denied' },
  );
  await withAccountTransaction(pool, { userId: fence.accountId }, async (scope) => {
    assert.deepEqual(await cleanup.inspect(scope, fence), {
      hasAttachedDocuments: true,
      hasPendingReservations: true,
      hasScopedReplayRecords: false,
      hasResidualDocumentReplayReferences: true,
    });
    const inventory = await inspectFencedDraftCleanup(scope, fence, fixture.documentId);
    if (inventory.kind !== 'inspected') assert.fail('Expected restored draft inventory');
    assert.deepEqual(inventory.shared, [fixture.sharedObject]);
    assert.equal(inventory.exclusive.length, 1);
    assert.equal(inventory.hasPendingReservation, true);
    assert.equal(inventory.hasReplayReference, true);
    assert.deepEqual(await inspectFencedDraftCleanup(scope, fence, fixture.unrelatedDocument), {
      kind: 'unavailable',
    });
  });
  for (const [reservationId, documentId, expected] of [
    [fixture.unstartedId, null, 'receipt-not-recorded'],
    [fixture.firstPendingId, null, 'provider-settlement-required'],
    [fixture.pendingId, fixture.documentId, 'inconsistent'],
  ] as const) {
    const evidence = await withAccountTransaction(pool, { userId: fence.accountId }, (scope) =>
      inspectFencedUploadReservation(scope, fence, { reservationId, documentId }),
    );
    if (evidence.kind !== 'inspected') assert.fail('Expected restored reservation evidence');
    assert.equal(evidence.expired, true);
    assert.equal(evidence.evidence, expected);
    assert.equal(evidence.hasFileReference, expected === 'inconsistent');
  }
  assert.deepEqual(await readThemes(pool, fixture.session), { kind: 'denied' });
  const themeCleanup = createThemeCleanup([
    createThemeFingerprinter(Buffer.alloc(32, 9)),
    createThemeFingerprinter(Buffer.alloc(32, 8)),
  ]);
  // Exercise both existing domain participants in the actual identity cleanup transaction.
  let readinessCalls = 0;
  const cleanIdentity = createIdentityCleanup(
    pool,
    { readDurableAccountIntent: async () => fence },
    async (scope, intent) => {
      readinessCalls++;
      const blockers = await cleanup.inspect(scope, intent);
      assert.equal(blockers.hasAttachedDocuments, true);
      assert.equal(blockers.hasPendingReservations, true);
      assert.equal(blockers.hasResidualDocumentReplayReferences, true);
      const themes = await sql<{ id: string }>`SELECT id FROM custom_theme
        WHERE BINARY user_id = BINARY ${intent.accountId} AND id = ${fixture.themeId} FOR UPDATE`.execute(
        scope.db,
      );
      assert.equal(themes.rows.length, 1);
      const themesReady = await themeCleanup.ready(scope, intent);
      assert.equal(themesReady, false);
      return themesReady && !Object.values(blockers).some(Boolean);
    },
  );
  assert.equal(await cleanIdentity(fence), 'pending');
  assert.equal(readinessCalls, 1);
  console.info('BFR02_RESTORED_IDENTITY_CLEANUP_BLOCKED_PASS');
  console.info('BFR02_RESTORED_THEME_UPLOAD_JOINT_BLOCKERS_PASS');
  console.info('BFR02_RESTORED_UPLOAD_REFERENCE_AND_REPLAY_DENIAL_PASS');
} finally {
  await pool.promise().end();
}
