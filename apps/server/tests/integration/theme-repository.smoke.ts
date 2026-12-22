import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { getPresetEditableTheme } from '@mudra/design-tokens';
import { sql } from 'kysely';
import { createPool } from 'mysql2';
import { loadConfig } from '../../src/app/config.js';
import { createUploadFingerprinter } from '../../src/domains/documents/upload-idempotency.js';
import { createThemeFingerprinter } from '../../src/domains/themes/theme-idempotency.js';
import { withAccountTransaction } from '../../src/domains/identity/account-authority.js';
import { createIdentityCleanup } from '../../src/domains/identity/deletion-cleanup.js';
import { prepareDeletionFence } from '../../src/domains/identity/deletion-fence.js';
import {
  composeCleanupReadiness,
  inspectAccountUploadCleanupReadiness,
  inspectAccountUploadReplayReadiness,
  type CleanupObligationResult,
} from '../../src/infrastructure/database/account-cleanup-readiness.js';
import { createThemeCleanup } from '../../src/infrastructure/database/theme-cleanup.js';
import { createDatabase, databasePoolOptions } from '../../src/infrastructure/database/database.js';
import { themeMigrationKeys } from '../../src/infrastructure/database/theme-table-ddl.js';
import {
  changeThemePreference,
  createTheme,
  deleteTheme,
  readThemes,
  updateTheme,
} from '../../src/infrastructure/database/theme-repository.js';

assert.equal(process.env.CI, 'true');
const config = loadConfig();
assert.equal(config.DB_HOST, '127.0.0.1');
assert.equal(config.DB_NAME, 'mudra_combined_fresh_test');
assert.equal(config.DB_USER, 'mudra_test');
assert.equal(config.DB_PASSWORD, 'synthetic-test-only');

const db = createDatabase(config);
const pool = createPool(databasePoolOptions(config));
const userId = randomUUID();
const otherId = randomUUID();
const session = { userId, sessionId: randomUUID() };
const other = { userId: otherId, sessionId: randomUUID() };
const themeId = randomUUID();
const tokens = { ...getPresetEditableTheme('Light'), uiFamily: 'system' };

