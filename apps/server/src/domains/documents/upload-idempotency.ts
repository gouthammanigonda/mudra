import { createHmac, createSecretKey, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { maximumRevision, seedLimits } from '../runtime-config/limits.js';
import { verifyObjectReceipt, type PrivateObjectReceipt } from './private-object.js';

const uuid = z.uuidv4();
const revision = z
  .string()
  .regex(/^(0|[1-9][0-9]{0,19})$/)
  .refine((value) => {
    return /^(0|[1-9][0-9]{0,19})$/.test(value) && BigInt(value) <= BigInt(maximumRevision);
  });
const targetSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('first') }),
  z.strictObject({
    kind: z.literal('additional'),
    documentId: uuid,
    expectedRevision: revision,
  }),
]);
export type UploadOperationTarget = z.infer<typeof targetSchema>;

const inputSchema = z.strictObject({
  accountId: z.string().min(1).max(36),
  target: targetSchema,
  key: z.string().min(16).max(128),
  filename: z
    .string()
    .min(1)
    .refine((value) => [...value].length <= 255),
  allowDuplicate: z.boolean(),
});

export const uploadResultRefSchema = z.strictObject({
  fileId: uuid,
  revision: revision.refine((value) => value !== '0'),
  duplicateWarning: z.boolean(),
});

export type UploadResultRef = Readonly<z.infer<typeof uploadResultRefSchema>>;
export type UploadDigests = Readonly<{
  operation: 'upload-first' | 'upload-additional';
  scopeDigest: string;
  keyDigest: string;
  requestFingerprint: string;
}>;

// Only trusted composition may supply a dedicated secret. Do not read an
// arbitrary environment fallback, reuse the auth secret, or log key material.
export function createUploadFingerprinter(secret: Uint8Array) {
  if (secret.byteLength !== 32) throw new Error('Invalid upload fingerprint secret');
  const key = createSecretKey(Buffer.from(secret));
  const digest = (domain: string, fields: readonly unknown[]) =>
    createHmac('sha256', key)
      .update(domain + '\0')
      .update(JSON.stringify(fields))
      .digest('hex');

  // Shared with fenced account cleanup; no separate scope encoding.
  function scopeDigest(accountId: string, documentId: string | null) {
    if (
      !inputSchema.shape.accountId.safeParse(accountId).success ||
      (documentId !== null && !uuid.safeParse(documentId).success) ||
      [...accountId].some((char) => {
        const code = char.codePointAt(0)!;
        return code < 32 || code === 127 || (code >= 0xd800 && code <= 0xdfff);
      })
    ) {
      throw new Error('Invalid upload fingerprint input');
    }
    return digest('mudra:upload:scope', ['v1', accountId, documentId]);
  }

  function identify(input: z.input<typeof inputSchema>) {
    const { accountId, target, key, filename } = inputSchema.parse(input);
    // Reject controls and ill-formed Unicode without normalization or lossy replacement.
    for (const value of [accountId, key, filename]) {
      if (
        [...value].some((char) => {
          const code = char.codePointAt(0)!;
          return code < 32 || code === 127 || (code >= 0xd800 && code <= 0xdfff);
        })
      ) {
        throw new Error('Invalid upload fingerprint input');
      }
    }
    const documentId = target.kind === 'additional' ? target.documentId : null;
    const operation =
      target.kind === 'first' ? ('upload-first' as const) : ('upload-additional' as const);
    return Object.freeze({
      operation,
      scopeDigest: scopeDigest(accountId, documentId),
      keyDigest: digest('mudra:upload:key', ['v1', key]),
    });
  }

  function fingerprint(
    input: z.input<typeof inputSchema>,
    actualReceipt: PrivateObjectReceipt,
  ): UploadDigests {
    const identity = identify(input);
    const { target, filename, allowDuplicate } = inputSchema.parse(input);
    const receipt = verifyObjectReceipt(actualReceipt, seedLimits.maxPdfBytesPerRequest);
    if (receipt.byteLength < 5) throw new Error('Invalid upload receipt');
    const documentId = target.kind === 'additional' ? target.documentId : null;
    const expectedRevision = target.kind === 'additional' ? target.expectedRevision : null;
    return Object.freeze({
      ...identity,
      requestFingerprint: digest('mudra:upload:fingerprint', [
        'v1',
        identity.operation,
        documentId,
        expectedRevision,
        filename,
        receipt.byteLength,
        receipt.sha256,
        allowDuplicate,
      ]),
    });
  }
  return Object.assign(fingerprint, { identify, scopeDigest });
}

export function sameUploadFingerprint(left: string, right: string): boolean {
  const hex = /^[0-9a-f]{64}$/;
  if (!hex.test(left) || !hex.test(right)) throw new Error('Invalid upload fingerprint');
  return timingSafeEqual(Buffer.from(left, 'hex'), Buffer.from(right, 'hex'));
}
