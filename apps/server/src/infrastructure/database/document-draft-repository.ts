import { sql } from 'kysely';
import { z } from 'zod';
import { revisionSchema, seedLimits } from '../../domains/runtime-config/limits.js';
import type { RuntimeConfigDb } from './runtime-config-repository.js';

const id = z.string().uuid();
const decimal = z.string().regex(/^-?[0-9]{1,12}\.[0-9]{6}$/);
const positiveDecimal = decimal.refine((value) => Number(value) > 0);
const timestamp = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
const draftRow = z.strictObject({
  id,
  title: z.string().max(120).nullable(),
  message: z.string().max(1000).nullable(),
  revision: z.union([z.literal('0'), revisionSchema]),
  resumeStep: z.number().int().min(1).max(4),
  updatedAt: timestamp,
});
const fileRow = z.strictObject({
  id,
  filename: z.string().max(255),
  position: z.number().int().nonnegative(),
  pageCount: z.number().int().positive().max(seedLimits.maxPdfPagesPerRequest),
});
const pageRow = z.strictObject({
  id,
  fileId: id,
  sourcePageIndex: z.number().int().nonnegative(),
  mediaX: decimal,
  mediaY: decimal,
  mediaWidth: positiveDecimal,
  mediaHeight: positiveDecimal,
  cropX: decimal,
  cropY: decimal,
  cropWidth: positiveDecimal,
  cropHeight: positiveDecimal,
  rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
  userUnit: positiveDecimal,
});

// Internal persistence projection only, not a public DTO or authorization service.
// Caller must enforce verified current session and the DEL account fence before
// exposing any result. A repeatable-read snapshot is not a live authority proof.
export async function readOwnedDraftPersistence(
  db: RuntimeConfigDb,
  ownerId: string,
  documentId: string,
) {
  if (!id.safeParse(documentId).success || ownerId.length === 0 || ownerId.length > 36)
    return null;
  return db.transaction().setIsolationLevel('repeatable read').execute(async (tx) => {
    const draft = await sql<unknown>`SELECT /*+ MAX_EXECUTION_TIME(1800) */
      d.id, d.title, d.message, CAST(d.revision AS CHAR) AS revision,
      d.resume_step AS resumeStep,
      CONCAT(LEFT(DATE_FORMAT(d.updated_at, '%Y-%m-%dT%H:%i:%s.%f'), 23), 'Z') AS updatedAt
      FROM document d JOIN \`user\` u ON u.id = d.owner_id
      WHERE d.id = ${documentId} AND BINARY d.owner_id = BINARY ${ownerId}
        AND BINARY u.id = BINARY d.owner_id AND u.emailVerified = 1
        AND d.status = 'DRAFT' AND d.activated_at IS NULL
        AND d.purge_started_at IS NULL
        AND (d.purge_at IS NULL OR d.purge_at > UTC_TIMESTAMP(3))
        AND d.last_meaningful_at > UTC_TIMESTAMP(3) - INTERVAL 30 DAY`.execute(tx);
    if (!draft.rows[0]) return null;
    const document = draftRow.parse(draft.rows[0]);
    // Existing accepted drafts remain readable after a later quota reduction.
    // Bound the read by the approved v1 hard ceilings, not the advisory cache.
    const files = await sql<unknown>`SELECT /*+ MAX_EXECUTION_TIME(1800) */
      id, filename, position, page_count AS pageCount
      FROM document_file WHERE document_id = ${document.id}
      ORDER BY position, id LIMIT 11`.execute(tx);
    const pages = await sql<unknown>`SELECT /*+ MAX_EXECUTION_TIME(1800) */
      id, file_id AS fileId, source_page_index AS sourcePageIndex,
      CAST(media_x AS CHAR) AS mediaX, CAST(media_y AS CHAR) AS mediaY,
      CAST(media_width AS CHAR) AS mediaWidth, CAST(media_height AS CHAR) AS mediaHeight,
      CAST(crop_x AS CHAR) AS cropX, CAST(crop_y AS CHAR) AS cropY,
      CAST(crop_width AS CHAR) AS cropWidth, CAST(crop_height AS CHAR) AS cropHeight,
      rotation, CAST(user_unit AS CHAR) AS userUnit
      FROM document_page WHERE document_id = ${document.id}
      ORDER BY file_id, source_page_index LIMIT 51`.execute(tx);
    const orderedFiles = z.array(fileRow).min(1).max(seedLimits.maxPdfFilesPerRequest).parse(files.rows);
    const orderedPages = z.array(pageRow).max(seedLimits.maxPdfPagesPerRequest).parse(pages.rows);
    const grouped = orderedFiles.map((file, index) => {
      const ownPages = orderedPages.filter((page) => page.fileId === file.id);
      if (file.position !== index || ownPages.length !== file.pageCount
        || ownPages.some((page, i) => page.sourcePageIndex !== i))
        throw new Error('Invalid stored draft file or page order');
      return { ...file, pages: ownPages };
    });
    if (grouped.reduce((total, file) => total + file.pages.length, 0) !== orderedPages.length)
      throw new Error('Invalid stored draft page membership');
    return { ...document, files: grouped };
  });
}
