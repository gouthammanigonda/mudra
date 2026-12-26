import { isDeepStrictEqual } from 'node:util';
import { sql } from 'kysely';
import type { Pool } from 'mysql2';
import { draftId, draftUpdate, type DraftUpdate } from '../../domains/documents/draft.js';
import type { AccountAuthorityScope } from '../../domains/identity/account-authority.js';
import {
  readLockedSessionClock,
  type SessionIdentity,
} from '../../domains/identity/session-activity.js';
import { maximumRevision } from '../../domains/runtime-config/limits.js';
import { advanceDraftRetention } from '../../domains/runtime-config/retention-policy.js';
import { withRetryableAccountAuthority } from './transaction-retry.js';

type Recipient = DraftUpdate['recipients'][number];
type Group = DraftUpdate['radioGroups'][number];
type Field = DraftUpdate['fields'][number];
type File = { id: string; filename: string; position: number; byteSize: number; pageCount: number };
type Rect = Field['rect'];
type Draft = {
  id: string;
  revision: string;
  updatedAt: string;
  title: string | null;
  message: string | null;
  resumeStep: number;
  recipients: Recipient[];
  radioGroups: Group[];
  fields: Field[];
  files: Array<
    Omit<File, 'pageCount'> & {
      pages: Array<{
        id: string;
        fileId: string;
        sourcePageIndex: number;
        mediaBox: Rect;
        cropBox: Rect;
        rotation: number;
        userUnit: string;
      }>;
    }
  >;
};
type Result =
  | { kind: 'written'; draft: Draft }
  | { kind: 'revision-conflict'; currentRevision: string }
  | { kind: 'denied' | 'invalid-state' | 'invalid-request' };
type RecipientRow = Recipient & {
  linkedUser: string | null;
  bindingState: string;
  progress: string;
  viewed: string | null;
  started: string | null;
  signed: string | null;
  created: string;
};
type FieldRow = Omit<Field, 'rect' | 'required' | 'properties'> &
  Rect & {
    required: number;
    properties: string;
    created: string;
    updated: string;
  };
const mysqlTime = (instant: string) => instant.slice(0, -1).replace('T', ' ');
const byId = <T extends { id: string }>(rows: T[]) =>
  [...rows].sort((a, b) => a.id.localeCompare(b.id));
const unique = (items: readonly unknown[]) => new Set(items).size === items.length;
const emailKey = (email: string) => email.trim().toLowerCase();
const decimalUnits = (value: string) => BigInt(value.replace('.', ''));
function within(rect: Rect, page: Rect) {
  for (const [axis, size] of [
    ['x', 'width'],
    ['y', 'height'],
  ] as const) {
    if (
      decimalUnits(rect[axis]) < decimalUnits(page[axis]) ||
      decimalUnits(rect[axis]) + decimalUnits(rect[size]) >
        decimalUnits(page[axis]) + decimalUnits(page[size])
    )
      return false;
  }
  return true;
}

