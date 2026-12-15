import { createHash } from 'node:crypto';
import { constants, openSync, closeSync, fstatSync, readSync, realpathSync } from 'node:fs';
import { resolve, join, basename } from 'node:path';
import { pathToFileURL } from 'node:url';

const FILES = ['mudra-preview.tar.gz', 'image-id.txt', 'base-image.txt', 'source-commit.txt', 'pr-head.txt'];
const SHA = /^[a-f0-9]{40}$/;
const HASH = /^[a-f0-9]{64}$/;
const IMAGE = /^sha256:[a-f0-9]{64}$/;
const MAX_ARCHIVE = 2 * 1024 ** 3;
const SMALL = 64 * 1024;
function check(ok, reason) {
  if (!ok) throw new Error(reason);
}
function keys(value, expected, reason) {
  check(value !== null && typeof value === 'object' && !Array.isArray(value), reason);
  check(Object.keys(value).sort().join(',') === [...expected].sort().join(','), reason);
}
function match(value, re, reason) {
  check(typeof value === 'string' && re.test(value), reason);
}
function digest(buf) {
  return createHash('sha256').update(buf).digest('hex');
}
function safePath(path) {
  check(typeof path === 'string' && path.length > 0, 'PATH_REQUIRED');
  const absolute = resolve(path);
  check(realpathSync(absolute) === absolute, 'SYMLINK_PATH');
  return absolute;
}
// Local read-only preflight. Never consumes an archive by extracting or executing it.
function readFile(path, max, collect) {
  const fd = openSync(safePath(path), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const before = fstatSync(fd);
    check(before.isFile() && before.size > 0 && before.size <= max, 'FILE_SIZE_OR_TYPE');
    const hash = createHash('sha256');
    const chunks = [];
    const buf = Buffer.alloc(64 * 1024);
    let bytes = 0;
    for (;;) {
      const n = readSync(fd, buf, 0, buf.length, null);
      if (!n) break;
      bytes += n;
      check(bytes <= max, 'FILE_TOO_LARGE');
      const part = buf.subarray(0, n);
      hash.update(part);
      if (collect) chunks.push(Buffer.from(part));
    }
    const after = fstatSync(fd);
    check(bytes === before.size && after.size === before.size &&
      after.mtimeMs === before.mtimeMs && after.ctimeMs === before.ctimeMs, 'FILE_CHANGED');
    return { hash: hash.digest('hex'), data: collect ? Buffer.concat(chunks) : null };
  } finally {
    closeSync(fd);
  }
}
function json(path) {
  const file = readFile(path, SMALL, true);
  return { value: JSON.parse(file.data.toString('utf8')), hash: file.hash };
}
function iso(value) {
  match(value, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/, 'INVALID_TIME');
  const ms = Date.parse(value);
  check(Number.isFinite(ms) && new Date(ms).toISOString() === value, 'INVALID_TIME');
  return ms;
}
function validateManifest(m, revision) {
  keys(m, ['version', 'component', 'sourceCommit', 'prHead', 'ciRun', 'platform',
    'archiveSha256', 'archiveImageId', 'frontendManifestSha256', 'apiContractSha256',
    'routeConfigSha256', 'migrationPlan', 'rollback'], 'MANIFEST_FIELDS');
  check(m.version === 1 && m.component === 'all', 'ONLY_COMBINED_PLAN_SUPPORTED');
  match(m.sourceCommit, SHA, 'SOURCE_COMMIT');
  match(m.prHead, SHA, 'PR_HEAD');
  check(m.sourceCommit === revision, 'REVISION_MISMATCH');
  match(m.ciRun, /^[1-9][0-9]{0,19}$/, 'CI_RUN');
  check(m.platform === 'linux/arm64', 'PLATFORM_MISMATCH');
  match(m.archiveImageId, IMAGE, 'ARCHIVE_IMAGE_ID');
  for (const k of ['archiveSha256', 'frontendManifestSha256', 'apiContractSha256', 'routeConfigSha256']) {
    match(m[k], HASH, 'MANIFEST_DIGEST');
  }
  check(m.migrationPlan === 'none', 'MIGRATIONS_NOT_SUPPORTED');
  keys(m.rollback, ['sourceCommit', 'imageId', 'frontendManifestSha256', 'apiContractSha256',
    'routeConfigSha256'], 'ROLLBACK_FIELDS');
  match(m.rollback.sourceCommit, SHA, 'ROLLBACK_SOURCE');
  match(m.rollback.imageId, IMAGE, 'ROLLBACK_IMAGE');
  for (const k of ['frontendManifestSha256', 'apiContractSha256', 'routeConfigSha256']) {
    match(m.rollback[k], HASH, 'ROLLBACK_DIGEST');
  }
  // First iteration cannot approve API or ingress changes. Actual component
  // compatibility and digest readback remain a separate trusted host check.
  check(m.rollback.apiContractSha256 === m.apiContractSha256, 'API_CHANGE_NOT_SUPPORTED');
  check(m.rollback.routeConfigSha256 === m.routeConfigSha256, 'ROUTE_CHANGE_NOT_SUPPORTED');
}
function validateApproval(a, m, hash, now) {
  keys(a, ['version', 'sourceCommit', 'manifestSha256', 'approvalRecord', 'approvedAt', 'expiresAt'], 'APPROVAL_FIELDS');
  check(a.version === 1 && a.sourceCommit === m.sourceCommit &&
    a.manifestSha256 === hash, 'APPROVAL_BINDING');
  match(a.approvalRecord, /^REL-[A-Z0-9-]{1,64}$/, 'APPROVAL_RECORD');
  const start = iso(a.approvedAt), end = iso(a.expiresAt);
  check(Number.isFinite(now) && start <= now && now < end, 'APPROVAL_NOT_CURRENT');
}
function verifyArchive(directory, m) {
  const dir = safePath(directory);
  const raw = readFile(join(dir, 'SHA256SUMS'), SMALL, true).data.toString('utf8');
  const checksums = new Map();
  for (const line of raw.trimEnd().split('\n')) {
    const match = /^([a-f0-9]{64})  ([a-z0-9.-]+)$/.exec(line);
    check(match && FILES.includes(match[2]) && !checksums.has(match[2]), 'CHECKSUM_LIST');
    checksums.set(match[2], match[1]);
  }
  check(checksums.size === FILES.length, 'CHECKSUM_LIST');
  check(checksums.get(FILES[0]) === m.archiveSha256, 'ARCHIVE_MANIFEST_MISMATCH');
  const metadata = {};
  for (const name of FILES) {
    check(basename(name) === name, 'ARTIFACT_PATH');
    const file = readFile(join(dir, name), name === FILES[0] ? MAX_ARCHIVE : SMALL, name !== FILES[0]);
    check(file.hash === checksums.get(name), 'ARTIFACT_DIGEST_MISMATCH');
    if (file.data) metadata[name] = file.data.toString('utf8').trim();
  }
  check(metadata['source-commit.txt'] === m.sourceCommit, 'ARTIFACT_SOURCE_MISMATCH');
  check(metadata['pr-head.txt'] === m.prHead, 'ARTIFACT_PR_MISMATCH');
  check(metadata['image-id.txt'] === m.archiveImageId, 'ARTIFACT_IMAGE_MISMATCH');
  match(metadata['base-image.txt'], /^node@sha256:[a-f0-9]{64}$/, 'BASE_IMAGE_ID');
}
export function plan({ revision, manifest, approval, artifactDir }, now = Date.now()) {
  match(revision, SHA, 'REVISION_REQUIRED');
  const { value: m, hash } = json(manifest);
  validateManifest(m, revision);
  validateApproval(json(approval).value, m, hash, now);
  verifyArchive(artifactDir, m);
  // A local record is not a signed approval or proof of GitHub/host state.
  return {
    result: 'LOCAL_INPUTS_CONSISTENT',
    sourceCommit: revision,
    component: 'all',
    platform: m.platform,
    manifestSha256: hash,
    ciRun: m.ciRun,
    archiveSha256: m.archiveSha256,
    activationAllowed: false,
    outstanding: ['VERIFY_OWNER_APPROVAL_AND_CI', 'VERIFY_ARTIFACT_IMAGE_AND_FRONTEND',
      'VERIFY_HOST_GUARD_COST_AND_RESOURCES', 'REHEARSE_TRANSFER_AND_ROLLBACK']
  };
}
function args(argv) {
  const flags = new Map([
    ['--revision', 'revision'], ['--manifest', 'manifest'], ['--approval', 'approval'],
    ['--artifact-dir', 'artifactDir'], ['--component', 'component']
  ]);
  const out = {};
  check(argv.length === 10, 'USAGE');
  for (let i = 0; i < argv.length; i += 2) {
    const key = flags.get(argv[i]);
    check(key && !Object.hasOwn(out, key) && argv[i + 1] && !argv[i + 1].startsWith('--'), 'USAGE');
    out[key] = argv[i + 1];
  }
  check(out.component === 'all', 'ONLY_COMBINED_PLAN_SUPPORTED');
  return out;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    console.log(JSON.stringify(plan(args(process.argv.slice(2))), null, 2));
  } catch {
    // Do not echo paths, manifest contents, environment or provider data.
    console.error('DEPLOY_PLAN_REFUSED: invalid or unavailable local inputs; no host changes.');
    process.exitCode = 1;
  }
}