try {
  // Use the registered 23-key development provider, not alternate fixture-only DDL.
  const migrations = await sql<{ name: string }>`SELECT name FROM kysely_migration
    ORDER BY name`.execute(db);
  assert.equal(migrations.rows.length, 23);
  assert.deepEqual(
    migrations.rows.slice(-3).map(({ name }) => name),
    [...themeMigrationKeys, '0023_background_job'],
  );
  for (const identity of [session, other]) {
    await sql`INSERT INTO \`user\` (id,name,email,emailVerified)
      VALUES (${identity.userId},'Synthetic',${identity.userId + '@example.invalid'},1)`.execute(
      db,
    );
    await sql`INSERT INTO session (id,userId,expiresAt,updatedAt,token)
      VALUES (${identity.sessionId},${identity.userId},UTC_TIMESTAMP(3) + INTERVAL 1 DAY,
      UTC_TIMESTAMP(3),${randomUUID()})`.execute(db);
  }
  assert.deepEqual(await readThemes(pool, session), {
    kind: 'authorized',
    value: {
      themes: [],
      preference: { mode: 'PRESET', presetId: 'Light', revision: '0' },
      schemaVersion: 1,
    },
  });
  assert.equal((await sql`SELECT user_id FROM theme_preference`.execute(db)).rows.length, 0);
  // Seed a real row rather than expose a create command before replay coordination.
  await sql`INSERT INTO custom_theme
    (id,user_id,name,name_normalized,base_preset,schema_version,revision,tokens,created_at,updated_at)
    VALUES (${themeId},${userId},'Fixture','fixture','Light',1,1,${JSON.stringify(tokens)},
      UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`.execute(db);
  await assert.rejects(
    changeThemePreference(pool, other, '0', { mode: 'CUSTOM', customThemeId: themeId }),
    /Theme unavailable/,
  );
  await assert.rejects(
    sql`INSERT INTO theme_preference (user_id,mode,custom_theme_id,revision,updated_at)
      VALUES (${otherId},'CUSTOM',${themeId},1,UTC_TIMESTAMP(3))`.execute(db),
  );
  await assert.rejects(
    sql`INSERT INTO theme_preference (user_id,mode,revision,updated_at)
      VALUES (${otherId},'PRESET',1,UTC_TIMESTAMP(3))`.execute(db),
  );
  assert.deepEqual(
    await changeThemePreference(pool, session, '0', { mode: 'CUSTOM', customThemeId: themeId }),
    {
      kind: 'authorized',
      value: { mode: 'CUSTOM', customThemeId: themeId, revision: '1' },
    },
  );
  const attempts = await Promise.allSettled(
    ['First', 'Second'].map((name) =>
      updateTheme(pool, session, themeId, {
        name,
        tokens,
        expectedRevision: '1',
        expectedPreferenceRevision: '1',
        apply: false,
      }),
    ),
  );
  assert.equal(attempts.filter((item) => item.status === 'fulfilled').length, 1);
  assert.equal(attempts.filter((item) => item.status === 'rejected').length, 1);
  const state = await readThemes(pool, session);
  if (state.kind !== 'authorized') assert.fail('Expected authorized snapshot');
  assert.equal(state.value.themes[0]?.revision, '2');
  assert.equal(state.value.preference.revision, '1');
  await assert.rejects(
    updateTheme(pool, other, themeId, {
      name: 'Foreign',
      tokens,
      expectedRevision: '2',
      apply: false,
    }),
    /Theme unavailable/,
  );
  // Shared 0020 ledger exists before this fixture runs. No second replay table.
  const fingerprinter = createThemeFingerprinter(Buffer.alloc(32, 9));
  const key = randomUUID();
  const input = {
    name: 'Replay fixture',
    basePreset: 'Light' as const,
    schemaVersion: 1 as const,
    tokens,
    apply: true,
    expectedPreferenceRevision: '0',
  };
  const creates = await Promise.all(
    [1, 2].map(() => createTheme(pool, other, fingerprinter, key, input)),
  );
  const created = creates[0];
  if (!created || created.kind !== 'authorized') assert.fail('Expected created theme');
  assert.deepEqual(creates[1], created);
  const createdId = created.value.theme.id;
  assert.equal(created.value.preference.revision, '1');
  await assert.rejects(
    createTheme(pool, other, fingerprinter, key, { ...input, name: 'Different' }),
    /Conflicting operation key/,
  );
  const deleteKey = randomUUID();
  const deletion = {
    expectedRevision: '1',
    expectedPreferenceRevision: '1',
    confirmed: true as const,
  };
  await assert.rejects(
    deleteTheme(pool, session, fingerprinter, deleteKey, createdId, deletion),
    /Theme unavailable/,
  );
  const removed = await deleteTheme(pool, other, fingerprinter, deleteKey, createdId, deletion);
  assert.deepEqual(removed, {
    kind: 'authorized',
    value: { mode: 'PRESET', presetId: 'Light', revision: '2' },
  });
  assert.deepEqual(
    await deleteTheme(pool, other, fingerprinter, deleteKey, createdId, deletion),
    removed,
  );
  await assert.rejects(createTheme(pool, other, fingerprinter, key, input), /Theme unavailable/);
  const cap = await Promise.allSettled(
    [1, 2, 3, 4].map((n) =>
      createTheme(pool, other, fingerprinter, randomUUID(), {
        ...input,
        name: 'Capacity ' + n,
        apply: false,
      }),
    ),
  );
  assert.equal(cap.filter((item) => item.status === 'fulfilled').length, 3);
  assert.equal(cap.filter((item) => item.status === 'rejected').length, 1);
  assert.equal(
    (
      await sql`SELECT id FROM idempotency_record WHERE operation = 'theme-create' AND document_id IS NULL`.execute(
        db,
      )
    ).rows.length,
    4,
  );
  console.log('THEME_DB_SHARED_REPLAY_CAP_FALLBACK_PASS');
  // A replay must project the current authorized state rather than cached DTOs.
  assert.deepEqual(await changeThemePreference(pool, other, '2', { mode: 'SYSTEM' }), {
    kind: 'authorized',
    value: { mode: 'SYSTEM', revision: '3' },
  });
  assert.deepEqual(await deleteTheme(pool, other, fingerprinter, deleteKey, createdId, deletion), {
    kind: 'authorized',
    value: { mode: 'SYSTEM', revision: '3' },
  });
  // A still-present expired record must not create a new theme or re-delete.
  const expired = fingerprinter.create(otherId, key, input);
  await sql`UPDATE idempotency_record SET expires_at = UTC_TIMESTAMP(3)
    WHERE scope_digest = UNHEX(${expired.scopeDigest}) AND operation = ${expired.operation}
      AND key_digest = UNHEX(${expired.keyDigest})`.execute(db);
  await assert.rejects(
    createTheme(pool, other, fingerprinter, key, input),
    /Expired operation key/,
  );
  const remaining = await readThemes(pool, other);
  if (remaining.kind !== 'authorized') assert.fail('Expected authorized snapshot');
  assert.equal(remaining.value.themes.length, 3);
  // Verify Unicode normalization and actual MySQL binary normalized-name constraints.
  const unicode = { ...input, name: 'Cafe\u0301', apply: false };
  const unicodeKey = randomUUID();
  const unicodeCreated = await createTheme(pool, session, fingerprinter, unicodeKey, unicode);
  if (unicodeCreated.kind !== 'authorized') assert.fail('Expected Unicode theme');
  assert.equal(unicodeCreated.value.theme.name, unicode.name);
  await assert.rejects(
    createTheme(pool, session, fingerprinter, randomUUID(), { ...unicode, name: 'CAFÉ' }),
    /Theme name already exists/,
  );
  const accent = await createTheme(pool, session, fingerprinter, randomUUID(), {
    ...unicode,
    name: 'Cafe',
  });
  if (accent.kind !== 'authorized') assert.fail('Expected accent-distinct name');
  const emojiName = '🌱'.repeat(40);
  const renamed = await updateTheme(pool, session, accent.value.theme.id, {
    expectedRevision: '1',
    name: emojiName,
    tokens,
    apply: false,
  });
  if (renamed.kind !== 'authorized') assert.fail('Expected supplementary character name');
  assert.equal(renamed.value.theme.name, emojiName);
  await assert.rejects(
    updateTheme(pool, session, accent.value.theme.id, {
      expectedRevision: '2',
      name: '🌱'.repeat(41),
      tokens,
      apply: false,
    }),
    /Invalid theme name/,
  );
  const replayed = await createTheme(pool, session, fingerprinter, unicodeKey, unicode);
  if (replayed.kind !== 'authorized') assert.fail('Expected current replay');
  assert.equal(replayed.value.theme.id, unicodeCreated.value.theme.id);
  assert.deepEqual(replayed.value.preference, state.value.preference);
  console.log('THEME_DB_UNICODE_EXPIRY_CURRENT_REPLAY_PASS');

  // Retained previous-key records must be removed along with current-key records.
  const previousFingerprinter = createThemeFingerprinter(Buffer.alloc(32, 8));
  const oldKey = randomUUID();
  const oldDelete = {
    expectedRevision: '2',
    expectedPreferenceRevision: '1',
    confirmed: true as const,
  };
  const oldReplay = await deleteTheme(
    pool,
    session,
    previousFingerprinter,
    oldKey,
    accent.value.theme.id,
    oldDelete,
  );
  assert.equal(oldReplay.kind, 'authorized');
  assert.throws(() => createThemeCleanup([]), /scope inventory unavailable/);
  const cleanup = createThemeCleanup([fingerprinter, previousFingerprinter]);
  const unrelatedBefore = await readThemes(pool, other);
  const replayRows = async (accountId: string) =>
    (
      await sql`SELECT id FROM idempotency_record
        WHERE scope_digest IN (UNHEX(${fingerprinter.scopeDigest(accountId)}),
          UNHEX(${previousFingerprinter.scopeDigest(accountId)}))
          AND operation IN ('theme-create','theme-delete') ORDER BY id`.execute(db)
    ).rows;
  const targetReplay = await replayRows(userId);
  const unrelatedReplay = await replayRows(otherId);
  assert.equal(targetReplay.length, 3);
  const candidate = {
    kind: 'account-deletion' as const,
    accountId: userId,
    intentId: randomUUID(),
    preparedAt: new Date().toISOString(),
  };
  const transaction = (work: Parameters<typeof withAccountTransaction<void>>[2]) =>
    withAccountTransaction(pool, { userId }, work);
  await assert.rejects(
    transaction((scope) => cleanup.remove(scope, candidate)),
    /Matching account deletion fence required/,
  );
  assert.deepEqual(await replayRows(userId), targetReplay);
  const intent = await prepareDeletionFence(pool, session, async () => true);
  if (!intent) assert.fail('Expected committed deletion fence');
  assert.deepEqual(await readThemes(pool, session), { kind: 'denied' });
  assert.deepEqual(await changeThemePreference(pool, session, '1', { mode: 'SYSTEM' }), {
    kind: 'denied',
  });
  console.log('THEME_DB_ISOLATED_READ_UPDATE_FENCE_PASS');

  await assert.rejects(
    transaction((scope) => cleanup.remove(scope, { ...intent, intentId: randomUUID() })),
    /Matching account deletion fence required/,
  );
  const rollback = new Error('Synthetic cleanup rollback');
  await assert.rejects(
    transaction(async (scope) => {
      assert.equal(await cleanup.ready(scope, intent), false);
      await cleanup.remove(scope, intent);
      assert.equal(await cleanup.ready(scope, intent), true);
      throw rollback;
    }),
    (error) => error === rollback,
  );
  assert.deepEqual(await replayRows(userId), targetReplay);
  await transaction(async (scope) => {
    assert.equal(await cleanup.ready(scope, intent), false);
    // Without theme coverage declared, the unmounted-reference guard stays fail-closed.
    const uploadFingerprint = createUploadFingerprinter(Buffer.alloc(32, 0x55));
    const okObligations = async () => ({
      kind: 'verified' as const,
      unresolvedObjectIds: [] as const,
      unresolvedJobIds: [] as const,
    });
    const unguarded = await inspectAccountUploadCleanupReadiness(
      scope,
      intent,
      [uploadFingerprint],
      {
        cleanupObligations: okObligations,
      },
    );
    assert.deepEqual(unguarded.unmountedReferenceTables, ['custom_theme', 'theme_preference']);
    assert.equal(unguarded.inventoryComplete, false);
    assert.equal(unguarded.uploadReady, false);

    // Composed with actual theme cleanup readiness, remaining theme rows still block readiness.
    const composedReadiness = composeCleanupReadiness([
      cleanup.ready,
      async (s, i) =>
        (
          await inspectAccountUploadCleanupReadiness(s, i, [uploadFingerprint], {
            coveredExternalTables: ['custom_theme', 'theme_preference'],
            cleanupObligations: okObligations,
          })
        ).uploadReady,
    ]);
    assert.equal(await composedReadiness(scope, intent), false);

    await cleanup.remove(scope, intent);
    await cleanup.remove(scope, intent);
    assert.equal(await cleanup.ready(scope, intent), true);
    const cleared = await inspectAccountUploadCleanupReadiness(scope, intent, [uploadFingerprint], {
      coveredExternalTables: ['custom_theme', 'theme_preference'],
      cleanupObligations: okObligations,
    });
    assert.deepEqual(cleared.unmountedReferenceTables, []);
    assert.equal(cleared.inventoryComplete, true);
    assert.equal(cleared.uploadReady, true);
    assert.equal(await composedReadiness(scope, intent), true);
  });
  console.log('THEME_DB_GUARDED_READINESS_COMPOSITION_PASS');
  assert.equal((await replayRows(userId)).length, 0);
  assert.deepEqual(await replayRows(otherId), unrelatedReplay);
  assert.deepEqual(await readThemes(pool, other), unrelatedBefore);
  assert.deepEqual(await readThemes(pool, session), { kind: 'denied' });
  assert.equal(
    (await sql`SELECT id FROM \`user\` WHERE id = ${userId}`.execute(db)).rows.length,
    1,
  );
  console.log('THEME_DB_FENCED_CLEANUP_ROLLBACK_RETAINED_SCOPE_PASS');

  // End-to-end PR #92 createIdentityCleanup + themeCleanup + upload readiness + obligation gate.
  const uploadKey = createUploadFingerprinter(Buffer.alloc(32, 0x55));
  const obligationIds = new Set<string>([randomUUID()]);
  const fullReady = composeCleanupReadiness([
    cleanup.ready,
    async (s, i) =>
      (
        await inspectAccountUploadCleanupReadiness(s, i, [uploadKey], {
          coveredExternalTables: ['custom_theme', 'theme_preference'],
          cleanupObligations: async () => ({
            kind: 'verified',
            unresolvedObjectIds: [...obligationIds].sort(),
            unresolvedJobIds: [],
          }),
        })
      ).uploadReady,
  ]);
  const deleteIdentity = createIdentityCleanup(
    pool,
    { readDurableAccountIntent: async (id) => (id === intent.intentId ? intent : null) },
    fullReady,
  );
  // Outstanding independent obligation blocks final identity deletion even after theme cleanup.
  assert.equal(await deleteIdentity(intent), 'pending');
  assert.equal(
    (await sql`SELECT id FROM \`user\` WHERE id = ${userId}`.execute(db)).rows.length,
    1,
  );
  obligationIds.clear();
  // Once theme rows, replay rows, upload state and obligations are all clear, deletion completes.
  assert.equal(await deleteIdentity(intent), 'identity-rows-removed');
  assert.equal(
    (await sql`SELECT id FROM \`user\` WHERE id = ${userId}`.execute(db)).rows.length,
    0,
  );
  // Unrelated account survives completely intact.
  assert.deepEqual(await readThemes(pool, other), unrelatedBefore);
  assert.deepEqual(await replayRows(otherId), unrelatedReplay);
  console.log('THEME_DB_IDENTITY_DELETION_COMPOSITION_PASS');

  // Post-deletion idempotent replay readiness verification (shared helper, zero bespoke test logic).
  const legacyUploadKey = createUploadFingerprinter(Buffer.alloc(32, 0x44));
  const replayUploadKeys = [uploadKey, legacyUploadKey];
  const okPostObligations = async (): Promise<CleanupObligationResult> => ({
    kind: 'verified',
    unresolvedObjectIds: [],
    unresolvedJobIds: [],
  });
  // Existing unfenced account must still be rejected by inspectAccountUploadReplayReadiness.
  await withAccountTransaction(pool, { userId: otherId }, async (scope) => {
    await assert.rejects(
      inspectAccountUploadReplayReadiness(
        scope,
        { ...intent, accountId: otherId },
        replayUploadKeys,
        {
          coveredExternalTables: ['custom_theme', 'theme_preference'],
          cleanupObligations: okPostObligations,
        },
      ),
      /Matching account deletion fence required/,
    );
  });
  // Mismatched fence intentId must still be rejected for an existing fenced account.
  const mismatchAccount = { userId: randomUUID(), sessionId: randomUUID() };
  await sql`INSERT INTO \`user\` (id,name,email,emailVerified)
    VALUES (${mismatchAccount.userId},'Synthetic',${mismatchAccount.userId + '@example.invalid'},1)`.execute(
    db,
  );
  await sql`INSERT INTO session (id,userId,expiresAt,updatedAt,token)
    VALUES (${mismatchAccount.sessionId},${mismatchAccount.userId},UTC_TIMESTAMP(3) + INTERVAL 1 DAY,
    UTC_TIMESTAMP(3),${randomUUID()})`.execute(db);
  const mismatchFence = await prepareDeletionFence(pool, mismatchAccount, async () => true);
  assert.ok(mismatchFence);
  await withAccountTransaction(pool, { userId: mismatchAccount.userId }, async (scope) => {
    await assert.rejects(
      inspectAccountUploadReplayReadiness(
        scope,
        { ...mismatchFence, intentId: randomUUID() },
        replayUploadKeys,
        {
          coveredExternalTables: ['custom_theme', 'theme_preference'],
          cleanupObligations: okPostObligations,
        },
      ),
      /Matching account deletion fence required/,
    );
  });
  // Strict fenced helper remains fail-closed after user and fence rows are removed.
  await withAccountTransaction(pool, { userId }, async (scope) => {
    await assert.rejects(
      inspectAccountUploadCleanupReadiness(scope, intent, replayUploadKeys, {
        coveredExternalTables: ['custom_theme', 'theme_preference'],
        cleanupObligations: okPostObligations,
      }),
      /Matching account deletion fence required/,
    );
  });
  // Unavailable, mismatched, or malformed independent durable intent authority fails closed before ready().
  let readyInvoked = 0;
  const countingReady = composeCleanupReadiness([
    async (s, i) => {
      readyInvoked++;
      const r = await inspectAccountUploadReplayReadiness(s, i, replayUploadKeys, {
        coveredExternalTables: ['custom_theme', 'theme_preference'],
        cleanupObligations: okPostObligations,
      });
      return r.authorityState === 'post-deletion-absent' && r.uploadReady;
    },
    cleanup.ready,
  ]);
  for (const badLedger of [
    { readDurableAccountIntent: async () => undefined },
    { readDurableAccountIntent: async () => ({ ...intent, accountId: otherId }) },
    {
      readDurableAccountIntent: async () => ({
        ...intent,
        intentId: intent.intentId.toUpperCase(),
      }),
    },
    {
      readDurableAccountIntent: async () => {
        throw new Error('Ledger unavailable');
      },
    },
  ]) {
    const guarded = createIdentityCleanup(pool, badLedger, countingReady);
    assert.equal(await guarded(intent), 'pending');
  }
  assert.equal(readyInvoked, 0);

  // Post-deletion fail-closed checks: omitted coverage, missing/outstanding/unavailable/malformed obligations.
  await withAccountTransaction(pool, { userId }, async (scope) => {
    const unguarded = await inspectAccountUploadReplayReadiness(scope, intent, replayUploadKeys, {
      cleanupObligations: okPostObligations,
    });
    assert.equal(unguarded.authorityState, 'post-deletion-absent');
    assert.deepEqual(unguarded.unmountedReferenceTables, ['custom_theme', 'theme_preference']);
    assert.equal(unguarded.uploadReady, false);

    const missingObligations = await inspectAccountUploadReplayReadiness(
      scope,
      intent,
      replayUploadKeys,
      { coveredExternalTables: ['custom_theme', 'theme_preference'] },
    );
    assert.equal(missingObligations.detachedObligations.status, 'unavailable');
    assert.equal(missingObligations.uploadReady, false);

    const outstanding = await inspectAccountUploadReplayReadiness(scope, intent, replayUploadKeys, {
      coveredExternalTables: ['custom_theme', 'theme_preference'],
      cleanupObligations: async () => ({
        kind: 'verified',
        unresolvedObjectIds: [],
        unresolvedJobIds: [randomUUID()],
      }),
    });
    assert.equal(outstanding.uploadReady, false);

    const unavailable = await inspectAccountUploadReplayReadiness(scope, intent, replayUploadKeys, {
      coveredExternalTables: ['custom_theme', 'theme_preference'],
      cleanupObligations: async () => ({ kind: 'unavailable' }),
    });
    assert.equal(unavailable.detachedObligations.status, 'unavailable');
    assert.equal(unavailable.uploadReady, false);

    const malformed = await inspectAccountUploadReplayReadiness(scope, intent, replayUploadKeys, {
      coveredExternalTables: ['custom_theme', 'theme_preference'],
      cleanupObligations: async () => ({
        kind: 'verified',
        unresolvedObjectIds: [randomUUID().toUpperCase()],
        unresolvedJobIds: [],
      }),
    });
    assert.equal(malformed.detachedObligations.status, 'unavailable');
    assert.equal(malformed.uploadReady, false);
  });

  // Malformed SUCCEEDED job payload blocks post-deletion replay.
  const badJobId = randomUUID();
  await sql`INSERT INTO job
    (id, document_id, type, logical_key, payload, state, run_at, fence, attempt, max_attempts, created_at, updated_at)
    VALUES (${badJobId}, NULL, 'ORIGINAL_SETTLEMENT', ${'bad-replay:' + randomUUID()},
      ${JSON.stringify({ version: 1, intentId: intent.intentId, objectId: 'not-a-uuid' })},
      'SUCCEEDED', UTC_TIMESTAMP(3), 1, 1, 3, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`.execute(db);
  const replayDeleteIdentity = createIdentityCleanup(
    pool,
    { readDurableAccountIntent: async (id) => (id === intent.intentId ? intent : null) },
    countingReady,
  );
  try {
    assert.equal(await replayDeleteIdentity(intent), 'pending');
  } finally {
    await sql`DELETE FROM job WHERE id = ${badJobId}`.execute(db);
  }

  // Residual upload-first replay record keyed by an older rotated key blocks post-deletion replay.
  const residualDocId = randomUUID();
  const residualUploadReplayId = randomUUID();
  const residualUploadScope = legacyUploadKey.scopeDigest(userId, null);
  await sql`INSERT INTO document
    (id, owner_id, title, message, status, revision, resume_step, purge_generation, finalization_generation, last_meaningful_at, created_at, updated_at)
    VALUES (${residualDocId}, NULL, 'Residual', NULL, 'DRAFT', 1, 1, 0, 0, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`.execute(
    db,
  );
  await sql`INSERT INTO idempotency_record
    (id, document_id, scope_digest, operation, key_digest, request_fingerprint, result_ref, created_at, expires_at)
    VALUES (${residualUploadReplayId}, ${residualDocId}, UNHEX(${residualUploadScope}), 'upload-first',
      UNHEX(${'a'.repeat(64)}), UNHEX(${'b'.repeat(64)}),
      ${JSON.stringify({ fileId: randomUUID(), revision: '1', duplicateWarning: false })},
      UTC_TIMESTAMP(3), UTC_TIMESTAMP(3) + INTERVAL 1 DAY)`.execute(db);
  try {
    await withAccountTransaction(pool, { userId }, async (scope) => {
      const residual = await inspectAccountUploadReplayReadiness(scope, intent, replayUploadKeys, {
        coveredExternalTables: ['custom_theme', 'theme_preference'],
        cleanupObligations: okPostObligations,
      });
      assert.equal(residual.authorityState, 'post-deletion-absent');
      assert.equal(residual.uploadBlockers.hasScopedReplayRecords, true);
      assert.equal(residual.uploadReady, false);
    });
    assert.equal(await replayDeleteIdentity(intent), 'pending');
  } finally {
    await sql`DELETE FROM idempotency_record WHERE id = ${residualUploadReplayId}`.execute(db);
    await sql`DELETE FROM document WHERE id = ${residualDocId}`.execute(db);
  }

  // Residual theme replay record keyed by a retained theme key blocks post-deletion replay.
  const residualThemeReplayId = randomUUID();
  const residualThemeScope = fingerprinter.scopeDigest(userId);
  await sql`INSERT INTO idempotency_record
    (id, document_id, scope_digest, operation, key_digest, request_fingerprint, result_ref, created_at, expires_at)
    VALUES (${residualThemeReplayId}, NULL, UNHEX(${residualThemeScope}), 'theme-create',
      UNHEX(${'c'.repeat(64)}), UNHEX(${'d'.repeat(64)}), NULL,
      UTC_TIMESTAMP(3), UTC_TIMESTAMP(3) + INTERVAL 1 DAY)`.execute(db);
  try {
    assert.equal(await replayDeleteIdentity(intent), 'pending');
  } finally {
    await sql`DELETE FROM idempotency_record WHERE id = ${residualThemeReplayId}`.execute(db);
  }

  // Successful repeated deletion after clearing all residuals; unrelated account remains untouched.
  assert.equal(await replayDeleteIdentity(intent), 'identity-rows-removed');
  assert.deepEqual(await readThemes(pool, other), unrelatedBefore);
  assert.deepEqual(await replayRows(otherId), unrelatedReplay);
  assert.equal(
    (await sql`SELECT id FROM \`user\` WHERE id = ${otherId}`.execute(db)).rows.length,
    1,
  );
  assert.equal(
    (await sql`SELECT id FROM session WHERE id = ${other.sessionId}`.execute(db)).rows.length,
    1,
  );
  console.log('THEME_DB_POST_DELETION_REPLAY_READINESS_PASS');

  // Exercise both commit orders through the actual create command and shared fence.
  for (const first of ['fence', 'mutation'] as const) {
    const raceAccount = { userId: randomUUID(), sessionId: randomUUID() };
    const seedId = randomUUID();
    await sql`INSERT INTO \`user\` (id,name,email,emailVerified)
      VALUES (${raceAccount.userId},'Synthetic',${raceAccount.userId + '@example.invalid'},1)`.execute(
      db,
    );
    await sql`INSERT INTO session (id,userId,expiresAt,updatedAt,token)
      VALUES (${raceAccount.sessionId},${raceAccount.userId},UTC_TIMESTAMP(3) + INTERVAL 1 DAY,
      UTC_TIMESTAMP(3),${randomUUID()})`.execute(db);
    await sql`INSERT INTO custom_theme
      (id,user_id,name,name_normalized,base_preset,schema_version,revision,tokens,created_at,updated_at)
      VALUES (${seedId},${raceAccount.userId},'Seed','seed','Light',1,1,${JSON.stringify(tokens)},
        UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`.execute(db);
    const raceKey = randomUUID();
    const raceInput = { ...input, name: 'Racing theme' };
    const digests = fingerprinter.create(raceAccount.userId, raceKey, raceInput);
    const mutate = () => createTheme(pool, raceAccount, fingerprinter, raceKey, raceInput);
    const verifyState = async (database = db) => {
      const themes =
        await sql`SELECT id FROM custom_theme WHERE user_id = ${raceAccount.userId}`.execute(
          database,
        );
      const preferences = await sql`SELECT custom_theme_id FROM theme_preference
        WHERE user_id = ${raceAccount.userId} AND mode = 'CUSTOM' AND revision = 1`.execute(
        database,
      );
      const replay = await sql`SELECT id FROM idempotency_record
        WHERE scope_digest = UNHEX(${digests.scopeDigest}) AND operation = ${digests.operation}
        AND key_digest = UNHEX(${digests.keyDigest}) AND document_id IS NULL`.execute(database);
      const committed = first === 'mutation';
      assert.equal(themes.rows.length, committed ? 2 : 1);
      assert.equal(preferences.rows.length, committed ? 1 : 0);
      assert.equal(replay.rows.length, committed ? 1 : 0);
    };

    if (first === 'fence') {
      const entered = Promise.withResolvers<void>();
      const resume = Promise.withResolvers<void>();
      const fence = prepareDeletionFence(pool, raceAccount, async ({ db: pinnedDb }) => {
        await verifyState(pinnedDb);
        entered.resolve();
        await resume.promise;
        return true;
      });
      try {
        await Promise.race([entered.promise, fence.then(() => assert.fail('Expected held fence'))]);
        const mutation = mutate();
        resume.resolve();
        const [fenced, result] = await Promise.all([fence, mutation]);
        assert.ok(fenced);
        assert.deepEqual(result, { kind: 'denied' });
      } finally {
        resume.resolve();
        await fence;
      }
    } else {
      // Hold a real theme row so the create command retains account authority
      // before the deletion attempt can acquire that same account lock.
      const blocker = await pool.promise().getConnection();
      try {
        await blocker.beginTransaction();
        await blocker.execute('SELECT id FROM custom_theme WHERE id = ? FOR UPDATE', [seedId]);
        const mutation = mutate();
        const lockName = createHash('sha256')
          .update('mudra-identity-recovery:' + raceAccount.userId)
          .digest('hex');
        const waitForAuthority = async () => {
          for (let attempt = 0; attempt < 80; attempt++) {
            const observed = await sql<{
              holder: number | null;
            }>`SELECT IS_USED_LOCK(${lockName}) AS holder`.execute(db);
            if (observed.rows[0]?.holder != null) return;
            await delay(25);
          }
          assert.fail('Theme mutation did not acquire account authority');
        };
        await Promise.race([
          waitForAuthority(),
          mutation.then(() => assert.fail('Expected held mutation')),
        ]);
        const fence = prepareDeletionFence(pool, raceAccount, async ({ db: pinnedDb }) => {
          await verifyState(pinnedDb);
          return true;
        });
        await blocker.rollback();
        const [result, fenced] = await Promise.all([mutation, fence]);
        assert.equal(result.kind, 'authorized');
        assert.ok(fenced);
      } finally {
        await blocker.rollback();
        blocker.release();
      }
    }
    await verifyState();
    assert.deepEqual(await mutate(), { kind: 'denied' });
    assert.deepEqual(await readThemes(pool, raceAccount), { kind: 'denied' });
  }
  console.log('THEME_DB_BOTH_FENCE_COMMIT_ORDERS_PASS');
} finally {
  await db.destroy();
  await new Promise<void>((resolve, reject) => {
    pool.end((error) => (error ? reject(error) : resolve()));
  });
}
