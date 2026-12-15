# Mudra release operator runbook

**Revision:** v0.1 — 2026-12-16 IST  
**Scope:** existing Oracle ARM64 identity-only public preview, DEP-AUTO DA-01–06.  
**Status:** preparation and isolated rehearsal available; production apply blocked.

This is the operational command guide, not release authorization. Read the
[deployment strategy](../docs/03-architecture/DEPLOYMENT_STRATEGY.md),
[project status](../docs/04-planning/PROJECT_STATUS.md),
[branch policy and agent instructions](../AGENTS.md) and
[REL-AUTH-01 release evidence](preview/RELEASE.md) before operating.
The original release-specific runbook remains authoritative for the approved identity
preview and its information-only fallback. No new route, provider, infrastructure,
migration, paid usage or release is approved by this document.

## 1. Command availability

| Command or operation | Status | Effect |
| --- | --- | --- |
| Signing key generation and fingerprint readback | Owner-only, available | Local files only |
| Exact owner public-key enrollment | Pending actual public key and review | Separate protected PR; no private key |
| gh workflow run identity-preview.yml | Available | Build/export on GitHub main; no host activation |
| pnpm deploy:plan | Available | Read-only local consistency |
| pnpm deploy:verify-artifact | Available | Read-only authenticated GitHub artifact/ZIP verification |
| pnpm deploy:verify-components | Available | Read-only archive, loaded image and frontend comparison |
| pnpm deploy:all prepare | Available | Combines the above checks |
| pnpm deploy:all inventory | Available | Read-only pinned SSH inventory |
| pnpm deploy:all rehearse | Available | Synthetic local fixtures |
| pnpm deploy:all rehearse --systemd | Disposable GitHub-hosted Linux CI only | Real isolated Docker/systemd lifecycle |
| pnpm deploy:all authorize | Verifier implemented; owner signer unenrolled | Read-only verification; fails closed until enrollment |
| Live combined apply / remote recovery / approval consumption | Pending | No supported live CLI |
| pnpm deploy:fe / pnpm deploy:be | Pending | Do not run or invent flags |

Successful preparation and signature verification always deny activation
with the literal JSON field `activationAllowed: false`. Never interpret a
synthetic approval-shaped input, a green CI check, a GitHub comment or a
maintenance approval as permission to deploy.

## 2. Prerequisites and branch checks

Use the existing operator Mac, repository checkout, local Docker context
and authenticated GitHub CLI. Use Node 24, pnpm 10.11.0, Python 3 and OpenSSH
with detached signature support. No new cloud account, registry, runner,
SSH grant or secret in GitHub Actions is needed.

```sh
cd "$HOME/My Apps/Full-stack/mudra"
git status --short
git fetch origin main develop
git rev-parse origin/main
git rev-parse origin/develop
node --version
pnpm --version
python3 --version
ssh -V
gh auth status --hostname github.com
docker context show
```

Stop if the worktree is dirty or the checkout is not the reviewed tooling
revision. Use a clean dedicated worktree rather than discarding work.
Confirm the Docker context is local, not Oracle, before loading images.
FE/BE development stays on develop; promote tested application changes
through a protected develop-to-main PR. Deployment-only PRs target main,
then synchronize into develop. Do not build on Oracle, delete permanent
branches, force-push or bypass required checks.

## 3. One-time owner signing key setup

