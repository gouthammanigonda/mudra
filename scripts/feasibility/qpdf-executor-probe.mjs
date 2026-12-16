import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { PDFDocument } from 'pdf-lib';
import { spawnSync } from 'node:child_process';
import { createQpdfExecutor } from '../../apps/server/src/infrastructure/pdf/qpdf-executor.ts';
import { inspectPdfStructure } from '../../apps/server/src/domains/documents/qpdf-structure.ts';

const binary = process.env.QPDF_PROBE_BINARY;
assert.ok(binary?.startsWith('/'));
const root = await mkdtemp(join(tmpdir(), 'mudra-qpdf-real-'));
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function check(label, bytes, expected) {
  const directory = await mkdtemp(join(root, 'case-'));
  const input = join(directory, 'input.pdf');
  if (bytes) {
    await writeFile(input, bytes, { mode: 0o400, flag: 'wx' });
    await chmod(input, 0o400);
  }
  const executor = createQpdfExecutor({
    binary, privateDirectory: directory, timeoutMs: 5000, maxOutputBytes: 65536,
  });
  const observed = [];
  const result = await inspectPdfStructure(async (operation, signal) => {
    const outcome = await executor(operation, signal);
    observed.push({ operation, ...outcome });
    return outcome;
  }, new AbortController().signal);
  console.log(label + ' ' + JSON.stringify({ result, observed }));
  assert.ok(expected.includes(result.kind), label + ': unexpected result');
  if (bytes) assert.equal(hash(await readFile(input)), hash(bytes), 'Source modified');
}

try {
  const doc = await PDFDocument.create();
  doc.addPage([300, 400]);
  const classic = await doc.save({ useObjectStreams: false });
  await check('VALID_CLASSIC', classic, ['structure-verified']);
  await check('VALID_XREF_STREAM', await doc.save(), ['structure-verified']);
  const raw = Buffer.from(classic).toString('latin1');
  assert.match(raw, /startxref\s+[1-9][0-9]*\s+%%EOF/);
  const broken = Buffer.from(raw.replace(/(startxref\s+)\d+(\s+%%EOF)/,
    (_match, prefix, suffix) => prefix + '0' + suffix), 'latin1');
  await check('CORRUPT_XREF', broken, ['structure-rejected', 'unavailable']);
  await check('HEADER_ONLY', Buffer.from('%PDF-1.7\n%%EOF\n'), ['structure-rejected', 'unavailable']);
  const password = await readFile(new URL('./fixtures/password-protected.b64', import.meta.url), 'utf8');
  await check('PASSWORD_PROTECTED', Buffer.from(password.trim(), 'base64'), ['encrypted']);
  const plain = join(root, 'plain.pdf');
  const encrypted = join(root, 'encrypted.pdf');
  await writeFile(plain, classic);
  const creation = spawnSync(binary, ['--encrypt', '', 'synthetic-owner-only', '256', '--', plain, encrypted], {
    timeout: 5000, maxBuffer: 65536, env: { LANG: 'C', LC_ALL: 'C', HOME: root },
  });
  assert.ifError(creation.error);
  assert.equal(creation.status, 0);
  await check('ENCRYPTED_EMPTY_PASSWORD', await readFile(encrypted), ['encrypted']);
  const active = await PDFDocument.create();
  active.addPage();
  active.addJavaScript('SyntheticAction', 'void 0;');
  await check('ACTIVE_STRUCTURE_ONLY', await active.save(), ['structure-verified']);
  await check('MISSING_INPUT', null, ['unavailable', 'structure-rejected']);
  console.log('QPDF_REAL_EXECUTOR_FAIL_CLOSED_PASS');
} finally {
  await rm(root, { recursive: true, force: true });
}
