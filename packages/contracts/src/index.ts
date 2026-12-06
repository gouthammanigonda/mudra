import { z } from 'zod';

// DOC-019 v0.3 / OpenAPI: narrow shared primitives, not the complete API.
export const revisionSchema = z
  .string()
  .regex(/^(0|[1-9][0-9]{0,19})$/)
  .refine((value) => {
    if (!/^(0|[1-9][0-9]{0,19})$/.test(value)) return false;
    return BigInt(value) <= 18446744073709551615n;
  }, 'Revision exceeds unsigned bigint range');

export const healthSchema = z.object({ status: z.enum(['OK', 'UNAVAILABLE']) }).strict();

export const errorSchema = z
  .object({
    error: z
      .object({
        code: z.string().max(80),
        message: z.string().max(500),
        requestId: z.string().max(100),
        currentRevision: revisionSchema.optional(),
        issues: z
          .array(
            z
              .object({
                path: z.string().max(300),
                code: z.string().max(80),
                message: z.string().max(500),
              })
              .strict(),
          )
          .optional(),
      })
      .strict(),
  })
  .strict();

export type Revision = z.infer<typeof revisionSchema>;
export type Health = z.infer<typeof healthSchema>;
export type ApiError = z.infer<typeof errorSchema>;
