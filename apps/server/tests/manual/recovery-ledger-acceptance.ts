import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { createS3RecoveryLedger } from '../../src/infrastructure/recovery/s3-recovery-ledger.js';
import type { AccountDeletionIntent } from '../../src/infrastructure/recovery/recovery-ledger.js';

// Manual, explicitly authorized synthetic provider acceptance only.
// Never use a production bucket or broad administrator credentials.
async function main() {
  if (process.env.CI || process.env.MUDRA_RECOVERY_PROBE !== 'synthetic-only') {
    throw new Error('Manual synthetic acceptance required');
  }
  const endpoint = process.env.MUDRA_RECOVERY_PROBE_ENDPOINT ?? '';
  const bucket = process.env.MUDRA_RECOVERY_PROBE_BUCKET ?? '';
  const accessKeyId = process.env.MUDRA_RECOVERY_PROBE_ACCESS_KEY ?? '';
  const secretAccessKey = process.env.MUDRA_RECOVERY_PROBE_SECRET_KEY ?? '';
  const region = 'ap-hyderabad-1';
  const url = new URL(endpoint);
  assert.equal(bucket, 'mudra-recovery-ledger-test');
  assert.equal(url.protocol, 'https:');
  assert.match(
    url.hostname,
    /^[a-z0-9-]+\.compat\.objectstorage\.ap-hyderabad-1\.oci\.customer-oci\.com$/,
  );
  assert.equal(url.pathname, '/');
  assert.ok(!url.username && !url.password && !url.search && !url.hash);
  assert.ok(accessKeyId && secretAccessKey);
  const settings = { endpoint, region, bucket, accessKeyId, secretAccessKey, timeoutMs: 5000 };
  const ledger = createS3RecoveryLedger(settings);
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
  const intent: AccountDeletionIntent = {
    kind: 'account-deletion',
    accountId: randomUUID(),
    intentId: randomUUID(),
    preparedAt: new Date().toISOString(),
  };
  const key = `v1/account-deletion/${intent.intentId}.json`;
  const changed = { ...intent, accountId: randomUUID() };
  const changedBytes = Buffer.from(JSON.stringify(changed));
  const denied = (error: unknown) => {
    const status = (error as { $metadata?: { httpStatusCode?: number } } | null)?.$metadata
      ?.httpStatusCode;
    return status === 403 || status === 404;
  };
  try {
    await ledger.appendOnce(intent);
    assert.deepEqual(await ledger.readDurableAccountIntent(intent.intentId), intent);
    await assert.rejects(ledger.appendOnce(changed), /write unconfirmed/);
    assert.deepEqual(await ledger.readDurableAccountIntent(intent.intentId), intent);
    // Bypass the adapter's conditional header only on this disposable record to
    // establish that the principal itself cannot overwrite or delete.
    await assert.rejects(
      client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: changedBytes,
          ContentLength: changedBytes.length,
          ContentType: 'application/json',
        }),
        { abortSignal: AbortSignal.timeout(5000) },
      ),
      denied,
    );
    await assert.rejects(
      client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }), {
        abortSignal: AbortSignal.timeout(5000),
      }),
      denied,
    );
    assert.deepEqual(await ledger.readDurableAccountIntent(intent.intentId), intent);
    await assert.rejects(ledger.readDurableAccountIntent(randomUUID()), /record unavailable/);
    await assert.rejects(ledger.readVerifiedRestoreSnapshot(), /completeness unverified/);
    console.log('RECOVERY_LEDGER_SYNTHETIC_PROVIDER_WRITE_READ_IAM_PASS');
  } finally {
    ledger.close();
    client.destroy();
  }
}

main().catch(() => {
  // Do not expose provider diagnostics, credentials, keys or object contents.
  console.error('Recovery ledger provider probe failed; stop and review private configuration.');
  process.exitCode = 1;
});
