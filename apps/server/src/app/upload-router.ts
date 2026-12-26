import { randomUUID } from 'node:crypto';
import express, { type Request, type Response } from 'express';
import { z } from 'zod';
import type { createAccountCsrf } from '../domains/identity/account-csrf.js';
import { resolveIdentityPeer, type IdentityPeerMode } from '../domains/identity/http-router.js';
import { maximumRevision, seedLimits } from '../domains/runtime-config/limits.js';
import { createMultipartDecoder } from '../infrastructure/pdf/decode-multipart.js';
import { submitUpload } from '../infrastructure/pdf/submit-upload.js';
import { createReadLifecycle } from './runtime-config-prototype.js';

const firstPath = '/api/v1/documents/uploads';
const additionalPath =
  /^\/api\/v1\/documents\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\/uploads$/;
const singletonHeaders = new Set([
  'host',
  'cookie',
  'origin',
  'authorization',
  'content-type',
  'content-length',
  'content-encoding',
  'transfer-encoding',
  'x-mudra-csrf',
  'idempotency-key',
]);
const fields = z.strictObject({
  filename: z
    .string()
    .min(1)
    .refine((value) => [...value].length <= 255),
  allowDuplicate: z.boolean(),
  byteLength: z.number().int().positive().max(seedLimits.maxPdfBytesPerRequest),
  expectedRevision: z
    .string()
    .regex(/^(0|[1-9][0-9]{0,19})$/)
    .optional(),
});

type DecodedUpload = Awaited<ReturnType<ReturnType<typeof createMultipartDecoder>>>;

// Explicit controlled composition only; production does not mount this router.
// Admission must cover the decoder's private spool and the entire upload service.
type Options = {
  origin: string;
  csrf: Pick<ReturnType<typeof createAccountCsrf>, 'authorize'>;
  peerMode: IdentityPeerMode;
  service: Parameters<typeof submitUpload>[0];
  acquireAdmission: (
    userId: string,
    peer: string,
    signal: AbortSignal,
  ) => Promise<(() => void) | null>;
  multipartMaxBodyBytes: number;
};

function send(res: Response, status: number, data: unknown) {
  if (!res.destroyed) res.status(status).type('application/json').end(JSON.stringify(data));
}

