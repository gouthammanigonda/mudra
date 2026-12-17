import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { addAbortSignal, Readable } from 'node:stream';
import {
  accountDeletionIntentSchema,
  recoveryRecordSchema,
  type IndependentRecoveryLedger,
  type RecoveryRecord,
} from './recovery-ledger.js';

type Settings = Readonly<{
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  timeoutMs: number;
}>;

const maxRecordBytes = 1024;

function recordKey(record: RecoveryRecord): string {
  return record.kind === 'account-deletion'
    ? `v1/account-deletion/${record.intentId}.json`
    : `v1/document-purge/${record.documentId}/${record.generation}.json`;
}

function recordBytes(record: RecoveryRecord): Buffer {
  const bytes = Buffer.from(JSON.stringify(recoveryRecordSchema.parse(record)), 'utf8');
  if (bytes.length > maxRecordBytes) throw new Error('Invalid recovery record length');
  return bytes;
}

// Development candidate only. Never select in live composition until REC-02
// provider permissions, retention and restore completeness are independently verified.
export function createS3RecoveryLedger(settings: Settings): IndependentRecoveryLedger & {
  close(): void;
} {
  const { endpoint, region, bucket, accessKeyId, secretAccessKey, timeoutMs } = settings;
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
    !Number.isInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > 2_147_483_647
  ) {
    throw new Error('Invalid recovery storage settings');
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
    async appendOnce(input) {
      try {
        const record = recoveryRecordSchema.parse(input);
        const bytes = recordBytes(record);
        const abort = AbortSignal.timeout(timeoutMs);
        await client.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: recordKey(record),
            Body: bytes,
            ContentLength: bytes.length,
            ContentType: 'application/json',
            IfNoneMatch: '*',
          }),
          { abortSignal: abort },
        );
        if (abort.aborted) throw new Error('Uncertain recovery write');
        // An acknowledgement is not proof of durable acceptance. The caller
        // must independently verify exact readback before irreversible cleanup.
      } catch {
        // Conflict and ambiguous writes both require exact same-key readback.
        // Never retry with a different key or overwrite the existing record.
        throw new Error('Recovery record write unconfirmed');
      }
    },

    async readDurableAccountIntent(intentId) {
      let body: Readable | undefined;
      try {
        const id = accountDeletionIntentSchema.shape.intentId.parse(intentId);
        const key = `v1/account-deletion/${id}.json`;
        const abort = AbortSignal.timeout(timeoutMs);
        const response = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }), {
          abortSignal: abort,
        });
        if (!(response.Body instanceof Readable)) throw new Error('Missing recovery body');
        body = response.Body;
        const length = response.ContentLength;
        if (
          typeof length !== 'number' ||
          !Number.isSafeInteger(length) ||
          length < 1 ||
          length > maxRecordBytes ||
          abort.aborted
        ) {
          throw new Error('Invalid recovery record length');
        }
        const chunks: Buffer[] = [];
        let count = 0;
        for await (const chunk of addAbortSignal(abort, body)) {
          if (!Buffer.isBuffer(chunk) || chunk.length > length - count) {
            throw new Error('Invalid recovery stream');
          }
          count += chunk.length;
          chunks.push(chunk);
        }
        if (count !== length || abort.aborted) throw new Error('Incomplete recovery record');
        const bytes = Buffer.concat(chunks);
        const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
        const record = accountDeletionIntentSchema.parse(JSON.parse(text));
        if (recordKey(record) !== key || !recordBytes(record).equals(bytes)) {
          throw new Error('Recovery record mismatch');
        }
        return record;
      } catch {
        throw new Error('Recovery record unavailable');
      } finally {
        body?.destroy();
      }
    },

    async readVerifiedRestoreSnapshot() {
      // A bucket listing cannot establish backup coverage or absence of
      // missing records. Do not expose an incomplete restore snapshot.
      throw new Error('Recovery snapshot completeness unverified');
    },

    close() {
      client.destroy();
    },
  };
}
