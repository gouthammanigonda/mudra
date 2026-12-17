import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createPool, type RowDataPacket } from 'mysql2';
import { loadConfig } from '../../src/app/config.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createIdentityCleanup } from '../../src/domains/identity/deletion-cleanup.js';
import {
  prepareDeletionFence,
  reapplyConfirmedDeletionFence,
} from '../../src/domains/identity/deletion-fence.js';
import { createDeletionRecovery } from '../../src/domains/identity/deletion-recovery.js';
import { databasePoolOptions } from '../../src/infrastructure/database/database.js';
import type {
  AccountDeletionIntent,
  IndependentRecoveryLedger,
  RecoveryRecord,
} from '../../src/infrastructure/recovery/recovery-ledger.js';
import { rehearseSyntheticRestore } from '../../src/infrastructure/recovery/synthetic-restore-replay.js';

// Real logical dump/import on a disposable CI MySQL service only. No live
// provider, production backup, actual document purge or admission opening.
const sourceName = 'mudra_rec02_source_test';
const targetName = 'mudra_rec02_target_test';
const config = loadConfig();
const container = process.env.RECOVERY_FIXTURE_CONTAINER_ID ?? '';
assert.equal(process.env.CI, 'true');
assert.equal(config.DB_HOST, '127.0.0.1');
assert.equal(config.DB_NAME, sourceName);
assert.equal(config.DB_USER, 'mudra_test');
assert.equal(config.DB_PASSWORD, 'synthetic-test-only');
assert.equal(process.env.MYSQL_PWD, 'synthetic-root-only');
assert.match(container, /^[a-f0-9]{64}$/);
const mappedPort = execFileSync('docker', ['port', container, '3306/tcp'], {
  encoding: 'utf8',
  timeout: 5000,
});
assert.ok(mappedPort.split('\n').some((line) => line.endsWith(':' + config.DB_PORT)));

const source = createPool(databasePoolOptions(config));
const target = createPool(databasePoolOptions({ ...config, DB_NAME: targetName }));
const origin = 'https://mudra.example.invalid';
const auth = createIdentity({
  database: source.promise(),
  origin,
  secret: randomBytes(32).toString('hex'),
});

async function signup() {
  const response = await auth.handler(
    new Request(origin + '/api/auth/sign-up/email', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Synthetic restore fixture',
        email: randomUUID() + '@example.invalid',
        password: 'Synthetic-recovery-dump-123',
      }),
    }),
  );
  assert.equal(response.status, 200);
  const { user } = (await response.json()) as { user: { id: string } };
  const connection = source.promise();
  const sessionQuery = 'SELECT id FROM session WHERE userId = ?';
  const [sessions] = await connection.execute<RowDataPacket[]>(sessionQuery, [user.id]);
  assert.equal(sessions.length, 1);
  return { userId: user.id, sessionId: String(sessions[0]?.id) };
}

async function identityCounts(pool: typeof source, id: string) {
  const connection = pool.promise();
  const userQuery = 'SELECT id FROM `user` WHERE id = ?';
  const accountQuery = 'SELECT id FROM account WHERE userId = ?';
  const sessionQuery = 'SELECT id FROM session WHERE userId = ?';
  const [users] = await connection.execute<RowDataPacket[]>(userQuery, [id]);
  const [accounts] = await connection.execute<RowDataPacket[]>(accountQuery, [id]);
  const [sessions] = await connection.execute<RowDataPacket[]>(sessionQuery, [id]);
  return [users.length, accounts.length, sessions.length];
}

