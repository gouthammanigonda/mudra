import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createHash } from 'node:crypto';
import {
  verifyObjectIdentity,
  verifyObjectReceipt,
  type PrivateObjectStorage,
} from '../../domains/documents/private-object.js';

type StorageSettings = Readonly<{
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  maxBytes: number;
  timeoutMs: number;
}>;

// Trusted server configuration only; never accept these settings from a request.
export type ObjectByteRange = Readonly<{
  start: number;
  end: number;
  expectedTotal: number;
}>;

export function createS3Storage(settings: StorageSettings): PrivateObjectStorage & {
  openRange(
    identity: Parameters<PrivateObjectStorage['open']>[0],
    range: ObjectByteRange,
    signal: AbortSignal,
  ): Promise<Readable>;
  close(): void;
} {
  const { endpoint, region, bucket, accessKeyId, secretAccessKey, maxBytes, timeoutMs } = settings;
  const url = new URL(endpoint);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash ||
    !region ||
    !bucket ||
    !accessKeyId ||
    !secretAccessKey ||
    !Number.isSafeInteger(maxBytes) ||
    maxBytes < 1 ||
    !Number.isInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > 2_147_483_647
  ) {
    throw new RangeError('Invalid private storage settings');
  }
  const client = new S3Client({
    endpoint,
    region,
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
    maxAttempts: 1,
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    logger: { trace() {}, debug() {}, info() {}, warn() {}, error() {} },
  });

  return {
    async createOnce(identity, source, receipt, signal) {
      const { key } = verifyObjectIdentity(identity);
      const expected = verifyObjectReceipt(receipt, maxBytes);
      const abort = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
      if (abort.aborted) {
        source.destroy();
        return { kind: 'uncertain' };
      }
      const hash = createHash('sha256');
      let count = 0;
      const body = new Transform({
        decodeStrings: false,
        transform(chunk: unknown, _encoding, callback) {
          if (!Buffer.isBuffer(chunk) || chunk.length > expected.byteLength - count) {
            callback(new Error('Invalid storage stream'));
            return;
          }
          count += chunk.length;
          hash.update(chunk);
          callback(null, chunk);
        },
        flush(callback) {
          if (count !== expected.byteLength || hash.digest('hex') !== expected.sha256) {
            callback(new Error('Storage input integrity mismatch'));
            return;
          }
          callback();
        },
      });
      const transfer = pipeline(source, body, { signal: abort });
      // Observe rejection immediately even if the SDK is still resolving its request.
      void transfer.catch(() => {});
      try {
        await client.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            Body: body,
            ContentLength: expected.byteLength,
            ContentType: 'application/octet-stream',
            IfNoneMatch: '*',
          }),
          { abortSignal: abort },
        );
        await transfer;
        return abort.aborted ? { kind: 'uncertain' } : { kind: 'created' };
      } catch (error) {
        // A conditional collision is not acceptance; all other outcomes require reconciliation.
        const status = (error as { $metadata?: { httpStatusCode?: number } } | null)?.$metadata
          ?.httpStatusCode;
        return status === 412 && !abort.aborted ? { kind: 'exists' } : { kind: 'uncertain' };
      } finally {
        body.destroy();
        source.destroy();
        await transfer.catch(() => {});
      }
    },

    async open(identity, signal) {
      const { key } = verifyObjectIdentity(identity);
      const abort = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
      try {
        const response = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }), {
          abortSignal: abort,
        });
        if (!(response.Body instanceof Readable)) throw new Error('Unavailable body');
        const body = response.Body;
        const length = response.ContentLength;
        if (
          typeof length !== 'number' ||
          !Number.isSafeInteger(length) ||
          length < 1 ||
          length > maxBytes ||
          abort.aborted
        ) {
          body.destroy();
          throw new Error('Invalid object length');
        }
        let count = 0;
        const bounded = new Transform({
          transform(chunk: unknown, _encoding, callback) {
            if (!Buffer.isBuffer(chunk) || chunk.length > length - count) {
              callback(new Error('Invalid storage stream'));
              return;
            }
            count += chunk.length;
            callback(null, chunk);
          },
          flush(callback) {
            callback(count === length ? undefined : new Error('Invalid storage length'));
          },
        });
        // Keep the deadline active through the body, not just response headers.
        void pipeline(body, bounded, { signal: abort }).catch(() => {});
        return bounded;
      } catch {
        throw new Error('Private storage unavailable');
      }
    },

    async openRange(identity, range, signal) {
      const { key } = verifyObjectIdentity(identity);
      const { start, end, expectedTotal } = range;
      if (
        !Number.isSafeInteger(start) ||
        !Number.isSafeInteger(end) ||
        !Number.isSafeInteger(expectedTotal) ||
        start < 0 ||
        end < start ||
        end >= expectedTotal ||
        expectedTotal > maxBytes
      ) {
        throw new RangeError('Invalid storage byte range');
      }
      const expectedLength = end - start + 1;
      const expectedHeader = `bytes ${start}-${end}/${expectedTotal}`;
      const abort = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
      try {
        const response = await client.send(
          new GetObjectCommand({ Bucket: bucket, Key: key, Range: `bytes=${start}-${end}` }),
          { abortSignal: abort },
        );
        if (!(response.Body instanceof Readable)) throw new Error('Unavailable body');
        const body = response.Body;
        if (
          response.ContentRange !== expectedHeader ||
          response.ContentLength !== expectedLength ||
          abort.aborted
        ) {
          body.destroy();
          throw new Error('Invalid object range');
        }
        let count = 0;
        const bounded = new Transform({
          transform(chunk: unknown, _encoding, callback) {
            if (!Buffer.isBuffer(chunk) || chunk.length > expectedLength - count) {
              callback(new Error('Invalid storage stream'));
              return;
            }
            count += chunk.length;
            callback(null, chunk);
          },
          flush(callback) {
            callback(count === expectedLength ? undefined : new Error('Invalid storage length'));
          },
        });
        void pipeline(body, bounded, { signal: abort }).catch(() => {});
        return bounded;
      } catch {
        throw new Error('Private storage unavailable');
      }
    },

    close() {
      client.destroy();
    },
  };
}