The owner approved the independent Ed25519 signing-key approach on
2026-12-16 at 01:05 IST ([decision](https://github.com/gouthammanigonda/mudra/pull/93#issuecomment-7747353745)).
The owner must execute the following personally, in a trusted local terminal
not controlled by automation. Do not reuse the Oracle login key, store the
key inside the repository or allow an agent to operate the signing key.

```sh
mkdir -p "$HOME/.mudra/release-signing"
chmod 700 "$HOME/.mudra/release-signing"
```

Generate only if neither key file already exists:

```sh
(
  set -eu
  key="$HOME/.mudra/release-signing/owner_ed25519"
  if [ -e "$key" ] || [ -e "$key.pub" ] || [ -L "$key" ] || [ -L "$key.pub" ]; then
    printf '%s\n' 'Existing key or symlink: stop; do not overwrite.' >&2
    exit 1
  fi
  umask 077
  ssh-keygen -t ed25519 -f "$key" -C "mudra-release-owner"
  chmod 600 "$key"
)
```

Enter a strong passphrase interactively; do not put it in a command,
environment variable, chat, transcript or Git. Never share the private
key file or its contents, even with a deployment agent.

Read only the public key and fingerprint:

```sh
cat "$HOME/.mudra/release-signing/owner_ed25519.pub"
ssh-keygen -lf "$HOME/.mudra/release-signing/owner_ed25519.pub" -E sha256
```

Expected: an ssh-ed25519 public key line and a SHA256 fingerprint. Supply
only these public values for enrollment. Review the exact fingerprint
and candidate PR before pinning the two-field public key in
[release_authorization.py](../scripts/deployment/release_authorization.py).
The verifier currently has OWNER_PUBLIC_KEY set to None. Do not replace it
locally, pass a caller-selected key, add this key to Oracle authorized_keys,
or enroll the private key in an agent or CI secret store.

### Rotation, compromise and loss

Keep an owner-controlled encrypted backup separate from the repository
and operator automation. If the key is lost, suspected compromised or
requires rotation, stop releases, invalidate pending approvals through
the reviewed revocation mechanism once implemented, and review an exact
trust-anchor change and new fingerprint via a protected PR. Do not fall
back to GitHub comments, the SSH login key or unsigned JSON. Revocation
and durable one-time consumption are not implemented yet. The signature
gate protects the reviewed release path, not arbitrary administrator
access to Oracle.

## 4. Prepare a release artifact

Do this only for a meaningful eligible release, not merely because a
previous artifact will expire. Set REV to the full verified main revision
and confirm it is still current. Check the exact revision's applicable
CI, including any required integration/release checks. For application
changes, verify the relevant feature and security gates; current live
scope is identity only. A change to main after export requires fresh
exact-main preparation for the next candidate.

The dispatch below builds and tests; it does not deploy.

```sh
REV="$(git rev-parse origin/main)"
gh workflow run identity-preview.yml --ref main -f expected_revision="$REV"
gh run list --workflow identity-preview.yml --branch main --event workflow_dispatch
```

Select the successful first-attempt run with exactly that revision.
Set RUN_ID and ARTIFACT_ID to the verified decimal IDs (do not paste
placeholder values). Confirm workflow, repository, branch, source SHA,
success, artifact name mudra-preview-arm64-$REV, expiry, digest and
run linkage using:

```sh
gh api --hostname github.com "repos/gouthammanigonda/mudra/actions/runs/$RUN_ID"
gh api --hostname github.com "repos/gouthammanigonda/mudra/actions/runs/$RUN_ID/artifacts"
```

Create a fresh private working directory outside the repository. Keep
the original ZIP intact, not just the extracted files.

```sh
umask 077
WORK="$(mktemp -d "$HOME/.mudra-release.XXXXXXXX")"
gh api --hostname github.com \
  "repos/gouthammanigonda/mudra/actions/artifacts/$ARTIFACT_ID/zip" \
  > "$WORK/original.zip"
```

Expected artifact inventory: mudra-preview.tar.gz, image-id.txt,
base-image.txt, source-commit.txt, pr-head.txt and SHA256SUMS.
GitHub retention is one day. An expired artifact does not affect the
live application; generate a fresh one when eligible.

### Manifest and local consistency input

Form manifest.json from independently verified CI, canonical frontend
digest and live rollback identities; do not copy previous release hashes
or invent values. Inspect bounded ZIP metadata in isolation without
executing or loading content, then verify the original ZIP before extracting
or loading it. The frontend digest can be independently obtained from the
exact CI archive/readback evidence and must be confirmed from the local
Docker copy. The exact schema is in the [planner](../scripts/deployment/plan.mjs).

| Manifest v1 field(s) | Required value |
| --- | --- |
| version, component, platform | 1, all, linux/arm64 |
| sourceCommit, prHead | Same exact main SHA for a dispatch |
| ciRun | Decimal string |
| archiveSha256, archiveImageId | Exact archive SHA-256 and CI image identity (sha256: prefix on image ID) |
| frontendManifestSha256 | Canonical sorted GNU-style file manifest digest |
| apiContractSha256, routeConfigSha256 | Reviewed exact API and route digests |
| migrationPlan | none; no migration supported |
| rollback | sourceCommit, imageId, frontendManifestSha256, apiContractSha256, routeConfigSha256 of the verified previous release |

Rollback API and route digests must equal the candidate's. A digest
equality claim is not sufficient without actual compatibility readback.

The existing planner also expects a local consistency-record JSON with
exact keys version (1), sourceCommit, manifestSha256 (raw manifest file
hash), approvalRecord (REL- identifier), approvedAt and expiresAt
(UTC ISO 8601 milliseconds). This record is not owner authorization.
Do not claim approval based on it. Use a private preparation record
and keep it distinct from the actual signed record described below.

Set MANIFEST to the absolute path of the completed manifest, CONSISTENCY
to the local consistency record, and run:

```sh
pnpm deploy:verify-artifact \
  --manifest "$MANIFEST" \
  --artifact-id "$ARTIFACT_ID" \
  --zip "$WORK/original.zip"
```

Expected: GITHUB_ARTIFACT_PROVENANCE_VERIFIED, matching source/run/ZIP
and archive digests, activationAllowed false. Stop on any refusal.
Only then extract the verified ZIP into a new private directory using
a trusted ZIP utility; preserve its original six entries and checksum
file. For example, in the same trusted local terminal:

```sh
mkdir "$WORK/artifact"
unzip "$WORK/original.zip" -d "$WORK/artifact"
pnpm deploy:plan --revision "$REV" --component all \
  --manifest "$MANIFEST" --approval "$CONSISTENCY" \
  --artifact-dir "$WORK/artifact"
```

Expected: LOCAL_INPUTS_CONSISTENT with activationAllowed false.
No host changes. Do not extract a ZIP that has failed verification.

### Loaded image and static readback (local Docker only)

Check the current context and use a disposable local Docker context
with no production containers. Loading an image can change local tags;
do not replace an existing unrelated image tag. After verifying the
archive, load it without running the application; use a stopped container
to copy the exact static files:

```sh
(
  set -eu
  image="mudra-preview:$REV"
  if docker image inspect "$image" >/dev/null 2>&1; then
    printf '%s\n' 'Tag already exists: use a clean disposable context.' >&2
    exit 1
  fi
  docker load -i "$WORK/artifact/mudra-preview.tar.gz"
  mkdir "$WORK/web"
  cid="$(docker create --network none "$image")"
  trap 'docker rm "$cid" >/dev/null' EXIT
  docker cp "$cid:/app/preview-web/." "$WORK/web"
  docker image inspect "$image" \
    --format '{"Id":{{json .Id}},"Os":{{json .Os}},"Architecture":{{json .Architecture}},"RootFS":{{json .RootFS}},"Config":{"User":{{json .Config.User}},"WorkingDir":{{json .Config.WorkingDir}},"Cmd":{{json .Config.Cmd}},"Entrypoint":{{json .Config.Entrypoint}}}}' \
    > "$WORK/inspect.json"
)
pnpm deploy:verify-components \
  --manifest "$MANIFEST" \
  --archive "$WORK/artifact/mudra-preview.tar.gz" \
  --inspect-json "$WORK/inspect.json" \
  --frontend-dir "$WORK/web"
```

Expected: LOCAL_COMPONENT_READBACK_MATCH, linux/arm64 identity,
matching ordered layer descriptors, canonical frontend digest and file
count. The verifier is not an independent uncompressed-layer byte hash.
No production data, mounts, provider credentials or container start.

## 5. Combined preparation and host readback

```sh
pnpm deploy:all prepare \
  --revision "$REV" --manifest "$MANIFEST" \
  --approval "$CONSISTENCY" --artifact-dir "$WORK/artifact" \
  --zip "$WORK/original.zip" --artifact-id "$ARTIFACT_ID" \
  --inspect-json "$WORK/inspect.json" --frontend-dir "$WORK/web"
```

Expected: COMBINED_PREPARATION_VERIFIED, activationAllowed false.
The individual verifiers above are useful for first preparation or
diagnosis; use the combined command for the final consistent snapshot.
Do not repeat successful provider or browser checks unnecessarily.

Set ORACLE_IDENTITY to the absolute canonical path of the existing
restricted Oracle SSH login key, not the release-signing key. Host key
verification must already be established through the existing trusted
operator configuration. Never disable strict host-key checking.

```sh
pnpm deploy:all inventory --identity-file "$ORACLE_IDENTITY"
```

Expected: ORACLE_READ_ONLY_INVENTORY activationAllowed=false, ARM64,
four active reviewed units, NeedDaemonReload=no, running image and
canonical static and route digest. Inventory alone does not prove all
host compatibility requirements. Independently review current loaded
definitions, effective guard, private runtime launch/env-file match
without revealing values, TLS/loopback, migration ledger, bounded
capacity, previous image and static identities, and current COST-01.

Oracle systemd maintenance was separately authorized and completed
without service restarts ([PR #90](https://github.com/gouthammanigonda/mudra/pull/90)).
If the reload flag returns, stop and review fresh drift; do not reload
or restart automatically on a new discrepancy.

Local rehearsal and tests:

```sh
pnpm deploy:all rehearse
pnpm test:deployment
python3 -m unittest discover -s scripts/deployment -p 'test_*.py'
pnpm preflight:full
```

Use the existing CI for real disposable Docker/systemd rehearsal.
Do not invoke the --systemd option on Oracle or a self-hosted runner.
Successful rehearsal is not a hosted release test.

## 6. Review and sign the exact release (pending signer enrollment)

Do not sign anything until the owner has reviewed the exact release,
including CI, public scope, host/ledger compatibility, fresh cost
eligibility, rollback plan, bounded restart window and evidence.
No actual key is enrolled yet. Signing is distinct from signing in to
Mudra or signing an end-user document.

The strict signed authorization JSON v1 contains exactly:

| Field(s) | Required value |
| --- | --- |
| version, scope, repository, target | 1, public-combined, gouthammanigonda/mudra, mudra-goutham.duckdns.org |
| releaseId | Unique REL- identifier |
| sourceCommit, ciRun, artifactId | Exact candidate SHA and decimal strings |
| manifestSha256, archiveSha256 | Exact raw manifest and archive digests |
| hostEvidenceSha256, costEvidenceSha256 | Hashes of reviewed evidence files |
| approvedAt, expiresAt | UTC ISO 8601 milliseconds; approval current, maximum 24 hours, artifact also unexpired |

All digests are lowercase hexadecimal without prefix (except image IDs
inside the manifest). The manifest digest binds the rollback target too.
Use only sanitized evidence files. Keep the exact bytes unchanged after
owner review. No current release has been approved by this document.

Once enrollment is complete and a real release is ready for approval,
the owner alone executes the detached signing command in a trusted
terminal. Set AUTHORIZATION to the absolute path of the reviewed
authorization JSON and ensure no signature already exists:

```sh
ssh-keygen -Y sign \
  -f "$HOME/.mudra/release-signing/owner_ed25519" \
  -n mudra-public-release-v1 \
  "$AUTHORIZATION"
```

Expected: detached file at the authorization path plus .sig. No SSH
login permission is granted. Do not modify the signed JSON, reuse a
previous signature or give an agent the passphrase.

Set HOST_EVIDENCE and COST_EVIDENCE to the exact reviewed evidence
files. After enrollment, the operator can run:

```sh
pnpm deploy:all authorize \
  --revision "$REV" --manifest "$MANIFEST" \
  --approval "$CONSISTENCY" --artifact-dir "$WORK/artifact" \
  --zip "$WORK/original.zip" --artifact-id "$ARTIFACT_ID" \
  --inspect-json "$WORK/inspect.json" --frontend-dir "$WORK/web" \
  --authorization "$AUTHORIZATION" --signature "$AUTHORIZATION.sig" \
  --host-evidence "$HOST_EVIDENCE" --cost-evidence "$COST_EVIDENCE"
```

Expected after enrollment: OWNER_RELEASE_SIGNATURE_VERIFIED and
activationAllowed false. Before enrollment, the CLI refuses. A valid
signature binds evidence bytes, not their truth or current eligibility.
Recheck freshness and revocation/consumption under the eventual remote
activation lock. Do not use the current read-only authorize command
as live apply.

## 7. Activation and rollback (not executable yet)

The intended combined operator flow is verify fresh authority, acquire
the release lock, verify the remote tooling/artifact and active rollback
identity, consume approval exactly once, stage candidate image/static,
record durable intent, stop the two ingress services and API in order,
switch verified slots, start API before ingress, then verify readiness
and approved public smoke before committing. On compatible failure,
restore prior container and static files and verify prior readiness.
Unresolved intent blocks further activation; preserve it and halt for
review. No migration or unconditional database rollback.

Live execution, approval consumption/revocation, boot recovery and
safe retained-slot disposition still require implementation and review.
Independent frontend/backend commands additionally require compatibility
and component-specific rollback proof. Do not directly import the
adapter and invoke mutation functions as a substitute for the missing
authorized entry point. Do not manually rename containers/static folders,
delete a journal or remove retained rollback resources to bypass checks.

The original information-only fallback remains documented in
[REL-AUTH-01](preview/RELEASE.md); it is not the same as combined
application rollback. Use it only under the applicable authorized
recovery procedure.

## 8. Troubleshooting and post-release checklist

| Condition | Action |
| --- | --- |
| Artifact expired or unavailable | Dispatch fresh exact eligible main; no rush to deploy |
| Digest, image, layer or frontend mismatch | Stop; verify original source and artifact |
| Host-key mismatch | Stop; independently verify identity; never bypass |
| NeedDaemonReload=yes or guard drift | Stop; obtain narrow maintenance approval if required |
| Signing key not enrolled or signature invalid | Stop; review exact signer/record, no fallback |
| Cost posting missing or nonzero | Stop public activation; resolve COST-01 |
| Pending recovery or unknown slot identity | Preserve evidence; no new apply |
| CI failure or stale integration base | Resolve actual cause and verify fresh exact candidate |

For each future authorized release record exact source and artifact,
manifest, owner approval, actual CI and host checks, previous/current
component identities, start/end times, readiness, public URL and rollback
outcome. Verify public sign-in and anonymous same-origin session,
approved route denials, private readiness, guard and listener isolation,
and targeted browser checks. Run provider email only if relevant and
explicitly authorized; no destructive production suites or credentials
in logs. Retain previous compatible release until reviewed cleanup.

COST-01: review existing Oracle allocations and posted costs, confirm
the posting window covers the previous release, and record the sanitized
verdict. The original release's follow-up is due from 2026-12-16
19:20 IST. Do not infer zero future charges from a previous zero balance
or a soft budget alert. Stop if eligibility cannot be established.

Update this runbook, governing deployment strategy and project status
at every meaningful deployment tooling change. Mark commands pending
until implemented, tested and reviewed; record actual executed checks
separately from example commands.
