import { Busboy } from '@fastify/busboy';
import { createReadStream, createWriteStream } from 'node:fs';
import { chmod, mkdtemp, rm } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { Transform, type Readable } from 'node:stream';
import { finished, pipeline } from 'node:stream/promises';
import { seedLimits } from '../../domains/runtime-config/limits.js';

type DecodeOptions = Readonly<{
  scratchRoot: string;
  maxFileBytes: number;
  maxBodyBytes: number;
}>;

type Metadata = {
  filename: string;
  byteLength: number;
  allowDuplicate: boolean;
  expectedRevision?: string;
};
type Failure = 'invalid' | 'too-large' | 'unsupported' | 'unavailable';
type DecodedUpload =
  | { kind: 'decoded'; metadata: Metadata; source: Readable; dispose: () => Promise<void> }
  | { kind: Failure };

// Only accept the browser-generated boundary shape. The library, not our
// application, parses multipart delimiters and part headers.
const contentTypePattern =
  /^multipart\/form-data\s*;\s*boundary=(?:"([A-Za-z0-9'()+_,.\/:=?-]{1,70})"|([A-Za-z0-9'()+_,.\/:=?-]{1,70}))$/i;

class BodyLimitError extends Error {}

export function createMultipartDecoder(options: DecodeOptions) {
  const { scratchRoot, maxFileBytes, maxBodyBytes } = options;
  if (
    !isAbsolute(scratchRoot) ||
    !Number.isSafeInteger(maxFileBytes) ||
    maxFileBytes < 5 ||
    maxFileBytes > seedLimits.maxPdfBytesPerRequest ||
    !Number.isSafeInteger(maxBodyBytes) ||
    maxBodyBytes <= maxFileBytes
  ) {
    throw new Error('Invalid multipart decoder configuration');
  }

  return async function decodeMultipart(
    request: Readable & { headers: Record<string, string | string[] | undefined> },
    signal: AbortSignal,
  ): Promise<DecodedUpload> {
    const contentType = request.headers['content-type'];
    if (typeof contentType !== 'string' || !contentTypePattern.test(contentType)) {
      return { kind: 'invalid' };
    }
    const declared = request.headers['content-length'];
    if (declared !== undefined) {
      if (typeof declared !== 'string' || !/^[0-9]{1,16}$/.test(declared)) {
        return { kind: 'invalid' };
      }
      if (BigInt(declared) > BigInt(maxBodyBytes)) return { kind: 'too-large' };
    }
    if (signal.aborted) return { kind: 'unavailable' };
    const cancel = new AbortController();
    const abort = AbortSignal.any([signal, cancel.signal]);
    let directory: string | undefined;
    let transferred = false;
    let failure: Failure | undefined;
    let bodyBytes = 0;
    let byteLength = 0;
    let filename: string | undefined;
    const values = new Map<string, string>();
    const jobs: Promise<void>[] = [];
    const reject = (reason: Failure) => {
      failure ??= reason;
    };
    // Observe errors during asynchronous scratch allocation.
    const onError = () => {
      reject('unavailable');
      cancel.abort();
    };
    request.on('error', onError);
    try {
      directory = await mkdtemp(join(scratchRoot, 'mudra-multipart-'));
      await chmod(directory, 0o700);
      const filePath = join(directory, 'payload.pdf');
      const parser = new Busboy({
        headers: { 'content-type': contentType },
        preservePath: true,
        defCharset: 'utf8',
        limits: {
          files: 1,
          fields: 2,
          parts: 4,
          fieldNameSize: 32,
          fieldSize: 64,
          fileSize: maxFileBytes + 1,
          headerPairs: 16,
          headerSize: 8192,
        },
      });
      parser.on('partsLimit', () => reject('invalid'));
      parser.on('filesLimit', () => reject('invalid'));
      parser.on('fieldsLimit', () => reject('invalid'));
      parser.on('field', (name, value, nameTruncated, valueTruncated, encoding) => {
        if (
          nameTruncated ||
          valueTruncated ||
          !['7bit', '8bit', 'binary'].includes(encoding.toLowerCase()) ||
          !['allowDuplicate', 'expectedRevision'].includes(name) ||
          values.has(name)
        ) {
          reject('invalid');
          return;
        }
        values.set(name, value);
      });
      parser.on('file', (name, stream, originalName, encoding, mime) => {
        const validName =
          typeof originalName === 'string' &&
          originalName.length > 0 &&
          [...originalName].length <= 255 &&
          ![...originalName].some((char) => {
            const code = char.codePointAt(0)!;
            return (
              code < 32 ||
              code === 127 ||
              code === 0xfffd ||
              (code >= 0xd800 && code <= 0xdfff) ||
              char === '/' ||
              char === '\\'
            );
          });
        if (
          name !== 'file' ||
          filename !== undefined ||
          !validName ||
          !['7bit', '8bit', 'binary'].includes(encoding.toLowerCase())
        ) {
          reject('invalid');
          stream.resume();
          return;
        }
        if (mime.toLowerCase() !== 'application/pdf') {
          reject('unsupported');
          stream.resume();
          return;
        }
        filename = originalName;
        stream.on('limit', () => reject('too-large'));
        const counter = new Transform({
          transform(chunk: Buffer, _encoding, callback) {
            byteLength += chunk.length;
            if (byteLength > maxFileBytes) {
              reject('too-large');
              callback();
              return;
            }
            callback(null, chunk);
          },
        });
        const job = pipeline(
          stream,
          counter,
          createWriteStream(filePath, { flags: 'wx', mode: 0o600 }),
          { signal: abort },
        ).catch(() => {
          reject('unavailable');
          cancel.abort();
        });
        jobs.push(job);
      });
      const total = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          bodyBytes += chunk.length;
          if (bodyBytes > maxBodyBytes) {
            reject('too-large');
            callback(new BodyLimitError());
            return;
          }
          callback(null, chunk);
        },
      });
      // Never retain the full request. Pipeline failure destroys the incoming
      // stream and terminates a slow/oversized connection, including chunked input.
      try {
        await pipeline(request, total, parser, { signal: abort });
      } catch {
        reject(abort.aborted ? 'unavailable' : 'invalid');
        cancel.abort();
      }
      await Promise.all(jobs);
      if (failure) return { kind: failure };
      if (
        abort.aborted ||
        (declared !== undefined && BigInt(declared) !== BigInt(bodyBytes)) ||
        filename === undefined ||
        byteLength < 1 ||
        jobs.length !== 1
      ) {
        return { kind: abort.aborted ? 'unavailable' : 'invalid' };
      }
      const duplicate = values.get('allowDuplicate');
      const revision = values.get('expectedRevision');
      if (
        (duplicate !== undefined && duplicate !== 'true' && duplicate !== 'false') ||
        (revision !== undefined && !/^(0|[1-9][0-9]{0,19})$/.test(revision))
      ) {
        return { kind: 'invalid' };
      }

      await chmod(filePath, 0o400);
      const source = createReadStream(filePath);
      // Avoid unhandled errors while the caller establishes DB admission.
      const closed = finished(source).catch(() => {});
      const spool = directory;
      let disposed = false;
      const dispose = async () => {
        if (disposed) return;
        source.destroy();
        await closed;
        await rm(spool, { recursive: true, force: true });
        disposed = true;
      };
      transferred = true;
      return {
        kind: 'decoded',
        metadata: {
          filename,
          byteLength,
          allowDuplicate: duplicate === 'true',
          ...(revision === undefined ? {} : { expectedRevision: revision }),
        },
        source,
        dispose,
      };
    } catch {
      return { kind: failure ?? 'unavailable' };
    } finally {
      cancel.abort();
      await Promise.allSettled(jobs);
      request.off('error', onError);
      if (directory && !transferred) {
        // Cleanup failure must propagate to the HTTP unavailable boundary.
        await rm(directory, { recursive: true, force: true });
      }
    }
  };
}