export async function writeDraft(
  { db, connection }: AccountAuthorityScope,
  session: SessionIdentity,
  documentId: string,
  input?: DraftUpdate,
): Promise<Result> {
  const verified = await sql`SELECT id FROM \`user\` WHERE id=${session.userId}
    AND BINARY id=BINARY ${session.userId} AND emailVerified=1 FOR UPDATE`.execute(db);
  if (!verified.rows.length) return { kind: 'denied' };
  const document = (
    await sql<{
      title: string | null;
      message: string | null;
      resumeStep: number;
      revision: string;
      updatedAt: string;
      configRevision: string | null;
      days: number | null;
      purgeAt: string | null;
      eligible: number;
    }>`SELECT title,message,resume_step AS resumeStep,CAST(revision AS CHAR) AS revision,
    CONCAT(LEFT(DATE_FORMAT(updated_at,'%Y-%m-%dT%H:%i:%s.%f'),23),'Z') AS updatedAt,
    CAST(retention_config_revision AS CHAR) AS configRevision,retention_days AS days,
    CONCAT(LEFT(DATE_FORMAT(purge_at,'%Y-%m-%dT%H:%i:%s.%f'),23),'Z') AS purgeAt,
    (status='DRAFT' AND activated_at IS NULL AND purge_started_at IS NULL AND purge_at>UTC_TIMESTAMP(3)) AS eligible
    FROM document WHERE id=${documentId} AND BINARY owner_id=BINARY ${session.userId} FOR UPDATE`.execute(
      db,
    )
  ).rows[0];
  if (!document) return { kind: 'denied' };
  const clock = async () =>
    (
      await sql<{ now: string }>`SELECT
    CONCAT(LEFT(DATE_FORMAT(UTC_TIMESTAMP(3),'%Y-%m-%dT%H:%i:%s.%f'),23),'Z') AS now
    FROM document WHERE id=${documentId} AND purge_started_at IS NULL AND purge_at>UTC_TIMESTAMP(3)`.execute(
        db,
      )
    ).rows[0]?.now;
  if (
    document.eligible !== 1 ||
    !document.configRevision ||
    document.days === null ||
    !document.purgeAt
  )
    return { kind: 'invalid-state' };
  if (!(await readLockedSessionClock(connection, session))) return { kind: 'denied' };
  if (!(await clock())) return { kind: 'invalid-state' };
  if (input && input.expectedRevision !== document.revision)
    return { kind: 'revision-conflict', currentRevision: document.revision };

  const files =
    await sql<File>`SELECT f.id,f.filename,f.position,CAST(o.byte_size AS UNSIGNED) AS byteSize,
    f.page_count AS pageCount FROM document_file f JOIN storage_object o ON o.id=f.object_id
    WHERE f.document_id=${documentId} AND o.kind='ORIGINAL' AND o.state='VERIFIED' ORDER BY f.position LIMIT 11`.execute(
      db,
    );
  const pages = await sql<{
    id: string;
    fileId: string;
    sourcePageIndex: number;
    media_x: string;
    media_y: string;
    media_width: string;
    media_height: string;
    crop_x: string;
    crop_y: string;
    crop_width: string;
    crop_height: string;
    rotation: number;
    userUnit: string;
  }>`SELECT id,file_id AS fileId,source_page_index AS sourcePageIndex,media_x,media_y,media_width,
    media_height,crop_x,crop_y,crop_width,crop_height,rotation,user_unit AS userUnit
    FROM document_page WHERE document_id=${documentId} ORDER BY file_id,source_page_index LIMIT 51`.execute(
    db,
  );
  const recipients = (
    await sql<RecipientRow>`SELECT id,name,email,role,slot,linked_user_id AS linkedUser,
    account_binding_state AS bindingState,progress,CAST(viewed_at AS CHAR) AS viewed,
    CAST(started_at AS CHAR) AS started,CAST(signed_at AS CHAR) AS signed,CAST(created_at AS CHAR) AS created
    FROM recipient WHERE document_id=${documentId} ORDER BY slot LIMIT 11 FOR UPDATE`.execute(db)
  ).rows;
  const groups = (
    await sql<
      Omit<Group, 'required'> & { required: number }
    >`SELECT id,recipient_id AS recipientId,label,required
    FROM radio_group WHERE document_id=${documentId} ORDER BY id LIMIT 251`.execute(db)
  ).rows;
  const fields = (
    await sql<FieldRow>`SELECT id,page_id AS pageId,recipient_id AS recipientId,radio_group_id AS radioGroupId,
    type,x,y,width,height,required,label,CAST(properties AS CHAR) AS properties,
    CAST(created_at AS CHAR) AS created,CAST(updated_at AS CHAR) AS updated
    FROM field WHERE document_id=${documentId} ORDER BY id LIMIT 501`.execute(db)
  ).rows;

  if (
    files.rows.length === 0 ||
    files.rows.length > 10 ||
    recipients.length > 10 ||
    pages.rows.length > 50 ||
    groups.length > 250 ||
    fields.length > 500 ||
    files.rows.some(({ position }, index) => position !== index) ||
    files.rows.reduce((sum, file) => sum + file.pageCount, 0) !== pages.rows.length
  ) {
    throw Error('Draft inventory requires reconciliation');
  }

  const draft: Draft = {
    id: documentId,
    revision: document.revision,
    updatedAt: document.updatedAt,
    title: document.title,
    message: document.message,
    resumeStep: document.resumeStep,
    files: files.rows.map(({ pageCount, byteSize, ...file }) => {
      const owned = pages.rows.filter(({ fileId }) => fileId === file.id);
      if (
        owned.length !== pageCount ||
        !Number.isSafeInteger(Number(byteSize)) ||
        Number(byteSize) < 1
      )
        throw Error('Draft file inventory requires reconciliation');
      return {
        ...file,
        byteSize: Number(byteSize),
        pages: owned.map((p) => ({
          id: p.id,
          fileId: p.fileId,
          sourcePageIndex: p.sourcePageIndex,
          rotation: p.rotation,
          userUnit: p.userUnit,
          mediaBox: { x: p.media_x, y: p.media_y, width: p.media_width, height: p.media_height },
          cropBox: { x: p.crop_x, y: p.crop_y, width: p.crop_width, height: p.crop_height },
        })),
      };
    }),
    recipients: recipients.map(({ id, name, email, role, slot }) => ({
      id,
      name,
      email,
      role,
      slot,
    })),
    radioGroups: groups.map(({ required, ...row }) => ({ ...row, required: required === 1 })),
    fields: fields.map(
      ({
        id,
        pageId,
        recipientId,
        radioGroupId,
        type,
        x,
        y,
        width,
        height,
        required,
        label,
        properties,
      }) => ({
        id,
        pageId,
        recipientId,
        radioGroupId,
        type,
        rect: { x, y, width, height },
        required: required === 1,
        label,
        properties: JSON.parse(properties),
      }),
    ),
  };

  if (input) {
    const update = input;
    const submitted = [update.recipients, update.radioGroups, update.fields];
    if (!submitted.every((rows) => unique(rows.map(({ id }) => id))))
      return { kind: 'invalid-request' };
    if (
      !unique(update.recipients.map(({ slot }) => slot)) ||
      !unique(update.recipients.map(({ email }) => emailKey(email)))
    )
      return { kind: 'invalid-request' };
    const candidateIds = submitted.map((rows) => rows.map(({ id }) => id));
    const tables = ['recipient', 'radio_group', 'field'] as const;
    for (const [index, table] of tables.entries()) {
      const ids = candidateIds[index]!;
      if (ids.length) {
        const foreign = await sql`SELECT id FROM ${sql.table(table)}
          WHERE id IN (${sql.join(ids)}) AND document_id<>${documentId} LIMIT 1`.execute(db);
        if (foreign.rows.length) return { kind: 'invalid-request' };
      }
    }
    const signers = new Set(
      update.recipients.filter(({ role }) => role === 'SIGNER').map(({ id }) => id),
    );
    const removed = new Set(
      recipients
        .filter(({ id, role }) => role === 'SIGNER' && !signers.has(id))
        .map(({ id }) => id),
    );
    const removedFields = new Set(
      fields.filter(({ recipientId }) => removed.has(recipientId)).map(({ id }) => id),
    );
    const removedGroups = new Set(
      groups.filter(({ recipientId }) => removed.has(recipientId)).map(({ id }) => id),
    );
    const pageById = new Map(
      draft.files.flatMap(({ pages }) => pages.map((page) => [page.id, page] as const)),
    );
    if (update.fields.some(({ pageId }) => !pageById.has(pageId)))
      return { kind: 'invalid-request' };

    // Only previously attached records are pruned. New invalid references fail validation.
    const nextGroups = byId(update.radioGroups.filter(({ id }) => !removedGroups.has(id)));
    const nextFields = byId(update.fields.filter(({ id }) => !removedFields.has(id)));
    const groupOwner = new Map(nextGroups.map(({ id, recipientId }) => [id, recipientId]));
    if (
      nextGroups.some(({ recipientId }) => !signers.has(recipientId)) ||
      nextFields.some(({ recipientId, radioGroupId, pageId, rect }) => {
        const page = pageById.get(pageId)!;
        return (
          !signers.has(recipientId) ||
          (radioGroupId !== null && groupOwner.get(radioGroupId) !== recipientId) ||
          !within(rect, page.mediaBox) ||
          !within(rect, page.cropBox)
        );
      })
    )
      return { kind: 'invalid-request' };
    const nextRecipients = [...update.recipients].sort((a, b) => a.slot - b.slot);
    const oldRecipients = new Map(recipients.map((row) => [row.id, row]));
    if (
      nextRecipients.some((row) => {
        const old = oldRecipients.get(row.id);
        return old?.bindingState === 'LINKED' && emailKey(old.email) !== emailKey(row.email);
      })
    )
      return { kind: 'invalid-request' };
    const next = {
      title: update.title,
      message: update.message,
      resumeStep: update.resumeStep,
      recipients: nextRecipients,
      radioGroups: nextGroups,
      fields: nextFields,
    };
    const current = {
      title: draft.title,
      message: draft.message,
      resumeStep: draft.resumeStep,
      recipients: draft.recipients,
      radioGroups: draft.radioGroups,
      fields: draft.fields,
    };
    if (!isDeepStrictEqual(next, current)) {
      if (document.revision === maximumRevision) return { kind: 'invalid-state' };
      const now = await clock();
      if (!now) return { kind: 'invalid-state' };
      if (!(await readLockedSessionClock(connection, session))) return { kind: 'denied' };
      const time = mysqlTime(now);
      const oldFields = new Map(fields.map((row) => [row.id, row]));
      // Replace the scoped configuration atomically to support unique slot/email swaps.
      // Restrictive downstream FKs fail closed instead of cascading.
      for (const table of ['field', 'radio_group', 'recipient'] as const) {
        await sql`DELETE FROM ${sql.table(table)} WHERE document_id=${documentId}`.execute(db);
      }
      if (nextRecipients.length) {
        const values = nextRecipients.map((row) => {
          const old = oldRecipients.get(row.id);
          return sql`(${row.id},${documentId},${row.name},${row.email},${emailKey(row.email)},${row.role},${row.slot},
            ${old?.linkedUser ?? null},${old?.bindingState ?? 'NEVER_LINKED'},${old?.progress ?? 'PENDING'},
            ${old?.viewed ?? null},${old?.started ?? null},${old?.signed ?? null},${old?.created ?? time})`;
        });
        await sql`INSERT INTO recipient (id,document_id,name,email,email_normalized,role,slot,linked_user_id,
          account_binding_state,progress,viewed_at,started_at,signed_at,created_at) VALUES ${sql.join(values)}`.execute(
          db,
        );
      }
      if (nextGroups.length) {
        const values = nextGroups.map(
          (r) => sql`(${r.id},${documentId},${r.recipientId},${r.label},${r.required})`,
        );
        await sql`INSERT INTO radio_group (id,document_id,recipient_id,label,required) VALUES ${sql.join(values)}`.execute(
          db,
        );
      }
      if (nextFields.length) {
        const previous = new Map(draft.fields.map((field) => [field.id, field]));
        const values = nextFields.map(
          (r) => sql`(${r.id},${documentId},${r.pageId},${r.recipientId},${r.radioGroupId},
          ${r.type},${r.rect.x},${r.rect.y},${r.rect.width},${r.rect.height},${r.required},${r.label},
          ${JSON.stringify(r.properties)},${oldFields.get(r.id)?.created ?? time},
          ${isDeepStrictEqual(previous.get(r.id), r) ? oldFields.get(r.id)!.updated : time})`,
        );
        await sql`INSERT INTO field (id,document_id,page_id,recipient_id,radio_group_id,type,x,y,width,height,
          required,label,properties,created_at,updated_at) VALUES ${sql.join(values)}`.execute(db);
      }
      const revision = (BigInt(document.revision) + 1n).toString();
      const pin = advanceDraftRetention(
        { configRevision: document.configRevision, days: document.days, purgeAt: document.purgeAt },
        now,
      );
      const result =
        await sql`UPDATE document SET title=${update.title},message=${update.message},resume_step=${update.resumeStep},
        revision=${revision},updated_at=${time},last_meaningful_at=${time},purge_at=${mysqlTime(pin.purgeAt)}
        WHERE id=${documentId} AND revision=CAST(${document.revision} AS UNSIGNED)
        AND purge_started_at IS NULL AND purge_at>UTC_TIMESTAMP(3)`.execute(db);
      if (result.numAffectedRows !== 1n || !(await readLockedSessionClock(connection, session)))
        throw Error('Draft write expired');
      return { kind: 'written', draft: { ...draft, ...next, revision, updatedAt: now } };
    }
  }
  if (!(await readLockedSessionClock(connection, session))) return { kind: 'denied' };
  if (!(await clock())) return { kind: 'invalid-state' };
  return { kind: 'written', draft };
}

export async function documentDraft(
  pool: Pool,
  session: SessionIdentity,
  documentId: string,
  input?: unknown,
): Promise<Result> {
  if (!draftId.safeParse(documentId).success) return { kind: 'invalid-request' };
  const parsed = input === undefined ? undefined : draftUpdate.safeParse(input);
  if (parsed && !parsed.success) return { kind: 'invalid-request' };
  const result = await withRetryableAccountAuthority(
    pool,
    { userId: session.userId, session, isolationLevel: 'READ COMMITTED' },
    (scope) => writeDraft(scope, session, documentId, parsed?.data),
  );
  return result.kind === 'denied' ? { kind: 'denied' } : result.value;
}
