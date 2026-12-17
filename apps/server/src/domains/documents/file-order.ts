import { z } from 'zod';
import { maximumRevision } from '../runtime-config/limits.js';

const idSchema = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
const revisionSchema = z
  .string()
  .refine(
    (value) => /^(0|[1-9][0-9]{0,19})$/.test(value) && BigInt(value) <= BigInt(maximumRevision),
  );

export const fileOrderCommandSchema = z.strictObject({
  documentId: idSchema,
  expectedRevision: revisionSchema,
  fileIds: z.array(idSchema).max(10),
});
export type FileOrderCommand = z.infer<typeof fileOrderCommandSchema>;

export function classifyFileOrder(current: readonly string[], requested: readonly string[]) {
  const unique = new Set(requested);
  if (
    current.length !== requested.length ||
    unique.size !== requested.length ||
    current.some((id) => !unique.has(id))
  ) {
    return 'invalid' as const;
  }
  return current.every((id, index) => id === requested[index]) ? 'unchanged' : 'changed';
}
