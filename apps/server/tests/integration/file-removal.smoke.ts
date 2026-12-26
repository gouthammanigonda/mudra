import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { request as httpRequest } from 'node:http';
import { sql } from 'kysely';
import { createPool } from 'mysql2';
import { createIdentityCleanup } from '../../src/domains/identity/deletion-cleanup.js';
import { createThemeCleanup } from '../../src/infrastructure/database/theme-cleanup.js';
import { createThemeFingerprinter } from '../../src/domains/themes/theme-idempotency.js';
import {
  detachFencedRecipientBindings,
  draftAccountCleanupReady,
  draftCleanupTables,
  removeFencedDraftConfiguration,
} from '../../src/infrastructure/database/draft-account-cleanup.js';
import {
  composeCleanupReadiness,
  inspectAccountUploadCleanupReadiness,
  inspectAccountUploadReplayReadiness,
} from '../../src/infrastructure/database/account-cleanup-readiness.js';
import { createUploadFingerprinter } from '../../src/domains/documents/upload-idempotency.js';
import { withAccountTransaction } from '../../src/domains/identity/account-authority.js';
import { loadConfig } from '../../src/app/config.js';
import { createDraftComposition } from '../../src/app/draft-router.js';
import { draftMaxBytes, type DraftUpdate } from '../../src/domains/documents/draft.js';
import { documentDraft, writeDraft } from '../../src/infrastructure/database/draft-command.js';
import { createApp } from '../../src/app/createApp.js';
import { createFileRemovalComposition } from '../../src/app/file-removal-router.js';
import { withAccountAuthority } from '../../src/domains/identity/account-authority.js';
import { createAccountCsrf } from '../../src/domains/identity/account-csrf.js';
import { prepareDeletionFence } from '../../src/domains/identity/deletion-fence.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createDatabase, databasePoolOptions } from '../../src/infrastructure/database/database.js';
import {
  reorderDocumentFiles,
  writeFileOrder,
} from '../../src/infrastructure/database/file-order-command.js';
import {
  removeDocumentFile,
  writeFileRemoval,
} from '../../src/infrastructure/database/file-removal-command.js';

assert.equal(process.env.CI, 'true');
const config = loadConfig();
assert.equal(config.DB_HOST, '127.0.0.1');
const draftCandidate = config.DB_NAME === 'mudra_draft_candidate_test';
assert.ok(draftCandidate || config.DB_NAME === 'mudra_combined_fresh_test');
assert.equal(config.DB_USER, 'mudra_test');
assert.equal(config.DB_PASSWORD, 'synthetic-test-only');
const db = createDatabase(config);
const pool = createPool(databasePoolOptions(config));

async function account(verified = true) {
  const session = { userId: randomUUID(), sessionId: randomUUID() };
  await sql`INSERT INTO \`user\` (id,name,email,emailVerified)
    VALUES (${session.userId},'Synthetic',${session.userId + '@example.invalid'},${verified ? 1 : 0})`.execute(
    db,
  );
  await sql`INSERT INTO session (id,userId,expiresAt,updatedAt,token)
    VALUES (${session.sessionId},${session.userId},UTC_TIMESTAMP(3) + INTERVAL 1 DAY,
      UTC_TIMESTAMP(3),${randomUUID()})`.execute(db);
  return session;
}

async function createObject(bytes = 120) {
  const objectId = randomUUID();
  await sql`INSERT INTO storage_object
    (id,object_key,kind,state,byte_size,sha256,content_type,created_at,verified_at)
    VALUES (${objectId},${'v1/original/' + objectId},'ORIGINAL','VERIFIED',${bytes},
      UNHEX(${'cd'.repeat(32)}),'application/pdf',UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`.execute(db);
  return objectId;
}

async function attachFile(documentId: string, objectId: string, position: number, pageCount = 1) {
  const fileId = randomUUID();
  await sql`INSERT INTO document_file
    (id,document_id,object_id,filename,position,page_count,created_at)
    VALUES (${fileId},${documentId},${objectId},'synthetic.pdf',${position},${pageCount},
      UTC_TIMESTAMP(3))`.execute(db);
  for (let index = 0; index < pageCount; index += 1) {
    await sql`INSERT INTO document_page
      (id,document_id,file_id,source_page_index,media_x,media_y,media_width,media_height,
        crop_x,crop_y,crop_width,crop_height,rotation,user_unit)
      VALUES (${randomUUID()},${documentId},${fileId},${index},0,0,200,300,0,0,200,300,0,1)`.execute(
      db,
    );
  }
  return fileId;
}

async function createDraft(ownerId: string, objects: readonly string[]) {
  const documentId = randomUUID();
  await sql`INSERT INTO document
    (id,owner_id,status,revision,resume_step,purge_generation,finalization_generation,
      last_meaningful_at,created_at,updated_at,retention_config_revision,retention_days,purge_at)
    VALUES (${documentId},${ownerId},'DRAFT',5,1,0,0,UTC_TIMESTAMP(3) - INTERVAL 2 DAY,
      UTC_TIMESTAMP(3) - INTERVAL 2 DAY,UTC_TIMESTAMP(3) - INTERVAL 2 DAY,2,30,
      UTC_TIMESTAMP(3) + INTERVAL 28 DAY)`.execute(db);
  const fileIds: string[] = [];
  for (const [position, objectId] of objects.entries()) {
    fileIds.push(await attachFile(documentId, objectId, position, position === 0 ? 2 : 1));
  }
  return { documentId, fileIds };
}

