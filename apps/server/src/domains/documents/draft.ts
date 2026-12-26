import { z } from 'zod';
import { fileRemovalInput } from './file-removal.js';

export const draftId = fileRemovalInput.shape.documentId;
export const draftMaxBytes = 1_048_576;
const decimal = z.string().regex(/^-?(0|[1-9][0-9]{0,11})\.[0-9]{6}$/);
const size = decimal.refine((value) => Number(value) > 0);
const label = z.string().max(120).nullable();
const rect = z.strictObject({ x: decimal, y: decimal, width: size, height: size });
const recipient = z.strictObject({
  id: draftId,
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(254),
  role: z.enum(['SIGNER', 'VIEWER']),
  slot: z.number().int().min(1).max(10),
});
const group = z.strictObject({ id: draftId, recipientId: draftId, label, required: z.boolean() });
const field = z
  .strictObject({
    id: draftId,
    pageId: draftId,
    recipientId: draftId,
    radioGroupId: draftId.nullable(),
    type: z.enum(['SIGNATURE', 'INITIALS', 'NAME', 'EMAIL', 'DATE', 'TEXT', 'CHECKBOX', 'RADIO']),
    rect,
    required: z.boolean(),
    label,
    properties: z.strictObject({
      placeholder: z.string().max(500).optional(),
      maxLength: z.number().int().min(1).max(500).optional(),
    }),
  })
  .refine(
    (value) =>
      (value.type === 'RADIO') === (value.radioGroupId !== null) &&
      (value.type === 'TEXT' || Object.keys(value.properties).length === 0),
  );

export const draftUpdate = z.strictObject({
  expectedRevision: fileRemovalInput.shape.expectedRevision,
  title: label,
  message: z.string().max(1000).nullable(),
  resumeStep: z.number().int().min(1).max(4),
  recipients: z.array(recipient).max(10),
  radioGroups: z.array(group).max(250),
  fields: z.array(field).max(500),
});
export type DraftUpdate = z.infer<typeof draftUpdate>;
