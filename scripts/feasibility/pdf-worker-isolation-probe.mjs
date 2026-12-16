import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { networkInterfaces } from 'node:os';

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

if (process.argv[2] === '--prepare') {
  const bundle = process.argv[3];
  assert.ok(bundle);
  // A tiny synthetic one-page PDF with exact classic cross-reference offsets.
  const parts = ['%PDF-1.4\n'];
  const offsets = [0];
  for (const body of [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Resources << >> >>',
  ]) {
    offsets.push(Buffer.byteLength(parts.join('')));
    parts.push((offsets.length - 1) + ' 0 obj\n' + body + '\nendobj\n');
  }
  const xref = Buffer.byteLength(parts.join(''));
  parts.push('xref\n0 4\n0000000000 65535 f \n');
  for (const offset of offsets.slice(1)) parts.push(String(offset).padStart(10, '0') + ' 00000 n \n');
  parts.push('trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  const valid = parts.join('');
  const protectedBase64 = await readFile(new URL('./fixtures/password-protected.b64', import.meta.url), 'utf8');
  for (const [name, bytes] of [
    ['valid', Buffer.from(valid)],
    ['damaged', Buffer.from(valid.replace('startxref\n' + xref, 'startxref\n0'))],
    ['encrypted', Buffer.from(protectedBase64.trim(), 'base64')],
    ['missing', null],
  ]) {
    const dir = join(bundle, name);
    await mkdir(dir, { recursive: true, mode: 0o755 });
    if (bytes) await writeFile(join(dir, 'input.pdf'), bytes, { mode: 0o444, flag: 'wx' });
  }
} else {
  const binary = process.argv[2];
  assert.ok(binary?.startsWith('/probe/qpdf/'));
  assert.equal(process.getuid(), 1000);
  assert.equal(process.getgid(), 1000);
  const status = await readFile('/proc/self/status', 'utf8');
  assert.match(status, /^CapEff:\s+0+$/m);
  assert.match(status, /^NoNewPrivs:\s+1$/m);
  assert.match(status, /^Seccomp:\s+2$/m);
  const interfaces = Object.values(networkInterfaces()).flat().filter(Boolean);
  assert.ok(interfaces.length > 0);
  assert.ok(interfaces.every((address) => address.internal));
  const routes = (await readFile('/proc/net/route', 'utf8')).trim().split('\n');
  assert.equal(routes.length, 1);
  for (const [path, expected] of [
    ['memory.max', '268435456'],
    ['memory.swap.max', '0'],
    ['pids.max', '32'],
  ]) assert.equal((await readFile('/sys/fs/cgroup/' + path, 'utf8')).trim(), expected);
  const [quota, period] = (await readFile('/sys/fs/cgroup/cpu.max', 'utf8')).trim().split(/\s+/).map(Number);
  assert.equal(quota / period, 0.5);
  await assert.rejects(readFile('/var/run/docker.sock'));
  await assert.rejects(writeFile('/probe/valid/input.pdf', 'changed'), { code: 'EROFS' });
  await assert.rejects(writeFile('/unapproved-output', 'changed'), (error) =>
    ['EROFS', 'EACCES'].includes(error.code));
  await writeFile('/tmp/synthetic-scratch', 'ok', { flag: 'wx' });
  assert.equal(await readFile('/tmp/synthetic-scratch', 'utf8'), 'ok');
  console.log('PDF_WORKER_ISOLATION_CONTROLS_PASS');

  const { createQpdfExecutor } = await import('./dist/infrastructure/pdf/qpdf-executor.js');
  const { inspectPdfStructure } = await import('./dist/domains/documents/qpdf-structure.js');
  for (const [name, expected] of [
    ['valid', ['structure-verified']],
    ['damaged', ['unavailable', 'structure-rejected']],
    ['encrypted', ['encrypted']],
    ['missing', ['unavailable']],
  ]) {
    const privateDirectory = '/probe/' + name;
    const path = privateDirectory + '/input.pdf';
    const before = name === 'missing' ? null : hash(await readFile(path));
    const execute = createQpdfExecutor({ binary, privateDirectory, timeoutMs: 5000, maxOutputBytes: 65536 });
    const result = await inspectPdfStructure(execute, new AbortController().signal);
    assert.ok(expected.includes(result.kind), name + ': unexpected ' + result.kind);
    if (before) assert.equal(hash(await readFile(path)), before);
    console.log('PDF_WORKER_CASE ' + name + ' ' + result.kind);
  }
  console.log('PDF_WORKER_ISOLATED_EXECUTION_PASS');
}