async function snapshot(documentId: string) {
  const files = await sql<{ id: string; position: number; object_id: string }>`
    SELECT id, position, object_id FROM document_file
    WHERE document_id = ${documentId} ORDER BY position`.execute(db);
  const pages = await sql<{ id: string; file_id: string; source_page_index: number }>`
    SELECT id, file_id, source_page_index FROM document_page
    WHERE document_id = ${documentId} ORDER BY id`.execute(db);
  const document = await sql<{ revision: string; anchored: number }>`SELECT
    CAST(revision AS CHAR) AS revision, updated_at, last_meaningful_at, purge_at,
    purge_at = DATE_ADD(last_meaningful_at, INTERVAL 30 DAY) AS anchored
    FROM document WHERE id = ${documentId}`.execute(db);
  return { files: files.rows, pages: pages.rows, document: document.rows[0] };
}

async function objectState(objectId: string) {
  const rows = await sql<{ state: string; scheduled: number }>`
    SELECT state, delete_after IS NOT NULL AS scheduled
    FROM storage_object WHERE id = ${objectId}`.execute(db);
  return rows.rows[0];
}

async function draftTransactionCases() {
  const owner = await account();
  const foreign = await account();
  const doc = await createDraft(owner.userId, [
    await createObject(),
    await createObject(),
    await createObject(),
  ]);
  const other = await createDraft(foreign.userId, [await createObject()]);
  const read = async () => {
    const result = await documentDraft(pool, owner, doc.documentId);
    if (result.kind !== 'written') assert.fail('Draft not available');
    return result.draft;
  };
  const initial = await read();
  const pageA = initial.files[0]!.pages[0]!.id;
  const pageB = initial.files[1]!.pages[0]!.id;
  const recipients: DraftUpdate['recipients'] = Array.from({ length: 3 }, (_, index) => ({
    id: randomUUID(),
    name: 'Synthetic signer',
    email: `draft-${index}@example.invalid`,
    role: 'SIGNER',
    slot: index + 1,
  }));
  const group = { id: randomUUID(), recipientId: recipients[2]!.id, label: null, required: true };
  const field = (recipientId: string, pageId: string): DraftUpdate['fields'][number] => ({
    id: randomUUID(),
    recipientId,
    pageId,
    radioGroupId: null,
    type: 'TEXT',
    rect: { x: '0.000000', y: '0.000000', width: '12.000000', height: '8.000000' },
    required: true,
    label: null,
    properties: {},
  });
  const radio = {
    ...field(group.recipientId, pageB),
    type: 'RADIO' as const,
    radioGroupId: group.id,
  };
  const onA = {
    ...field(group.recipientId, pageA),
    type: 'RADIO' as const,
    radioGroupId: group.id,
  };
  const input: DraftUpdate = {
    title: 'Draft',
    message: null,
    resumeStep: 3,
    expectedRevision: '5',
    recipients,
    radioGroups: [group],
    fields: [field(recipients[0]!.id, pageA), field(recipients[1]!.id, pageB), onA, radio],
  };
  assert.equal((await documentDraft(pool, foreign, doc.documentId, input)).kind, 'denied');
  const foreignDraft = await documentDraft(pool, foreign, other.documentId);
  if (foreignDraft.kind !== 'written') assert.fail('Expected other draft');
  assert.equal(
    (
      await documentDraft(pool, owner, doc.documentId, {
        ...input,
        fields: [field(group.recipientId, foreignDraft.draft.files[0]!.pages[0]!.id)],
      })
    ).kind,
    'invalid-request',
  );
  const saved = await documentDraft(pool, owner, doc.documentId, input);
  if (saved.kind !== 'written') assert.fail('Expected saved draft');
  assert.equal(saved.draft.revision, '6');
  assert.deepEqual(saved.draft.files, initial.files);
  assert.deepEqual(
    await documentDraft(pool, owner, doc.documentId, { ...input, expectedRevision: '6' }),
    saved,
  );
  assert.deepEqual(await documentDraft(pool, owner, doc.documentId, input), {
    kind: 'revision-conflict',
    currentRevision: '6',
  });
  const cleanup = {
    ...input,
    expectedRevision: '6',
    recipients: [{ ...recipients[0]!, role: 'VIEWER' as const }, recipients[2]!],
  };
  const rollback = new Error('draft rollback');
  await assert.rejects(
    withAccountAuthority(pool, { userId: owner.userId, session: owner }, async (scope) => {
      assert.equal((await writeDraft(scope, owner, doc.documentId, cleanup)).kind, 'written');
      throw rollback;
    }),
    (error: unknown) => error === rollback,
  );
  assert.deepEqual(await read(), saved.draft);
  assert.equal((await documentDraft(pool, owner, doc.documentId, cleanup)).kind, 'written');
  assert.deepEqual((await read()).fields.map(({ id }) => id).sort(), [radio.id, onA.id].sort());

  // Hold the winner's transaction open while the competing operation starts.
  for (const kind of ['reorder', 'remove', 'autosave'] as const) {
    for (const saveFirst of [true, false]) {
      const race = await createDraft(owner.userId, [await createObject(), await createObject()]);
      const update = { ...input, recipients: [], radioGroups: [], fields: [] };
      const order = {
        documentId: race.documentId,
        expectedRevision: '5',
        fileIds: [...race.fileIds].reverse(),
      };
      const remove = {
        documentId: race.documentId,
        expectedRevision: '5',
        fileId: race.fileIds[0]!,
      };
      const competitor = { ...update, title: 'Competing save' };
      const external = () =>
        kind === 'reorder'
          ? reorderDocumentFiles(pool, owner, order)
          : kind === 'remove'
            ? removeDocumentFile(pool, owner, remove)
            : documentDraft(pool, owner, race.documentId, competitor);
      const loser = await withAccountAuthority(
        pool,
        { userId: owner.userId, session: owner },
        async (scope) => {
          const won = saveFirst
            ? await writeDraft(scope, owner, race.documentId, update)
            : kind === 'reorder'
              ? await writeFileOrder(scope, owner, order)
              : kind === 'remove'
                ? await writeFileRemoval(scope, owner, remove)
                : await writeDraft(scope, owner, race.documentId, competitor);
          assert.equal(won.kind, !saveFirst && kind === 'reorder' ? 'ordered' : 'written');
          return {
            pending: saveFirst ? external() : documentDraft(pool, owner, race.documentId, update),
          };
        },
      );
      assert.equal(loser.kind, 'authorized');
      if (loser.kind !== 'authorized') assert.fail('Expected competing command');
      assert.deepEqual(await loser.value.pending, {
        kind: 'revision-conflict',
        currentRevision: '6',
      });
    }
  }
  assert.equal(
    (
      await removeDocumentFile(pool, owner, {
        documentId: doc.documentId,
        fileId: doc.fileIds[0]!,
        expectedRevision: '7',
      })
    ).kind,
    'written',
  );
  const after = await read();
  assert.deepEqual(after.fields, [radio]);
  assert.deepEqual(
    after.files.flatMap(({ pages }) => pages.map(({ id }) => id)),
    initial.files.slice(1).flatMap(({ pages }) => pages.map(({ id }) => id)),
  );
  assert.deepEqual(after.radioGroups, [group]);
  const fence = await prepareDeletionFence(pool, owner, async () => true);
  assert.ok(fence);
  const readiness = await withAccountTransaction(pool, { userId: owner.userId }, (scope) =>
    inspectAccountUploadCleanupReadiness(scope, fence, [
      createUploadFingerprinter(Buffer.alloc(32, 7)),
    ]),
  );
  assert.equal(readiness.uploadReady, false);
  for (const name of ['recipient', 'field', 'radio_group'])
    assert.ok(readiness.unmountedReferenceTables.includes(name));
  console.info('WP0404_ACCOUNT_CLEANUP_REMAINS_FENCED_PASS');
  assert.equal((await documentDraft(pool, owner, doc.documentId)).kind, 'denied');
  assert.equal((await documentDraft(pool, owner, doc.documentId, cleanup)).kind, 'denied');
  console.info('WP0404_DRAFT_TRANSACTION_AND_BOTH_ORDER_RACES_PASS');

  const ownedBefore = await snapshot(doc.documentId);
  await assert.rejects(sql`DELETE FROM document_page WHERE id=${pageB}`.execute(db), {
    code: 'ER_ROW_IS_REFERENCED_2',
  });
  await assert.rejects(
    withAccountTransaction(pool, { userId: owner.userId }, async (scope) => {
      assert.equal(await removeFencedDraftConfiguration(scope, fence, doc.documentId), 'cleared');
      throw rollback;
    }),
    (error: unknown) => error === rollback,
  );
  assert.equal((await sql`SELECT id FROM field WHERE id=${radio.id}`.execute(db)).rows.length, 1);
  await withAccountTransaction(pool, { userId: owner.userId }, async (scope) => {
    assert.equal(
      await removeFencedDraftConfiguration(scope, fence, other.documentId),
      'unavailable',
    );
    assert.equal(await removeFencedDraftConfiguration(scope, fence, doc.documentId), 'cleared');
    assert.equal(await removeFencedDraftConfiguration(scope, fence, doc.documentId), 'cleared');
    assert.equal(await draftAccountCleanupReady(scope, fence), true);
  });
  for (const table of draftCleanupTables) {
    assert.equal(
      (
        await sql`SELECT id FROM ${sql.table(table)} WHERE document_id=${doc.documentId}`.execute(
          db,
        )
      ).rows.length,
      0,
    );
  }
  assert.deepEqual(await snapshot(doc.documentId), ownedBefore);
  console.info('WP0404_OWNED_DRAFT_CONFIGURATION_CLEANUP_PASS');

  const linked = await account();
  const retained = await createDraft(foreign.userId, [await createObject()]);
  const retainedDraft = await documentDraft(pool, foreign, retained.documentId);
  if (retainedDraft.kind !== 'written') assert.fail('Expected retained fixture draft');
  const retainedPage = retainedDraft.draft.files[0]!.pages[0]!.id;
  const alternate = { ...recipients[0]!, id: randomUUID() };
  const affected = { ...recipients[1]!, id: randomUUID() };
  const retainedGroup = { ...group, id: randomUUID(), recipientId: affected.id };
  const retainedFields = [
    {
      ...radio,
      id: randomUUID(),
      recipientId: affected.id,
      pageId: retainedPage,
      radioGroupId: retainedGroup.id,
    },
    field(alternate.id, retainedPage),
  ];
  assert.equal(
    (
      await documentDraft(pool, foreign, retained.documentId, {
        ...input,
        recipients: [alternate, affected],
        radioGroups: [retainedGroup],
        fields: retainedFields,
      })
    ).kind,
    'written',
  );
  await sql`UPDATE recipient SET linked_user_id=${linked.userId},account_binding_state='LINKED',
    progress='SIGNED',signed_at=UTC_TIMESTAMP(3) WHERE id=${affected.id}`.execute(db);
  await sql`UPDATE document SET status='AWAITING',activated_at=UTC_TIMESTAMP(3) WHERE id=${retained.documentId}`.execute(
    db,
  );
  const binding = () =>
    sql<{
      linked_user_id: string | null;
      account_binding_state: string;
      progress: string;
      signed_at: Date | null;
    }>`
    SELECT linked_user_id,account_binding_state,progress,signed_at FROM recipient WHERE id=${affected.id}`.execute(
      db,
    );
  const prior = (await binding()).rows[0]!;
  const retainedBefore = await snapshot(retained.documentId);
  const racingDraft = await createDraft(foreign.userId, [await createObject()]);
  const racingRecipient = { ...affected, id: randomUUID() };
  const racingInput = { ...input, recipients: [racingRecipient], radioGroups: [], fields: [] };
  assert.equal(
    (await documentDraft(pool, foreign, racingDraft.documentId, racingInput)).kind,
    'written',
  );
  await sql`UPDATE recipient SET linked_user_id=${linked.userId},account_binding_state='LINKED'
    WHERE id=${racingRecipient.id}`.execute(db);
  const linkedFence = await prepareDeletionFence(pool, linked, async () => true);
  assert.ok(linkedFence);
  const theme = createThemeCleanup([createThemeFingerprinter(Buffer.alloc(32, 8))]);
  const clean = createIdentityCleanup(
    pool,
    {
      async readDurableAccountIntent() {
        return linkedFence;
      },
    },
    composeCleanupReadiness([
      draftAccountCleanupReady,
      theme.ready,
      async (scope, intent) =>
        (
          await inspectAccountUploadReplayReadiness(
            scope,
            intent,
            [createUploadFingerprinter(Buffer.alloc(32, 7))],
            {
              coveredExternalTables: [...draftCleanupTables, 'custom_theme', 'theme_preference'],
              async cleanupObligations() {
                return { kind: 'verified', unresolvedObjectIds: [], unresolvedJobIds: [] };
              },
            },
          )
        ).uploadReady,
    ]),
  );
  assert.equal(await clean(linkedFence), 'pending');
  await assert.rejects(
    withAccountTransaction(pool, { userId: linked.userId }, async (scope) => {
      await detachFencedRecipientBindings(scope, linkedFence);
      throw rollback;
    }),
    (error: unknown) => error === rollback,
  );
  assert.deepEqual((await binding()).rows, [prior]);
  const racing = await withAccountTransaction(pool, { userId: linked.userId }, async (scope) => {
    await detachFencedRecipientBindings(scope, linkedFence);
    await detachFencedRecipientBindings(scope, linkedFence);
    return {
      pending: documentDraft(pool, foreign, racingDraft.documentId, {
        ...racingInput,
        expectedRevision: '6',
        title: 'Saved concurrently',
      }),
    };
  });
  assert.equal((await racing.pending).kind, 'written');
  assert.deepEqual(
    (
      await sql`SELECT linked_user_id,account_binding_state FROM recipient
    WHERE id=${racingRecipient.id}`.execute(db)
    ).rows,
    [{ linked_user_id: null, account_binding_state: 'DETACHED' }],
  );
  assert.equal(await clean(linkedFence), 'identity-rows-removed');
  assert.equal(await clean(linkedFence), 'identity-rows-removed');
  assert.deepEqual((await binding()).rows, [
    { ...prior, linked_user_id: null, account_binding_state: 'DETACHED' },
  ]);
  assert.deepEqual(await snapshot(retained.documentId), retainedBefore);
  assert.deepEqual(
    (
      await sql<{
        id: string;
      }>`SELECT id FROM field WHERE document_id=${retained.documentId} ORDER BY id`.execute(db)
    ).rows.map(({ id }) => id),
    retainedFields.map(({ id }) => id).sort(),
  );
  assert.equal(
    (await sql`SELECT id FROM radio_group WHERE id=${retainedGroup.id}`.execute(db)).rows.length,
    1,
  );
  assert.equal(
    (
      await sql`SELECT id FROM recipient WHERE id=${alternate.id} AND account_binding_state='NEVER_LINKED'`.execute(
        db,
      )
    ).rows.length,
    1,
  );
  console.info('WP0404_LINKED_RECIPIENT_IDENTITY_CLEANUP_PASS');
}

