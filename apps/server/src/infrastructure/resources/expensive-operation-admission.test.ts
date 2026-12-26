import { execFile } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readdir, rm, symlink, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { createExpensiveOperationAdmission } from './expensive-operation-admission.js';

let root: string;
const signal = () => new AbortController().signal;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'mudra-admission-'));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const child = async () => {
  const result = await promisify(execFile)(process.execPath, [
    '--input-type=module',
    '-e',
    `import { createExpensiveOperationAdmission } from ${JSON.stringify(new URL('./expensive-operation-admission.ts', import.meta.url).href)};
     const acquire = await createExpensiveOperationAdmission(process.argv[1]);
     const lease = await acquire(new AbortController().signal);
     console.log(lease ? 'held' : 'busy');`,
    root,
  ]);
  return result.stdout.trim();
};

test('one lease across concurrent consumers and independent processes', async () => {
  const a = await createExpensiveOperationAdmission(root);
  const b = await createExpensiveOperationAdmission(root);
  const leases = await Promise.all([a(signal()), b(signal())]);
  const held = leases.filter((lease) => lease !== null);
  expect(held).toHaveLength(1);
  expect(await child()).toBe('busy');
  expect(await held[0]!()).toBe(true);
  const next = await b(signal());
  expect(next).not.toBeNull();
  expect(await held[0]!()).toBe(false);
  expect(await a(signal())).toBeNull();
  expect(await next!()).toBe(true);
  expect(await readdir(root)).toEqual([]);
});

test('cancelled request does not release admitted work or consume a new lease', async () => {
  const acquire = await createExpensiveOperationAdmission(root);
  const controller = new AbortController();
  const held = await acquire(controller.signal);
  controller.abort();
  expect(await acquire(signal())).toBeNull();
  expect(await held!()).toBe(true);
  expect(await acquire(controller.signal)).toBeNull();
  expect(await readdir(root)).toEqual([]);
});

test('exited process and leftover scratch fail closed across instances', async () => {
  expect(await child()).toBe('held');
  const acquire = await createExpensiveOperationAdmission(root);
  expect(await acquire(signal())).toBeNull();
  // Test-only teardown simulates a verified operator recovery, not automatic expiry.
  await rm(join(root, '.expensive-operation-held'), { recursive: true });
  const held = await acquire(signal());
  await writeFile(join(root, 'unreconciled'), 'synthetic');
  expect(await held!()).toBe(false);
  expect(await acquire(signal())).toBeNull();
  expect(await readdir(root)).toContain('unreconciled');
});

test('rejects an unsafe root and denies loosened permissions', async () => {
  const acquire = await createExpensiveOperationAdmission(root);
  await chmod(root, 0o755);
  await expect(createExpensiveOperationAdmission(root)).rejects.toThrow('Invalid private');
  expect(await acquire(signal())).toBeNull();
});

test('retargeting the configured scratch path blocks admission and release', async () => {
  const first = join(root, 'first');
  const second = join(root, 'second');
  const alias = join(root, 'current');
  await mkdir(first, { mode: 0o700 });
  await mkdir(second, { mode: 0o700 });
  await symlink(first, alias, 'dir');
  const acquire = await createExpensiveOperationAdmission(alias);
  await unlink(alias);
  await symlink(second, alias, 'dir');
  expect(await acquire(signal())).toBeNull();
  expect(await readdir(first)).toEqual([]);
  expect(await readdir(second)).toEqual([]);

  await unlink(alias);
  await symlink(first, alias, 'dir');
  const release = await acquire(signal());
  expect(release).not.toBeNull();
  await unlink(alias);
  await symlink(second, alias, 'dir');
  expect(release!()).toBe(false);
  expect(await readdir(first)).toEqual(['.expensive-operation-held']);
  expect(await readdir(second)).toEqual([]);
});
