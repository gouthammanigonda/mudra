import { z } from 'zod';
import { maximumRevision } from '../runtime-config/limits.js';

const id = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
const revision = z
  .string()
  .refine(
    (value) => /^(0|[1-9][0-9]{0,19})$/.test(value) && BigInt(value) <= BigInt(maximumRevision),
  );

export const fileRemovalInput = z.strictObject({
  documentId: id,
  fileId: id,
  expectedRevision: revision,
  confirmFieldRemoval: z.boolean(),
});

export type FileRemovalCommand = z.infer<typeof fileRemovalInput>;

type FilePosition = Readonly<{ id: string; position: number }>;

// Compact only the suffix after the removed row; update in ascending order
// after deletion so the unique (document_id, position) index remains valid.
export function planFileRemoval(files: readonly FilePosition[], fileId: string) {
  if (
    files.some((file, index) => file.position !== index) ||
    new Set(files.map((file) => file.id)).size !== files.length
  ) {
    throw new Error('Document positions require reconciliation');
  }

  const removed = files.find((file) => file.id === fileId);
  if (!removed) return null;

  return {
    removed,
    shifts: files
      .slice(removed.position + 1)
      .map((file) => ({ id: file.id, from: file.position, to: file.position - 1 })),
  };
}