try {
  if (draftCandidate) await draftTransactionCases();
  const owner = await account();
  const stranger = await account();
  const unverified = await account(false);

  const uniqueObj = await createObject(120);
  const sharedDocObj = await createObject(150);
  const otherObj = await createObject(180);
  const draft = await createDraft(owner.userId, [uniqueObj, sharedDocObj, otherObj]);
  const strangerDraft = await createDraft(stranger.userId, [sharedDocObj, await createObject(90)]);
  const unverifiedDraft = await createDraft(unverified.userId, [
    await createObject(90),
    await createObject(90),
  ]);
  const before = await snapshot(draft.documentId);

  // Authorization and scope denials leave state untouched.
  assert.deepEqual(
    await removeDocumentFile(pool, stranger, {
      documentId: draft.documentId,
      fileId: draft.fileIds[0]!,
      expectedRevision: '5',
    }),
    { kind: 'denied' },
  );
  assert.deepEqual(
    await removeDocumentFile(pool, unverified, {
      documentId: unverifiedDraft.documentId,
      fileId: unverifiedDraft.fileIds[0]!,
      expectedRevision: '5',
    }),
    { kind: 'denied' },
  );
  assert.deepEqual(
    await removeDocumentFile(
      pool,
      { ...owner, sessionId: randomUUID() },
      {
        documentId: draft.documentId,
        fileId: draft.fileIds[0]!,
        expectedRevision: '5',
      },
    ),
    { kind: 'denied' },
  );
  assert.deepEqual(
    await removeDocumentFile(pool, owner, {
      documentId: draft.documentId,
      fileId: strangerDraft.fileIds[0]!,
      expectedRevision: '5',
    }),
    { kind: 'denied' },
  );
  assert.deepEqual(await snapshot(draft.documentId), before);

  // Rollback restores rows, positions, document revision and storage_object.delete_after.
  const rollbackError = new Error('Synthetic rollback after removal write');
  await assert.rejects(
    withAccountAuthority(pool, { userId: owner.userId, session: owner }, async (scope) => {
      const outcome = await writeFileRemoval(scope, owner, {
        documentId: draft.documentId,
        fileId: draft.fileIds[0]!,
        expectedRevision: '5',
      });
      assert.equal(outcome.kind, 'written');
      throw rollbackError;
    }),
    (error: unknown) => error === rollbackError,
  );
  assert.deepEqual(await snapshot(draft.documentId), before);
  assert.deepEqual(await objectState(uniqueObj), { state: 'VERIFIED', scheduled: 0 });

  // Removing an unreferenced object compacts positions and schedules delete_after while keeping VERIFIED.
  const removedUnique = await removeDocumentFile(pool, owner, {
    documentId: draft.documentId,
    fileId: draft.fileIds[0]!,
    expectedRevision: '5',
  });
  assert.equal(removedUnique.kind, 'written');
  if (removedUnique.kind !== 'written') throw new Error('Expected written outcome');
  assert.equal(removedUnique.revision, '6');
  assert.equal(removedUnique.objectDisposition, 'scheduled-unreferenced');
  assert.deepEqual(await objectState(uniqueObj), { state: 'VERIFIED', scheduled: 1 });
  const afterUnique = await snapshot(draft.documentId);
  assert.deepEqual(
    afterUnique.files.map((row) => [row.id, row.position]),
    [
      [draft.fileIds[1]!, 0],
      [draft.fileIds[2]!, 1],
    ],
  );
  assert.equal(afterUnique.document?.revision, '6');
  assert.equal(afterUnique.document?.anchored, 1);
  assert.equal(afterUnique.pages.length, 2);

  // Stale revision conflict returns currentRevision.
  assert.deepEqual(
    await removeDocumentFile(pool, owner, {
      documentId: draft.documentId,
      fileId: draft.fileIds[1]!,
      expectedRevision: '5',
    }),
    { kind: 'revision-conflict', currentRevision: '6' },
  );

  // Joint concurrent removal vs reorder on the same revision: exactly one winner.
  const joint = await Promise.all([
    removeDocumentFile(pool, owner, {
      documentId: draft.documentId,
      fileId: draft.fileIds[1]!,
      expectedRevision: '6',
    }),
    reorderDocumentFiles(pool, owner, {
      documentId: draft.documentId,
      expectedRevision: '6',
      fileIds: [draft.fileIds[2]!, draft.fileIds[1]!],
    }),
  ]);
  assert.deepEqual(
    joint.map((outcome) => (outcome.kind === 'revision-conflict' ? 'conflict' : 'winner')).sort(),
    ['conflict', 'winner'],
  );
  const afterJoint = await snapshot(draft.documentId);
  assert.equal(afterJoint.document?.revision, '7');
  assert.deepEqual(
    afterJoint.files.map((row) => row.position),
    afterJoint.files.map((_row, index) => index),
  );

  // Removing a file whose object is shared by another document retains the object unscheduled.
  if (afterJoint.files.some((row) => row.id === draft.fileIds[1]!)) {
    const removedShared = await removeDocumentFile(pool, owner, {
      documentId: draft.documentId,
      fileId: draft.fileIds[1]!,
      expectedRevision: '7',
    });
    assert.equal(removedShared.kind, 'written');
    if (removedShared.kind === 'written') {
      assert.equal(removedShared.objectDisposition, 'retained-referenced');
    }
    assert.deepEqual(await objectState(sharedDocObj), { state: 'VERIFIED', scheduled: 0 });
    // Last-file removal is rejected to prevent empty drafts.
    assert.deepEqual(
      await removeDocumentFile(pool, owner, {
        documentId: draft.documentId,
        fileId: draft.fileIds[2]!,
        expectedRevision: '8',
      }),
      { kind: 'invalid-state' },
    );
  } else {
    assert.deepEqual(await objectState(sharedDocObj), { state: 'VERIFIED', scheduled: 0 });
    // Last-file removal is rejected to prevent empty drafts.
    assert.deepEqual(
      await removeDocumentFile(pool, owner, {
        documentId: draft.documentId,
        fileId: draft.fileIds[2]!,
        expectedRevision: '7',
      }),
      { kind: 'invalid-state' },
    );
  }

  // Pending upload_reservation referencing an object also prevents delete_after scheduling.
  const reservedObj = await createObject(200);
  const resOwner = await account();
  const resDraft = await createDraft(resOwner.userId, [reservedObj, await createObject(100)]);
  await sql`INSERT INTO upload_reservation
    (id,owner_id,document_id,object_id,reserved_bytes,state,config_revision,limits_schema_version,
      limits_json,expires_at,created_at,updated_at)
    VALUES (${randomUUID()},${resOwner.userId},${resDraft.documentId},${reservedObj},200,'RESERVED',
      2,1,${JSON.stringify({ maxPdfBytesPerRequest: 25000000, maxPdfFilesPerRequest: 10, maxPdfPagesPerRequest: 50, maxRecipientsPerRequest: 10, maxUploadedMarkBytes: 5000000 })},
      UTC_TIMESTAMP(3) + INTERVAL 1 HOUR,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`.execute(db);
  const removedReservedRef = await removeDocumentFile(pool, resOwner, {
    documentId: resDraft.documentId,
    fileId: resDraft.fileIds[0]!,
    expectedRevision: '5',
  });
  assert.equal(removedReservedRef.kind, 'written');
  if (removedReservedRef.kind === 'written') {
    assert.equal(removedReservedRef.objectDisposition, 'retained-referenced');
  }
  assert.deepEqual(await objectState(reservedObj), { state: 'VERIFIED', scheduled: 0 });

  // Concurrent cross-account removal of two files sharing the same object exercises retry safety.
  const crossObj = await createObject(220);
  const ownerA = await account();
  const ownerB = await account();
  const draftA = await createDraft(ownerA.userId, [crossObj, await createObject(110)]);
  const draftB = await createDraft(ownerB.userId, [crossObj, await createObject(110)]);
  const crossOutcomes = await Promise.all([
    removeDocumentFile(pool, ownerA, {
      documentId: draftA.documentId,
      fileId: draftA.fileIds[0]!,
      expectedRevision: '5',
    }),
    removeDocumentFile(pool, ownerB, {
      documentId: draftB.documentId,
      fileId: draftB.fileIds[0]!,
      expectedRevision: '5',
    }),
  ]);
  assert.deepEqual(
    crossOutcomes.map((outcome) => outcome.kind),
    ['written', 'written'],
  );
  assert.deepEqual(await objectState(crossObj), { state: 'VERIFIED', scheduled: 1 });

  // Deletion fence and invalid lifecycle states deny writes.
  const fenceOwner = await account();
  const fencedDraft = await createDraft(fenceOwner.userId, [
    await createObject(100),
    await createObject(100),
  ]);
  const fencedBefore = await snapshot(fencedDraft.documentId);
  assert.ok(await prepareDeletionFence(pool, fenceOwner, async () => true));
  assert.deepEqual(
    await removeDocumentFile(pool, fenceOwner, {
      documentId: fencedDraft.documentId,
      fileId: fencedDraft.fileIds[0]!,
      expectedRevision: '5',
    }),
    { kind: 'denied' },
  );
  assert.deepEqual(await snapshot(fencedDraft.documentId), fencedBefore);

  const stateOwner = await account();
  const stateDraft = await createDraft(stateOwner.userId, [
    await createObject(100),
    await createObject(100),
  ]);
  await sql`UPDATE document SET status = 'AWAITING', activated_at = UTC_TIMESTAMP(3)
    WHERE id = ${stateDraft.documentId}`.execute(db);
  assert.deepEqual(
    await removeDocumentFile(pool, stateOwner, {
      documentId: stateDraft.documentId,
      fileId: stateDraft.fileIds[0]!,
      expectedRevision: '5',
    }),
    { kind: 'invalid-state' },
  );
  await sql`UPDATE document SET status = 'DRAFT', activated_at = NULL, purge_at = UTC_TIMESTAMP(3)
    WHERE id = ${stateDraft.documentId}`.execute(db);
  assert.deepEqual(
    await removeDocumentFile(pool, stateOwner, {
      documentId: stateDraft.documentId,
      fileId: stateDraft.fileIds[0]!,
      expectedRevision: '5',
    }),
    { kind: 'invalid-state' },
  );
  console.info('WP0403_FILE_REMOVAL_TRANSACTION_PASS');

  // HTTP tests with real Better Auth + account CSRF + drain lifecycle.
  const origin = 'https://mudra.example.invalid';
  const database = pool.promise();
  const auth = createIdentity({ database, origin, secret: randomBytes(32).toString('hex') });
  const csrf = createAccountCsrf({ database, auth, origin, key: randomBytes(32) });
  let admitted = true;
  const composition = createFileRemovalComposition({
    origin,
    csrf,
    pool,
    peerMode: 'direct',
    async admit() {
      return admitted ? { allowed: true } : { allowed: false, retryAfterSeconds: 30 };
    },
  });
  const draftHttp = createDraftComposition({
    origin,
    csrf,
    pool,
    peerMode: 'direct',
    async admit() {
      return { allowed: true };
    },
  });
  const server = createApp(async () => {}, undefined, undefined, undefined, [
    composition.router,
    ...(draftCandidate ? [draftHttp.router] : []),
  ]).listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const email = randomUUID() + '@removal.example.invalid';
    const signup = await auth.handler(
      new Request(origin + '/api/auth/sign-up/email', {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Synthetic removal',
          email,
          password: 'Synthetic-removal-password-123',
        }),
      }),
    );
    assert.equal(signup.status, 200);
    const cookie = signup.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; ');
    const token = await csrf.bootstrap(
      new Request(origin + '/api/auth/get-session', {
        headers: { cookie, 'x-mudra-csrf': 'bootstrap' },
      }),
    );
    assert.ok(token);
    const users = await sql<{ id: string }>`SELECT id FROM \`user\` WHERE email = ${email}`.execute(
      db,
    );
    const userId = users.rows[0]?.id;
    assert.ok(userId);
    const httpObjA = await createObject(140);
    const httpObjB = await createObject(160);
    const httpDraft = await createDraft(userId, [httpObjA, httpObjB]);
    const url = (fileId: string, docId = httpDraft.documentId) =>
      `http://127.0.0.1:${address.port}/api/v1/documents/${docId}/files/${fileId}`;
    const headers = { cookie, origin, 'content-type': 'application/json', 'x-mudra-csrf': token };
    const del = (target: string, body: string, overrides: Record<string, string> = {}) =>
      fetch(target, { method: 'DELETE', headers: { ...headers, ...overrides }, body });
    async function expectError(response: Response, status: number, code: string) {
      assert.equal(response.status, status);
      const value = await response.json();
      assert.equal(value.error.code, code);
      assert.equal(value.error.requestId, response.headers.get('x-request-id'));
      assert.equal(response.headers.get('cache-control'), 'private, no-store');
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
      assert.equal(response.headers.getSetCookie().length, 0);
      return value.error;
    }

    if (draftCandidate) {
      const draftUrl = `http://127.0.0.1:${address.port}/api/v1/documents/${httpDraft.documentId}/draft`;
      const put = (body: string, overrides: Record<string, string> = {}) =>
        fetch(draftUrl, { method: 'PUT', headers: { ...headers, ...overrides }, body });
      await expectError(await fetch(draftUrl), 401, 'AUTHENTICATION_REQUIRED');
      await expectError(await fetch(draftUrl, { headers: { cookie } }), 403, 'FORBIDDEN');
      await sql`UPDATE \`user\` SET emailVerified=1 WHERE id=${userId}`.execute(db);
      const read = await fetch(draftUrl, { headers: { cookie } });
      assert.equal(read.status, 200);
      assert.equal(read.headers.get('cache-control'), 'private, no-store');
      const original = (await read.json()).data;
      const target = await createDraft(userId, [await createObject()]);
      const maxUrl = draftUrl.replace(httpDraft.documentId, target.documentId);
      const page = (await snapshot(target.documentId)).pages[0]!.id;
      const recipients = Array.from({ length: 10 }, (_, i) => ({
        id: randomUUID(),
        name: '測'.repeat(120),
        email: `max-${i}@example.invalid`,
        role: 'SIGNER',
        slot: i + 1,
      }));
      const radioGroups = Array.from({ length: 250 }, (_, i) => ({
        id: randomUUID(),
        recipientId: recipients[i % 10]!.id,
        label: '測'.repeat(120),
        required: true,
      }));
      const fields = Array.from({ length: 500 }, (_, i) => ({
        id: randomUUID(),
        pageId: page,
        recipientId: recipients[i % 10]!.id,
        type: 'TEXT',
        radioGroupId: null,
        label: '測'.repeat(120),
        required: true,
        properties: { placeholder: '測'.repeat(240), maxLength: 500 },
        rect: { x: '0.000000', y: '0.000000', width: '12.000000', height: '8.000000' },
      }));
      const payload = JSON.stringify({
        expectedRevision: '5',
        title: 'Draft',
        message: null,
        resumeStep: 3,
        recipients,
        radioGroups,
        fields,
      });
      assert.ok(Buffer.byteLength(payload) < draftMaxBytes);
      const maxBody = payload + ' '.repeat(draftMaxBytes - Buffer.byteLength(payload));
      await expectError(await put(payload, { 'x-mudra-csrf': 'invalid' }), 403, 'CSRF_INVALID');
      // Oversized Content-Length is rejected before the server reads the body.
      // Send headers alone so the expected early close cannot race a client upload.
      const oversized = await new Promise<number | undefined>((resolve, reject) => {
        const req = httpRequest(
          draftUrl,
          {
            method: 'PUT',
            headers: { ...headers, 'content-length': String(draftMaxBytes + 1) },
          },
          (response) => {
            response.resume();
            resolve(response.statusCode);
            req.destroy();
          },
        );
        req.on('error', reject);
        req.setTimeout(5000, () => req.destroy(new Error('Oversize rejection timed out')));
        req.flushHeaders();
      });
      assert.equal(oversized, 413);
      const start = performance.now();
      const accepted = await fetch(maxUrl, { method: 'PUT', headers, body: maxBody });
      const response = await accepted.json();
      assert.equal(accepted.status, 200, JSON.stringify(response.error));
      assert.equal(response.data.fields.length, 500);
      assert.equal(response.data.radioGroups.length, 250);
      assert.equal(response.data.recipients.length, 10);
      const restored = await fetch(maxUrl, { headers: { cookie } });
      assert.equal(restored.status, 200);
      assert.deepEqual((await restored.json()).data, response.data);
      console.info(
        'WP0404_DRAFT_HTTP_MAX_SNAPSHOT_PASS',
        JSON.stringify({
          bytes: Buffer.byteLength(maxBody),
          elapsedMs: Math.round(performance.now() - start),
        }),
      );
      assert.equal(original.revision, '5');
      await sql`UPDATE \`user\` SET emailVerified=0 WHERE id=${userId}`.execute(db);
    }
    const body = JSON.stringify({ expectedRevision: '5' });
    await expectError(
      await del(url(httpDraft.fileIds[0]!), body, { cookie: '' }),
      401,
      'AUTHENTICATION_REQUIRED',
    );
    await expectError(
      await del(url(httpDraft.fileIds[0]!), body, { origin: 'https://other.example.invalid' }),
      403,
      'INVALID_ORIGIN',
    );
    await expectError(
      await del(url(httpDraft.fileIds[0]!), body, { 'x-mudra-csrf': 'invalid' }),
      403,
      'CSRF_INVALID',
    );
    await expectError(await del(url(httpDraft.fileIds[0]!), body), 403, 'FORBIDDEN');
    await sql`UPDATE \`user\` SET emailVerified = 1 WHERE id = ${userId}`.execute(db);
    await expectError(await del(url(httpDraft.fileIds[0]!), '{'), 400, 'INVALID_REQUEST');
    await expectError(
      await del(url(httpDraft.fileIds[0]!), body, { 'content-type': 'text/plain' }),
      415,
      'UNSUPPORTED_MEDIA',
    );
    await expectError(
      await del(url(httpDraft.fileIds[0]!), ' '.repeat(4097)),
      413,
      'REQUEST_TOO_LARGE',
    );
    await expectError(
      await del(url(httpDraft.fileIds[0]!) + '?extra=1', body),
      400,
      'INVALID_REQUEST',
    );
    await expectError(
      await del(url(draft.fileIds[0]!, draft.documentId), body),
      404,
      'RESOURCE_UNAVAILABLE',
    );

    admitted = false;
    const limited = await del(url(httpDraft.fileIds[0]!), body);
    assert.equal(limited.headers.get('retry-after'), '30');
    await expectError(limited, 429, 'RATE_LIMIT');
    admitted = true;

    const ok = await del(url(httpDraft.fileIds[0]!), body);
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get('cache-control'), 'private, no-store');
    assert.equal(ok.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(ok.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(ok.headers.getSetCookie().length, 0);
    const payload = await ok.json();
    assert.deepEqual(Object.keys(payload.data).sort(), ['revision', 'updatedAt']);
    assert.equal(payload.data.revision, '6');
    assert.equal(new Date(payload.data.updatedAt).toISOString(), payload.data.updatedAt);
    assert.deepEqual(await objectState(httpObjA), { state: 'VERIFIED', scheduled: 1 });

    const stale = await expectError(
      await del(url(httpDraft.fileIds[1]!), body),
      409,
      'REVISION_CONFLICT',
    );
    assert.equal(stale.currentRevision, '6');
    await expectError(
      await del(url(httpDraft.fileIds[1]!), JSON.stringify({ expectedRevision: '6' })),
      409,
      'INVALID_STATE',
    );
    assert.equal(await composition.stopAndDrain(1000), true);
    assert.equal(await draftHttp.stopAndDrain(1000), true);
    console.info('WP0403_FILE_REMOVAL_HTTP_PASS');
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
} finally {
  await pool.promise().end();
  await db.destroy();
}
