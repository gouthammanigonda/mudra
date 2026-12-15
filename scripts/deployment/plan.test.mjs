import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, realpathSync, writeFileSync, readFileSync, rmSync, symlinkSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { plan } from './plan.mjs';

const h = value => createHash('sha256').update(value).digest('hex');
const rev = 'a'.repeat(40);
const now = Date.parse('2026-12-15T14:30:00.000Z');
function fixture(t) {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), 'mudra-deploy-fixture-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const inputs = { revision: rev, manifest: join(dir, 'manifest.json'),
    approval: join(dir, 'approval.json'), artifactDir: dir };
  const files = {
    'mudra-preview.tar.gz': 'synthetic archive bytes',
    'image-id.txt': 'sha256:' + 'b'.repeat(64) + '\n',
    'base-image.txt': 'node@sha256:' + 'c'.repeat(64) + '\n',
    'source-commit.txt': rev + '\n',
    'pr-head.txt': 'd'.repeat(40) + '\n'
  };
  for (const [name, contents] of Object.entries(files)) writeFileSync(join(dir, name), contents);
  const checksums = Object.entries(files).map(([name, contents]) => h(contents) + '  ' + name).join('\n') + '\n';
  writeFileSync(join(dir, 'SHA256SUMS'), checksums);
  const manifest = { version: 1, component: 'all', sourceCommit: rev, prHead: 'd'.repeat(40),
    ciRun: '123', platform: 'linux/arm64', archiveSha256: h(files['mudra-preview.tar.gz']),
    archiveImageId: files['image-id.txt'].trim(), frontendManifestSha256: 'e'.repeat(64),
    apiContractSha256: 'f'.repeat(64), routeConfigSha256: '1'.repeat(64), migrationPlan: 'none',
    rollback: { sourceCommit: '2'.repeat(40), imageId: 'sha256:' + '3'.repeat(64),
      frontendManifestSha256: '4'.repeat(64), apiContractSha256: 'f'.repeat(64),
      routeConfigSha256: '1'.repeat(64) } };
  const approval = { version: 1, sourceCommit: rev, manifestSha256: '', approvalRecord: 'REL-TEST-01',
    approvedAt: '2026-12-15T14:00:00.000Z', expiresAt: '2026-12-15T15:00:00.000Z' };
  function save() {
    const raw = JSON.stringify(manifest);
    writeFileSync(inputs.manifest, raw);
    approval.manifestSha256 = h(raw);
    writeFileSync(inputs.approval, JSON.stringify(approval));
  }
  save();
  return { dir, inputs, manifest, approval, save, checksums };
}

test('consistent inputs produce a deterministic non-activation plan', t => {
  const f = fixture(t);
  const a = plan(f.inputs, now);
  assert.equal(a.result, 'LOCAL_INPUTS_CONSISTENT');
  assert.equal(a.activationAllowed, false);
  assert.deepEqual(a, plan(f.inputs, now));
  assert.ok(a.outstanding.includes('VERIFY_OWNER_APPROVAL_AND_CI'));
});
for (const [name, change, error] of [
  ['wrong revision', f => { f.inputs.revision = '9'.repeat(40); }, /REVISION_MISMATCH/],
  ['wrong platform', f => { f.manifest.platform = 'linux/amd64'; f.save(); }, /PLATFORM_MISMATCH/],
  ['frontend only', f => { f.manifest.component = 'fe'; f.save(); }, /ONLY_COMBINED/],
  ['backend only', f => { f.manifest.component = 'be'; f.save(); }, /ONLY_COMBINED/],
  ['migration', f => { f.manifest.migrationPlan = 'apply'; f.save(); }, /MIGRATIONS/],
  ['API mismatch', f => { f.manifest.apiContractSha256 = '7'.repeat(64); f.save(); }, /API_CHANGE/],
  ['route mismatch', f => { f.manifest.routeConfigSha256 = '7'.repeat(64); f.save(); }, /ROUTE_CHANGE/],
  ['unknown manifest field', f => { f.manifest.secret = 'synthetic'; f.save(); }, /MANIFEST_FIELDS/],
  ['expired approval', f => { f.approval.expiresAt = '2026-12-15T14:30:00.000Z'; f.save(); }, /APPROVAL_NOT_CURRENT/],
  ['future approval', f => { f.approval.approvedAt = '2026-12-15T14:31:00.000Z'; f.save(); }, /APPROVAL_NOT_CURRENT/],
  ['changed manifest', f => { writeFileSync(f.inputs.manifest, readFileSync(f.inputs.manifest, 'utf8') + '\n'); }, /APPROVAL_BINDING/],
  ['changed archive', f => { writeFileSync(join(f.dir, 'mudra-preview.tar.gz'), 'tampered'); }, /ARTIFACT_DIGEST_MISMATCH/],
  ['duplicate checksum', f => { writeFileSync(join(f.dir, 'SHA256SUMS'), f.checksums + f.checksums); }, /CHECKSUM_LIST/],
  ['path traversal checksum', f => { writeFileSync(join(f.dir, 'SHA256SUMS'), f.checksums.replace('image-id.txt', '../image-id.txt')); }, /CHECKSUM_LIST/],
  ['wrong CI source', f => { f.manifest.prHead = '8'.repeat(40); f.save(); }, /ARTIFACT_PR_MISMATCH/],
  ['symlink artifact', f => { const p = join(f.dir, 'image-id.txt'); unlinkSync(p); symlinkSync(f.inputs.manifest, p); }, /SYMLINK_PATH/],
  ['missing approval', f => { unlinkSync(f.inputs.approval); }, /ENOENT/]
]) {
  test('refuses ' + name, t => {
    const f = fixture(t);
    change(f);
    assert.throws(() => plan(f.inputs, now), error);
  });
}
test('CLI rejects apply and does not echo supplied paths', () => {
  const child = spawnSync(process.execPath, [fileURLToPath(new URL('./plan.mjs', import.meta.url)),
    '--apply', '/private/synthetic-secret'], { encoding: 'utf8' });
  assert.equal(child.status, 1);
  assert.match(child.stderr, /DEPLOY_PLAN_REFUSED/);
  assert.doesNotMatch(child.stderr + child.stdout, /synthetic-secret/);
});