function mysql(args: string[], input?: Buffer) {
  return execFileSync('docker', ['exec', '-i', '--env', 'MYSQL_PWD', container, ...args], {
    input,
    timeout: 60_000,
    maxBuffer: 16 * 1024 * 1024,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

try {
  const [tables] = await target.promise().query<RowDataPacket[]>('SHOW TABLES');
  assert.equal(tables.length, 0);
  const [existingUsers] = await source.promise().query<RowDataPacket[]>('SELECT id FROM `user`');
  assert.equal(existingUsers.length, 0);
  const deleted = await signup();
  const unrelated = await signup();
  const [clock] = await source
    .promise()
    .query<
      RowDataPacket[]
    >("SELECT CONCAT(LEFT(DATE_FORMAT(UTC_TIMESTAMP(3), '%Y-%m-%dT%H:%i:%s.%f'), 23), 'Z') AS now");
  const capturedAt = String(clock[0]?.now);
  // Source is isolated; no concurrent writers during this synthetic capture.
  const dump = mysql([
    'mysqldump',
    '--user=root',
    '--single-transaction',
    '--skip-lock-tables',
    '--no-tablespaces',
    '--set-gtid-purged=OFF',
    sourceName,
  ]);
  assert.ok(dump.length > 0);
  const backup = {
    id: createHash('sha256').update(dump).digest('hex'),
    capturedAt,
  };
  const durable = new Map<string, AccountDeletionIntent>();
  const ledger: IndependentRecoveryLedger = {
    async appendOnce(record) {
      if (record.kind === 'account-deletion' && !durable.has(record.intentId)) {
        durable.set(record.intentId, record);
      }
    },
    async readDurableAccountIntent(id) {
      return durable.get(id);
    },
    async readVerifiedRestoreSnapshot() {
      throw new Error('Fixture snapshot must be verified explicitly');
    },
  };
  const cleanupSource = createIdentityCleanup(source, ledger, async () => true);
  const sourceRecovery = createDeletionRecovery(ledger, {
    async cleanConfirmedIntent(record) {
      return (await cleanupSource(record)) === 'identity-rows-removed' ? 'complete' : 'pending';
    },
  });
  // Proof is a synthetic authorized fixture; real password/HTTP acceptance
  // is covered by the existing deletion integration suite.
  const intent = await prepareDeletionFence(source, deleted, async () => true);
  assert.ok(intent);
  assert.ok(intent.preparedAt >= capturedAt);
  assert.equal(await sourceRecovery.settleFence(intent), 'complete');
  assert.deepEqual(await identityCounts(source, deleted.userId), [0, 0, 0]);
  assert.deepEqual(await identityCounts(source, unrelated.userId), [1, 1, 1]);

  // Actual MySQL client import into a different empty disposable database.
  mysql(['mysql', '--user=root', targetName], dump);
  assert.deepEqual(await identityCounts(target, deleted.userId), [1, 1, 1]);
  assert.deepEqual(await identityCounts(target, unrelated.userId), [1, 1, 1]);
  const purge = {
    kind: 'document-purge' as const,
    documentId: randomUUID(),
    generation: '1',
    preparedAt: intent.preparedAt,
  };
  const cutover = intent.preparedAt;
  const boundary = 'synthetic-isolated-restore';
  const objects = [
    {
      key: `v1/account-deletion/${intent.intentId}.json`,
      bytes: Buffer.from(JSON.stringify(intent)),
    },
    {
      key: `v1/document-purge/${purge.documentId}/1.json`,
      bytes: Buffer.from(JSON.stringify(purge)),
    },
  ];
  const input = {
    backup,
    cutover,
    coverage: {
      backup: { ...backup },
      cutover,
      boundary,
      intervals: [{ from: capturedAt, through: cutover }],
      expected: objects.map(({ key, bytes }) => ({
        key,
        sha256: createHash('sha256').update(bytes).digest('hex'),
      })),
    },
    pages: [{ boundary, cursor: null, nextCursor: null, objects }],
    survivingFences: [],
  };
  let purgeReady = false;
  let readinessChecks = 0;
  const cleanupTarget = createIdentityCleanup(target, ledger, async () => true);
  const ports = {
    async readWriterBoundary() {
      return boundary;
    },
    async replayAccounts(
      records: readonly RecoveryRecord[],
      fences: readonly AccountDeletionIntent[],
    ) {
      const recovery = createDeletionRecovery(
        {
          ...ledger,
          async readVerifiedRestoreSnapshot() {
            return records;
          },
        },
        {
          async cleanConfirmedIntent(record) {
            await reapplyConfirmedDeletionFence(target, record);
            const outcome = await cleanupTarget(record);
            return outcome === 'identity-rows-removed' ? 'complete' : 'pending';
          },
        },
      );
      await recovery.replayAccountDeletions(fences);
    },
    async replayDocumentPurge(record: Extract<RecoveryRecord, { kind: 'document-purge' }>) {
      assert.deepEqual(record, purge);
      return purgeReady ? ('complete' as const) : ('pending' as const);
    },
    async verifyReadiness() {
      readinessChecks++;
      assert.deepEqual(await identityCounts(target, deleted.userId), [0, 0, 0]);
      assert.deepEqual(await identityCounts(target, unrelated.userId), [1, 1, 1]);
      return 'verified' as const;
    },
  };
  const incomplete = { ...input, pages: [{ ...input.pages[0]!, objects: [objects[1]!] }] };
  await assert.rejects(rehearseSyntheticRestore(incomplete, ports), /blocked/);
  assert.deepEqual(await identityCounts(target, deleted.userId), [1, 1, 1]);
  await assert.rejects(rehearseSyntheticRestore(input, ports), /blocked/);
  assert.equal(readinessChecks, 0);
  assert.deepEqual(await identityCounts(target, deleted.userId), [0, 0, 0]);
  purgeReady = true;
  assert.equal(await rehearseSyntheticRestore(input, ports), 'synthetic-replay-complete');
  assert.equal(readinessChecks, 1);
  assert.equal(durable.size, 1);
  console.info('REC_C03_MYSQL_DUMP_IMPORT_IDENTITY_REPLAY_PASS');
} finally {
  await source.promise().end();
  await target.promise().end();
}
