import { createHash } from 'node:crypto';
import { Transform, type Readable, type Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const signature = Buffer.from('%PDF-', 'ascii');

type IngressFailure = 'INVALID_BYTES' | 'BYTE_LIMIT' | 'INVALID_SIGNATURE';

export class PdfIngressError extends Error {
  constructor(readonly code: IngressFailure) {
    super(code);
    this.name = 'PdfIngressError';
  }
}

type IngressOptions = Readonly<{
  maxBytes: number;
  timeoutMs: number;
  signal?: AbortSignal;
}>;

export type StagedPdfBytes = Readonly<{ byteLength: number; sha256: string }>;

// This screens transport bytes only. A successful result is not PDF acceptance or publication.
export async function stagePdfBytes(
  source: Readable,
  destination: Writable,
  options: IngressOptions,
): Promise<StagedPdfBytes> {
  const { maxBytes, timeoutMs, signal } = options;
  if (
    !Number.isSafeInteger(maxBytes) ||
    maxBytes < 1 ||
    !Number.isInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > 2_147_483_647
  ) {
    throw new RangeError('Invalid upload stream bounds');
  }

  const deadline = AbortSignal.timeout(timeoutMs);
  const abort = signal ? AbortSignal.any([signal, deadline]) : deadline;
  const hash = createHash('sha256');
  const prefix = Buffer.alloc(signature.length);
  let prefixLength = 0;
  let byteLength = 0;

  const screen = new Transform({
    decodeStrings: false,
    transform(chunk: unknown, _encoding, callback) {
      if (!Buffer.isBuffer(chunk)) {
        callback(new PdfIngressError('INVALID_BYTES'));
        return;
      }
      if (chunk.length > maxBytes - byteLength) {
        callback(new PdfIngressError('BYTE_LIMIT'));
        return;
      }
      if (prefixLength < prefix.length) {
        prefixLength += chunk.copy(prefix, prefixLength, 0, prefix.length - prefixLength);
        if (prefixLength === prefix.length && !prefix.equals(signature)) {
          callback(new PdfIngressError('INVALID_SIGNATURE'));
          return;
        }
      }
      byteLength += chunk.length;
      hash.update(chunk);
      callback(null, chunk);
    },
    flush(callback) {
      if (prefixLength !== signature.length) {
        callback(new PdfIngressError('INVALID_SIGNATURE'));
        return;
      }
      callback();
    },
  });

  // The caller owns the private attempt key, authoritative reservation and failure cleanup.
  await pipeline(source, screen, destination, { signal: abort });
  return Object.freeze({ byteLength, sha256: hash.digest('hex') });
}
