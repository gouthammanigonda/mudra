import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { PDFDocument } from 'pdf-lib';

const binary = process.env.QPDF_PROBE_BINARY;
assert.ok(binary?.startsWith('/'));
const dir = await mkdtemp(join(tmpdir(), 'mudra-qpdf-probe-'));

function run(args) {
  const result = spawnSync('/usr/bin/time', [
    '-f', 'PROBE_RSS_KIB=%M PROBE_ELAPSED_S=%e',
    'prlimit', '--as=268435456', '--cpu=5', '--',
    binary, ...args,
  ], {
    timeout: 10_000,
    maxBuffer: 64 * 1024,
    encoding: 'utf8',
    env: { PATH: '/usr/bin:/bin', LANG: 'C', LC_ALL: 'C', HOME: dir },
    cwd: dir,
  });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  assert.notEqual(result.status, null);
  const metrics = /PROBE_RSS_KIB=\d+ PROBE_ELAPSED_S=[\d.]+/.exec(result.stderr);
  assert.ok(metrics, 'Missing resource measurements');
  return { code: result.status, metrics: metrics[0] };
}

async function fixture(name, bytes) {
  const path = join(dir, name + '.pdf');
  await writeFile(path, bytes, { mode: 0o600, flag: 'wx' });
  return path;
}

function check(label, path, expected) {
  const result = run(['--suppress-recovery', '--check', path]);
  console.log(label + ' CHECK_EXIT=' + result.code + ' ' + result.metrics);
  assert.equal(result.code, expected);
}

function encrypted(label, path, expected) {
  const result = run(['--is-encrypted', path]);
  console.log(label + ' ENCRYPTED_EXIT=' + result.code + ' ' + result.metrics);
  assert.equal(result.code, expected);
}

try {
  const simple = await PDFDocument.create();
  simple.addPage([300, 400]);
  const classic = await simple.save({ useObjectStreams: false });
  const valid = await fixture('classic', classic);
  check('VALID_CLASSIC', valid, 0);
  encrypted('VALID_CLASSIC', valid, 2);

  const streams = await fixture('xref-stream', await simple.save());
  check('VALID_XREF_STREAM', streams, 0);

  const text = Buffer.from(classic).toString('latin1');
  const match = /startxref\s+(\d+)\s+%%EOF/.exec(text);
  assert.ok(match && Number(match[1]) > 0);
  const damaged = text.replace(/(startxref\s+)\d+(\s+%%EOF)/,
    (_match, prefix, suffix) => prefix + '0' + suffix);
  check('CORRUPT_XREF', await fixture('damaged', Buffer.from(damaged, 'latin1')), 2);
  check('HEADER_ONLY', await fixture('header-only', Buffer.from('%PDF-1.7\n%%EOF\n')), 2);

  const password = await readFile(new URL('./fixtures/password-protected.b64', import.meta.url), 'utf8');
  const protectedPath = await fixture('protected', Buffer.from(password.trim(), 'base64'));
  encrypted('PASSWORD_PROTECTED', protectedPath, 0);
  check('PASSWORD_PROTECTED', protectedPath, 2);

  const emptyUserPassword = join(dir, 'encrypted-empty-user.pdf');
  assert.equal(run(['--encrypt', '', 'synthetic-owner-only', '256', '--', valid, emptyUserPassword]).code, 0);
  encrypted('EMPTY_USER_PASSWORD_ENCRYPTED', emptyUserPassword, 0);
  check('EMPTY_USER_PASSWORD_ENCRYPTED', emptyUserPassword, 0);

  const form = await PDFDocument.create();
  const page = form.addPage([300, 400]);
  const field = form.getForm().createTextField('ordinary');
  field.setText('Example only');
  field.addToPage(page, { x: 20, y: 30, width: 200, height: 30 });
  check('BENIGN_FORM', await fixture('form', await form.save()), 0);

  const active = await PDFDocument.create();
  active.addPage();
  active.addJavaScript('SyntheticAction', 'void 0;');
  await active.attach(new Uint8Array([65, 66, 67]), 'synthetic.txt');
  // Structural correctness is not a content-safety verdict.
  check('ACTIVE_CONTENT_STRUCTURALLY_VALID', await fixture('active', await active.save()), 0);

  const multi = await PDFDocument.create();
  for (let i = 0; i < 50; i++) multi.addPage([612, 792]);
  check('FIFTY_BLANK_PAGES', await fixture('fifty-pages', await multi.save()), 0);
  console.log('QPDF_SYNTHETIC_STRUCTURE_PROBE_PASS');
} finally {
  await rm(dir, { recursive: true, force: true });
}