export function createUploadComposition(options: Options) {
  const lifecycle = createReadLifecycle(async () => {});
  const decodeMultipart = createMultipartDecoder({
    scratchRoot: options.service.scratchRoot,
    maxFileBytes: seedLimits.maxPdfBytesPerRequest,
    maxBodyBytes: options.multipartMaxBodyBytes,
  });
  const router = express.Router({ caseSensitive: true, strict: true });
  const handle = async (req: Request, res: Response) => {
    const requestId = String(res.getHeader('X-Request-Id') ?? randomUUID());
    res.setHeader('X-Request-Id', requestId);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const reject = (status: number, code: string, message: string, currentRevision?: string) =>
      send(res, status, {
        error: {
          code,
          message,
          requestId,
          ...(currentRevision === undefined ? {} : { currentRevision }),
        },
      });
    const unavailable = () =>
      reject(503, 'TEMPORARY_UNAVAILABLE', 'Upload temporarily unavailable');
    const denied = () => reject(404, 'RESOURCE_UNAVAILABLE', 'Resource unavailable');
    const invalid = () => reject(400, 'INVALID_REQUEST', 'Invalid upload request');
    const tooLarge = () =>
      reject(413, 'UPLOAD_TOO_LARGE', 'Upload exceeds the permitted byte limit');
    const invalidState = () => reject(409, 'INVALID_STATE', 'Document cannot accept this upload');
    const invalidPdf = () => reject(422, 'INVALID_PDF', 'PDF could not be accepted');
    const conflict = (currentRevision: string) =>
      reject(409, 'REVISION_CONFLICT', 'Document has changed', currentRevision);
    const quota = (violations: readonly string[]) =>
      violations.includes('BYTES') || violations.includes('RESERVATION_BYTES')
        ? tooLarge()
        : reject(422, 'VALIDATION_FAILED', 'Document file or page limit exceeded');

    // Raw path and singleton header checks before constructing a URL or reading
    // bytes. Do not use Host, forwarding headers or a bearer token as authority.
    const match = additionalPath.exec(req.originalUrl);
    const documentId = match?.[1];
    if (req.originalUrl !== firstPath && !documentId) return invalid();
    const seen = new Set<string>();
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      const name = (req.rawHeaders[i] ?? '').toLowerCase();
      if (!singletonHeaders.has(name)) continue;
      if (seen.has(name)) return invalid();
      seen.add(name);
    }
    if (req.headers.authorization !== undefined) return invalid();
    if (req.headers.origin !== options.origin) {
      return reject(403, 'INVALID_ORIGIN', 'Upload origin is not permitted');
    }
    if (
      req.headers['content-encoding'] !== undefined &&
      req.headers['content-encoding'] !== 'identity'
    ) {
      return reject(415, 'UNSUPPORTED_MEDIA', 'Encoded uploads are not supported');
    }
    if (
      typeof req.headers['content-type'] !== 'string' ||
      !/^multipart\/form-data(?:\s*;|$)/i.test(req.headers['content-type'])
    ) {
      return reject(415, 'UNSUPPORTED_MEDIA', 'Multipart PDF upload required');
    }
    const operationKey = req.headers['idempotency-key'];
    if (
      typeof operationKey !== 'string' ||
      operationKey.length < 16 ||
      operationKey.length > 128 ||
      [...operationKey].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)
    ) {
      return invalid();
    }
    const controller = new AbortController();
    const abort = () => controller.abort();
    const onClose = () => {
      if (!res.writableFinished) abort();
    };
    req.once('aborted', abort);
    res.once('close', onClose);
    let release: (() => void) | undefined;
    let decoded: Extract<DecodedUpload, { kind: 'decoded' }> | undefined;
    try {
      if (req.aborted || res.destroyed) return;
      let peer: string;
      try {
        peer = resolveIdentityPeer(
          req.socket.remoteAddress ?? '',
          req.rawHeaders,
          options.peerMode,
        );
      } catch {
        return reject(403, 'INVALID_ORIGIN', 'Upload ingress is not permitted');
      }
      const headers = new Headers();
      for (const name of ['cookie', 'origin', 'x-mudra-csrf'] as const) {
        const value = req.headers[name];
        if (typeof value === 'string') headers.set(name, value);
      }
      const authorization = await options.csrf.authorize(
        new globalThis.Request(options.origin + req.originalUrl, { method: 'POST', headers }),
      );
      if (authorization.kind === 'unauthenticated') {
        return reject(401, 'AUTHENTICATION_REQUIRED', 'Authentication required');
      }
      if (authorization.kind === 'csrf') {
        return reject(403, 'CSRF_INVALID', 'Upload authorization failed');
      }
      if (authorization.kind !== 'authorized') {
        return reject(403, 'INVALID_ORIGIN', 'Upload origin is not permitted');
      }
      if (!authorization.account.emailVerified) {
        return reject(403, 'FORBIDDEN', 'Verify your email before uploading');
      }
      const signal = AbortSignal.any([
        controller.signal,
        AbortSignal.timeout(options.service.timeoutMs),
      ]);
      const lease = await options.acquireAdmission(authorization.account.userId, peer, signal);
      if (!lease) return unavailable();
      release = lease;
      if (signal.aborted) return unavailable();
      const parsed = await decodeMultipart(req, signal);
      if (parsed.kind === 'too-large') return tooLarge();
      if (parsed.kind === 'unsupported') {
        return reject(415, 'UNSUPPORTED_MEDIA', 'Unsupported file media type');
      }
      if (parsed.kind !== 'decoded') return parsed.kind === 'invalid' ? invalid() : unavailable();
      decoded = parsed;
      const metadata = fields.safeParse(decoded.metadata);
      if (!metadata.success || signal.aborted) return invalid();
      const { filename, byteLength, allowDuplicate, expectedRevision } = metadata.data;
      if (
        [...filename].some((char) => {
          const code = char.codePointAt(0)!;
          return code < 32 || code === 127 || (code >= 0xd800 && code <= 0xdfff);
        }) ||
        (documentId
          ? expectedRevision === undefined || BigInt(expectedRevision) > BigInt(maximumRevision)
          : expectedRevision !== undefined)
      ) {
        return invalid();
      }
      const result = await submitUpload(
        options.service,
        { userId: authorization.account.userId, sessionId: authorization.account.sessionId },
        decoded.source,
        {
          target: documentId
            ? { kind: 'additional', documentId, expectedRevision: expectedRevision! }
            : { kind: 'first' },
          operationKey,
          filename,
          allowDuplicate,
          reservedBytes: byteLength,
          signal,
        },
      );
      // Finish private HTTP-spool cleanup before emitting success. If cleanup
      // fails after a committed write, return unavailable; the operation key
      // reconciles the result. Never attempt another document write here.
      decoded.source.destroy();
      await decoded.dispose();
      decoded = undefined;
      if (result.kind === 'command') {
        const outcome = result.outcome;
        if (outcome.kind === 'denied') return denied();
        const value = outcome.value;
        switch (value.kind) {
          case 'written':
            return send(res, 201, {
              data: {
                documentId: value.documentId,
                file: value.file,
                revision: value.revision,
                duplicateWarning: value.duplicateWarning,
              },
            });
          case 'replay-reference':
            return send(res, 201, {
              data: {
                documentId: value.documentId,
                file: value.file,
                revision: value.currentRevision,
                duplicateWarning: value.result.duplicateWarning,
              },
            });
          case 'idempotency-conflict':
          case 'expired-key':
            return reject(409, 'IDEMPOTENCY_CONFLICT', 'Upload operation key cannot be reused');
          case 'duplicate-confirmation':
            return reject(409, 'INVALID_STATE', 'Confirm the duplicate file before uploading');
          case 'revision-conflict':
            return conflict(value.currentRevision);
          case 'quota-exceeded':
            return quota(value.violations);
          case 'denied':
            return denied();
          default:
            return unavailable();
        }
      }
      if (result.kind === 'denied') return denied();
      if (result.kind === 'invalid-state') return invalidState();
      if (result.kind === 'revision-conflict') return conflict(result.currentRevision);
      if (result.kind === 'quota-exceeded') return quota(result.violations);
      if (result.kind === 'ingress-rejected') {
        return result.code === 'BYTE_LIMIT' ? tooLarge() : invalidPdf();
      }
      if (result.kind === 'rejected') {
        return result.reason === 'UNSAFE_CONTENT'
          ? reject(422, 'UNSAFE_PDF', 'PDF contains unsupported unsafe content')
          : invalidPdf();
      }
      return unavailable();
    } catch {
      return unavailable();
    } finally {
      req.off('aborted', abort);
      res.off('close', onClose);
      try {
        if (decoded) {
          decoded.source.destroy();
          await decoded.dispose();
        }
      } catch {
        // The decoder owns durable scratch reconciliation for failed disposal.
        // Never expose filesystem paths or an exception after response headers.
      } finally {
        release?.();
      }
    }
  };
  router.post([firstPath, additionalPath], async (req, res) => {
    try {
      // Include authorization, multipart I/O and final scratch release in drain.
      await lifecycle.run(() => handle(req, res));
    } catch {
      if (res.headersSent || res.destroyed) return;
      const requestId = String(res.getHeader('X-Request-Id') ?? randomUUID());
      res.setHeader('X-Request-Id', requestId);
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      send(res, 503, {
        error: {
          code: 'TEMPORARY_UNAVAILABLE',
          message: 'Upload temporarily unavailable',
          requestId,
        },
      });
    }
  });
  return { router, stopAndDrain: lifecycle.stopAndDrain };
}

export function createUploadRouter(options: Options) {
  return createUploadComposition(options).router;
}
