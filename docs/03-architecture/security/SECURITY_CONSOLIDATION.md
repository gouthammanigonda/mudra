# Mudra — Consolidated security reconciliation

[Design system](../../../design-reference/design-system.html) · [26 screens](../../../design-reference/index.html)

DOC-025 v0.1 · WP-0303 Batch 04 closeout review · 2026-12-06 IST · Accepted under delegated technical authority · Product owner accountable · Design only

Governing: [Identity](IDENTITY_AND_SESSIONS.md), [Authorization](DOCUMENT_AUTHORIZATION.md), [Storage](PRIVATE_STORAGE.md), [Threat model](THREAT_MODEL.md), [Physical schema](../database/PHYSICAL_SCHEMA.md), [Consistency](../database/CONSISTENCY_CONTRACTS.md), [API](../API_CONTRACTS.md), [OpenAPI](../openapi.json), [Business rules](../../01-product/BUSINESS_RULES.md).

## REC-01 — Restricted delivery secrets and guest sessions
Reconcile previously approved notification_secret and last_activity_at in next physical revision. notification_secret: notification_id ID PK, grant_id ID, ciphertext VARBINARY(512), nonce BINARY(12), auth_tag BINARY(16), key_version V(64) ASCII binary, expires_at T, created_at T. Composite FK(notification_id,grant_id) to notification unique(id,grant_id), non-null grant; RESTRICT. Grant scope inherited from existing notification composite FK. Unique(key_version,nonce); random fresh nonce with collision retry before commit, key usage bounds and non-reuse across deleted rows require crypto review; unique constraint alone cannot ensure lifetime uniqueness. Canonical versioned AAD binds notification ID, grant ID, purpose, generation; reject mismatch before sending. Current grant checked before decrypt/send; provider accept/terminal/revoke or earlier of 24h and grant expiry deletes ciphertext; provider retries same logical key; no guarantee exactly once. Separate keys from database, separate restricted service credentials; key rotation and restore drills pending. Auth verification/reset tokens are library-owned and need equivalent safe delivery review; do not force them into grant-specific table. recipient_session.last_activity_at T nonnull initialized on exchange, monotonic server time, conditional update only for valid authorized activity; 24h idle and absolute grant cutoff. No background polling or heartbeat extending inactivity by itself; precise qualifying activity to test. Index(grant_id,expires_at) retained, candidate expiry/activity index measured. 26 application tables after these reconciliations; not executable DDL.

## REC-02 — Abuse controls and restore ledger
Recommend one additional rate_limit_counter table (27 application tables if approved): scope_digest H, policy V(48), window_start T, count U, expires_at T, PK(policy,scope_digest,window_start), IX(expires_at). HMAC identifiers with separate key; atomic increments and bounded fixed-window counters; approved thresholds remain provisional; fixed windows allow boundary bursts, use stricter rolling enforcement where security assessment requires; owner resend/retry limits remain exact rolling 24h via existing transactional operations, not this counter. Generic responses and proxy trust validation. No raw IP/email in counter; expiry cleanup. Alternative process-local limits inadequate across restarts/replicas. Restore purge ledger must survive database rollback independently; propose append-only durable external ledger of opaque document IDs, purge generation and UTC time, written durably before irreversible deletion, replay before opening restored service; fail closed if ledger unavailable or incomplete. No sensitive content; retain at least maximum restorable backup horizon plus recovery margin (exact duration and provider in WP-0304). Ledger write/replay and consistency design must be verified before G3, no claim of atomic cross-system write. Existing DB purge fence remains authoritative for live traffic; no extra ledger DB table now. Account deletion operator workflow and backup/key disposal pending deployment review.

## REC-03 — Explicit guest logout and context
Recommend one new operation POST /api/v1/recipient/access/logout, bringing inventory to 46 only after approval. Guest-only session, strict Origin and CSRF, revoke current session server-side, expire guest cookie, no effect on account cookie or other sessions/grant. Idempotent 204 when already absent/expired, reject invalid cross-origin requests even without session. Clear guest caches and rendered resources; failed network request does not establish revocation. Existing recipient endpoints require X-Mudra-Access-Context: account or guest; selector not authority, missing/invalid rejected, no fallback or union; account owner endpoints always account-only, exchange explicitly guest bootstrap. Context selection client-local, no new switch endpoint; recipient GET context resolves selected identity. Guest cookies independent; same-origin secure HttpOnly host-only SameSite=Lax; exact Better Auth names and guest cookie config verified before G3. Proposed application CSRF mechanism: strict allowed Origin plus required non-simple X-Mudra-CSRF header with session-bound token returned by authorized context/bootstrap; for first exchange use strict Origin plus non-simple custom header and JSON content type, no existing session required; do not accept arbitrary origins or simple form submission. Exact bootstrap contract and library auth hooks require pinned feasibility; no new CSRF endpoint assumed. Reconcile OpenAPI security schemes, conditional headers, logout, response errors and matrix after approval; no literal provisional cookies in implementation.

## REC-04 — Correct projections and protected delivery
DOC-024 groups getDocumentsById with registered owner/verified recipient, but approved DOC-019 owner detail is owner-only. Correct matrix to separate getDashboard/getDocuments (authorized registered relationships) from getDocumentsById (owner only); recipient detail via recipient context. No widening of approved access. Final-only grant cannot access original or mark; final bytes only Completed and retained. Preserve approved proxy/no-store, single-range support conditional on PDF.js fixtures; propose 206 with Content-Range/Accept-Ranges and 416 with unsatisfied range only on supported binary routes; no public URL and no precompletion download action. Exact page rendering format and actual range support pending feasibility, no unconditional contract claim. Generic 404 inaccessible IDs, 401 missing/invalid context, 403 visible forbidden action, 409 eligible conflict, no sensitive errors. Verify per-operation roles and lifecycle, including finalizing/failure and current grant. No field-level encryption of signing values/mark text initially beyond encrypted DB/backups and least privilege; recommend conditional acceptance only for synthetic portfolio demo, no real confidential data, threat of readable DB exports acknowledged. Reopen if real sensitive data, provider risk or threat model warrants; application encryption adds key recovery and query complexity and does not protect compromised application. Notification secrets still application encrypted, no change.

## REC-05 — Closeout boundaries and verification
After REC approval, update physical schema/logical model/consistency/API/OpenAPI, identity/authorization/storage cross-references, threat matrix, status/index/graph and ADRs. Expected 27 application tables and 46 operations (excluding Better Auth), subject to explicit REC-02/03 approval. Do not mark schema migration executed. Independent OpenAPI standards validation, exact error/role/schema checks, actual pinned Better Auth and generated migrations, CSRF/session/link compatibility, PDF/mark fixtures, provider security/cost/privacy, AI feasibility, backup/purge ledger recovery remain tracked for WP-0304/G3 or implementation as appropriate. Security direction closeout after reconciliation, not runtime certification. Test cases cover all operation IDs and auth/worker boundaries, races, quota limits, encrypted delivery key lifecycle, restore replay and access isolation. Critical disclosure, unauthorized signing, corrupt publication and data loss block release. No paid provisioning, no production code before G3.

## Approval
REC-01 secret/session schema details; REC-02 durable counters and independently recoverable purge ledger direction; REC-03 guest logout and explicit context/CSRF direction; REC-04 correct owner projection, protected delivery and conditional no additional signing-value encryption for synthetic demo; REC-05 closeout and retained verification obligations. These are proposals; no new public operation or physical schema changes applied by this document.


## Reconciliation record
REC-01–05 accepted by engineering lead under owner delegation, not individual owner review. ADR-089–093. Physical/logical/consistency/API contracts updated; OpenAPI 46 operations. 27 application tables excluding Better Auth. Exact cookie/CSRF bootstrap, PDF transport, provider and ledger feasibility remain G3 blockers. No runtime validation. [Next: test strategy](../TEST_STRATEGY.md).

<!-- mudra-graph
[
  {
    "id": "DOC-025",
    "type": "document",
    "title": "Consolidated security reconciliation",
    "edges": [
      {
        "to": "DOC-021",
        "type": "depends_on"
      },
      {
        "to": "DOC-022",
        "type": "depends_on"
      },
      {
        "to": "DOC-023",
        "type": "depends_on"
      },
      {
        "to": "DOC-024",
        "type": "depends_on"
      },
      {
        "to": "DOC-017",
        "type": "depends_on"
      },
      {
        "to": "DOC-018",
        "type": "depends_on"
      },
      {
        "to": "DOC-019",
        "type": "depends_on"
      },
      {
        "to": "DOC-008",
        "type": "depends_on"
      },
      {
        "to": "REQ-001",
        "type": "relates_to"
      },
      {
        "to": "REQ-002",
        "type": "relates_to"
      },
      {
        "to": "REQ-003",
        "type": "relates_to"
      },
      {
        "to": "REQ-004",
        "type": "relates_to"
      },
      {
        "to": "REQ-008",
        "type": "relates_to"
      },
      {
        "to": "REQ-012",
        "type": "relates_to"
      },
      {
        "to": "REQ-013",
        "type": "relates_to"
      },
      {
        "to": "REQ-015",
        "type": "relates_to"
      },
      {
        "to": "REQ-017",
        "type": "relates_to"
      },
      {
        "to": "REQ-019",
        "type": "relates_to"
      },
      {
        "to": "REQ-020",
        "type": "relates_to"
      },
      {
        "to": "REQ-021",
        "type": "relates_to"
      }
    ]
  }
]
-->


## CR-002 — owner-approved recovery gate amendment
CR-002 v0.1 RCV-01–03 approved by product owner (2026-12-07 IST, 2026-12-06 21:32:51 UTC, explicit go-ahead following review), proposal commit 485e60403e60aca77370abf281d77422d57d6ae0; implementation and F-01/F-02 acceptance remain pending.
See [approved CR-002](../../04-planning/PROJECT_STATUS.md#cr-002) for exact contract. The baseline now includes 28 application tables plus four library tables; 46 Mudra REST operations unchanged. Library-owned hashing, token validation and sessions remain; controlled latest-only digest gate, atomic single-use claim, fail-closed ambiguous results, fixed same-origin confirmation and no raw-token logging. No new public payload contract or UI change approved. Historical counts and approvals remain historical. Verify issuance/consumption ordering, expiry, replay, account isolation, delivery, revocation and raw-route bypass before enabling recovery.

## Approved recovery HTTP contract v0.1 — 2026-12-07 IST
Recovery HTTP contract v0.1 HTTP-REC-01–04 explicitly approved by product owner 2026-12-07 IST (2026-12-06 23:11:48 UTC), against proposal commit `f193340cf48f8f0c681f237698dc068122998d7e`. [Exact approved contract](../../04-planning/PROJECT_STATUS.md#recovery-http-contract-v01--f-02-review-approved). Four controlled /api/auth recovery/verification operations separate from unchanged 46 /api/v1 operations; token-only fragment, explicit POST confirmation, authenticated verification resend with session-bound CSRF, public bootstrap header and generic responses. No raw library bypass. No schema, scope, visual or paid provider change. Implementation and acceptance pending; F-01/F-02 remain binding.

## Approved core authentication HTTP contract v0.1 — 2026-12-07 IST
Core authentication HTTP contract v0.1 CORE-01–03 explicitly approved by product owner 2026-12-07 IST (2026-12-07 17:03:27 UTC), against proposal commit `50e7f00034914775a86caa219616723dcdf58da6`. [Exact approved contract](../../04-planning/PROJECT_STATUS.md#core-authentication-http-contract-v01--f-02-review-approved). Four controlled core operations, standard safe envelopes, session-bound CSRF bootstrap on existing session read and independent logout; Option A immediate registration/session with narrowly accepted residual duplicate-signup enumeration risk and provisional durable quotas. This exception is limited to signup; generic password recovery and login protections remain mandatory. Four recovery operations and 46 domain operations unchanged. Implementation/acceptance pending; F-01/F-02 remain binding.

## Approved registered session activity — 2026-12-08 IST

Owner explicitly approved DOC-021 v0.2 SA-01–03 on 2026-12-08 IST (07:55:16 UTC, conversation). SA-01: explicit allowlist of qualifying session activities. SA-02: only admitted, authenticated verification resend extends inactivity in the current identity routes. SA-03: passive requests, rejected requests and background work never extend inactivity. No change to seven-day absolute or 24-hour inactivity limits, independent sessions, payloads, schema or UI. See DOC-021 v0.2 / ADR-067. Only authenticated admitted verification resend touches the clock; existing HTTP envelopes/statuses and OpenAPI operations unchanged. Implementation candidate and F-01/F-02 verification pending.

## Approved sensitive-operation contract v0.1 — RA-01–04

Owner explicitly approved sensitive-operation contract v0.1 RA-01–04 exactly as proposed at `0434546832077d89a132dccd9013ceb0f091b998`, 2026-12-08 IST (08:56:34 UTC, conversation). Current-password proof for this operation, strict verified credential-account POST, rotation/revocation, shared per-user credential guard, safe errors and provisional durable limits. No Google linking approval, new UI, schema, dependency or paid resource. Implementation/acceptance pending; F-01/F-02 remain binding. [Exact approved contract](../../04-planning/PROJECT_STATUS.md#reauth-http-v01).

## Approved Google authentication contract v0.1 — GA-01–05

Owner explicitly approved Google authentication contract v0.1 GA-01–05 exactly as proposed at `f4f5e12e76c5983360074a786ea0821225c7cfdc`, 2026-12-08 IST (18:17:37 UTC, conversation). Guarded server authorization-code flow, independent verified claims, authoritative mailbox classification and restricted verification, controlled Google start/callback, minimal provider data, no implicit linking; explicit linking remains disabled until separately reviewed. Sequential execution through WP-0403 within approved scope, mandatory verification at each checkpoint; no public mount before acceptance, paid provisioning, new UI/schema/dependency or waiver of F-01/F-02/F-03. Implementation and verification pending. [Exact approved contract](../../04-planning/PROJECT_STATUS.md#google-auth-contract-v01).

## REC-02 — account-deletion ledger refinement approved

Owner explicitly approved the fence-first execution and shared recovery-ledger direction in conversation on 2026-12-16 IST (00:40:58 UTC), against the review of DEL v0.2 and DOC-018 at PR #92 head `8400f8dcfeb4a010134bc81c2dc8609ed5c6ccd3`. This amendment supersedes the prior DEL-P03 ordering only; DEL-P01/02/04/05/06, UP-S05, RET-02 and existing gates remain binding.

Extend the planned independent purge-ledger infrastructure to distinguish opaque account-deletion intents from document-purge records. No personal content, credentials or email in records. Account fence precedes external I/O; independent durable intent precedes accepted response and irreversible cleanup. Require integrity/completeness verification, idempotent replay and retention bounded by all relevant backups/exports and recovery margin. Fail closed during unresolved restore or ledger uncertainty. Exact provider, access controls, retention and durability feasibility remain open under zero-cost and deployment requirements. See [DEL-P03 amendment](IDENTITY_AND_SESSIONS.md#del-v02--approved-fence-first-recovery-amendment).

## REC-02 storage feasibility v0.1 — PROPOSED (account-deletion critical path)

Owner assigned this missing dependency to the account-deletion track in conversation on 2026-12-16 IST. Original task remains DEL-P01–06; check completed work, next critical-path item and other-track ownership before each dependency batch; stop at other-track dependencies, return immediately to deletion orchestration after this slice. Do not take over MIG-SAFE (#136), document mutations/storage lifecycle (BE-A), dashboard or themes. Current review basis feature/account-deletion `43339ff476de76c18f2df24ab876d6288980c0fc`, synchronized develop `4d385fdf5f3156525d6d307186d4de94bed7e03d`. Existing identity fence, confirmation, session revocation, cleanup/replay and controlled HTTP completion have passed disposable CI. The existing IndependentRecoveryLedger contract has no real implementation. No evidence of competing REC-02 implementation in visible repository or available conversation records; unpushed work cannot be ruled out.

| Decision | Proposed direction | Acceptance / limits |
| --- | --- | --- |
| REC-02A | Evaluate a dedicated private OCI Standard Object Storage bucket in existing approved home-region tenancy, separate from MySQL/VM restore and document bucket. Existing S3 SDK 3.1191.0 first for conditional PUT/exact GET/list compatibility; verify actual OCI semantics, not AWS assumptions. | No new dependency, service or account. Alternative R2 separate private bucket (existing SDK, documented conditional writes and bucket locks) if OCI fails, separately review provider/cost. Reject same restored DB or VM filesystem alone. OCI tenancy-wide compromise remains a residual risk. |
| REC-02B | Preserve existing strict record schemas and interface; use fixed versioned kind-specific keys derived solely from immutable intent ID or document ID/generation. Conditional single-object create, authenticated bounded exact readback including conflict/lost acknowledgement; never overwrite or treat collision as success without equality. | Reuse existing SDK safety patterns, not document-specific key/stream interface. No credentials/email/name/content. TLS, encryption at rest, private bucket, runtime create/read only with no overwrite/delete/policy administration, separately scoped restore and retention administration. Prove actual IAM and conditional behavior with synthetic objects. No production secrets in tests. |
| REC-02C | Retain only through verified maximum restorable backup/export horizon plus approved recovery margin. Restore under isolation, reconcile surviving fences and both record kinds; require provider retention-policy continuity, authenticated complete paginated inventory, exact key/body match, validated records and independent operational evidence that selected backup is within covered horizon. | Listing alone cannot prove missing records never existed. Specify and demonstrate how protected inventory/continuity evidence proves completeness before returning readVerifiedRestoreSnapshot; fail closed on gaps, uncertain integrity, unknown backup horizon or unavailable provider. No indefinite retention or irreversible lock until exact duration and policy review. No new manifest system unless evidence shows it necessary. |
| REC-02D | Verify free-usage eligibility and cost headroom before any provisioning; continue existing COST-01 rules. | Oracle paid-account allowance documented as 10 GB Standard + 50,000 API requests/month, shared with existing usage. Not a spending cap. Inventory current buckets/tiers/usage, backup/export dates and retention, applicable region, actual IAM constraints and ability to bound costs; no provisioning until exact review. If zero-cost requirement cannot be satisfied, stop and report. |

Sources reviewed: [OCI Free resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm), [OCI IAM object permissions](https://docs.oracle.com/en-us/iaas/Content/Identity/policyreference/objectstoragepolicyreference.htm), [OCI retention rules](https://docs.oracle.com/en-us/iaas/Content/Object/Tasks/usingretentionrules.htm), [OCI S3 compatibility](https://docs.oracle.com/en-us/iaas/Content/Object/Tasks/s3compatibleapi_topic-Amazon_S3_Compatibility_API_Support.htm), [R2 conditional operations](https://developers.cloudflare.com/r2/api/s3/conditional-operations/), [R2 bucket locks](https://developers.cloudflare.com/r2/buckets/bucket-locks/). OCI documentation distinguishes OBJECT_CREATE from OBJECT_OVERWRITE, but exact S3 conditional-header behavior is not established by the compatibility page. Verify with disposable authorized synthetic proof before selecting adapter; no custom signing or extra SDK without review.

Next: owner review REC-02A–D candidate direction and read-only inventory; then minimal adapter implementation and synthetic verification after exact provider/permission/retention review. Real provider verification and isolated backup restore remain mandatory. Resume original deletion composition after REC-02 and BE-A/coordinator dependencies; do not create further identity-only regression batches without a concrete gap. No production resource, code, migration registration, provider selection, operational budget or test result authorized by this proposal.

### REC-02 read-only owner inventory — 2026-12-17 IST

Owner screenshots show reported SGD 0.00 for Dec 1–16 UTC (Cost Analysis warns of approximately 24-hour reporting delay), no buckets in selected root compartment in Hyderabad, and Mudra-DB automatic daily backups enabled with one-day retention, one active 1 GiB Always Free backup created Dec 16 07:46:56 UTC, scheduled expiry Dec 17 07:46:56 UTC. Point-in-time recovery, soft delete, cross-region copy and final backup disabled; retain automatic backups on DB system deletion enabled. Owner reports old unused compute instance stopped, not terminated; this does not establish removal or absence of database dumps on its disk. No screenshots with resource identifiers stored in repository. Other compartments/regions, manual SQL exports, Mac/VM/boot-volume copies, actual processed usage and all restore horizons remain unverified. Do not assume the visible one-day backup is the entire inventory.

Proposed seven-day ledger retention (one-day observed backup horizon plus six-day margin) is conditional on confirmation of no longer-lived restorable copies and exact owner review; no expiry or lock configured. Official OCI docs rechecked: https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm (home-region paid-account 10 GB Standard and 50,000 monthly API requests); https://docs.oracle.com/en-us/iaas/Content/Identity/policyreference/objectstoragepolicyreference.htm (separate OBJECT_CREATE, OBJECT_OVERWRITE, OBJECT_READ, OBJECT_INSPECT, OBJECT_DELETE); https://docs.oracle.com/en-us/iaas/Content/Object/Tasks/s3compatibleapi_topic-Amazon_S3_Compatibility_API_Support.htm (no explicit If-None-Match PUT guarantee found in support page; verify actual provider behavior with scoped synthetic objects). Retention and lifecycle policies are different: protected objects cannot be removed during retention, expiry of protection does not itself delete them. Exact cleanup policy and inventory completeness evidence remain review gates; no irreversible retention lock, bucket, credential or hosted mutation.

Current feature `6be6a05b4bc92865e223c95f97a2c9db06643123` includes merged #136 disposable migration/authority rehearsal; #146 shared-development promotion remains open. Preserve those changes and BE-A ownership. Original task is account deletion; REC-02 next is bounded development adapter/provider proof, not deployment or old instance disposal. Provider and exact security/retention decisions remain proposed. No new tests executed in this evidence update.

### REC-02 bounded development authorization — 2026-12-17 IST

Owner explicitly states: “I am not sure whether older SQL dumps exist. Continue development without enabling automatic ledger expiry.” This permits isolated implementation under the existing REC-02A–D proposal at `de867d0ebe2413744225224781e088498f649b71`; it is not provider selection, provisioning, production activation, exact retention-duration approval or permission to retain production identifiers indefinitely. No lifecycle deletion, expiry, retention lock or delete/overwrite method in this development slice. Seven days remains an unapproved conditional candidate. Backup/export completeness and cost/security feasibility are release blockers.

Original task DEL-P01–06: identity and controlled HTTP boundary verified, #136 merged and shared disposable foundation promoted by #146 to develop `fae6e04326b885aef4d0d754477163ae09807ad1`. Next only REC-02 missing write/read adapter: use existing pinned AWS S3 SDK, separate private trusted settings, bounded HTTPS requests, one conditional PUT per append attempt, stable keys v1/account-deletion/{intentId}.json and v1/document-purge/{documentId}/{generation}.json, strict canonical JSON with maximum 1024 bytes. Return from append only on acknowledged PUT; collision or transport ambiguity throws generic error, and existing deletion recovery performs exact same-intent GET before cleanup, including lost acknowledgement. Read rejects malformed/oversize/truncated/noncanonical/key-mismatched records and provider errors; no implicit missing-record success. No new service, schema, environment wiring, automatic retries, sensitive diagnostics or dependency. Unit fixtures exercise actual SDK command construction with isolated transport; real provider/IAM and completeness proof remain unverified. readVerifiedRestoreSnapshot must reject until backup horizon and independent inventory/continuity proof are implemented, not return an empty or listing-only snapshot. No live deletion composition may select this candidate. Later document-purge caller must independently verify exact record before irreversible cleanup; no document-side work in this batch.

Return to original account-deletion orchestration after provider/restore and BE-A cleanup handoff. #146 and coordinator files are outside this slice; development branch may need reconciliation before integration, no duplicate migration or document code.

### REC-02 actual provider proof — prepared, not executed

The approved development adapter needs one bounded real-provider proof, independent of the earlier document S3 TLS peer. OCI documents S3-compatible PutObject/GetObject and distinct OBJECT_CREATE/OBJECT_OVERWRITE permissions, but actual conditional behavior and IAM scope are not assumed. Reuse existing SDK and the compiled adapter; no new dependency. Prepare a manual, opt-in probe for a dedicated private synthetic-only bucket `mudra-recovery-ledger-test` in Hyderabad using a dedicated least-privilege test principal and documented OCI S3 endpoint. Never use an administrator/customer secret key or the future production bucket. Exact resource and IAM review, owner authorization and COST-01 readback required before creating a bucket, credentials or executing this probe. Do not apply a retention lock or automatic expiry. No live application records.

The manual probe performs at most nine object requests (no SDK retries), all on newly generated synthetic keys: conditional creation, exact readback, collision with different record, readback unchanged, direct unconditional overwrite denial, direct delete denial, unchanged readback and missing-key rejection; restore remains fail-closed. Negative IAM tests can modify only a synthetic fixture if permissions are wrong; stop immediately on unexpected success. Do not run against production. Use a private environment file outside the repository (never paste secrets or output raw provider errors); explicitly select the test bucket and acknowledge the probe. After evidence, separately approve revocation and manual disposal of synthetic resources; no automatic expiry. A passing probe proves only bounded write/read and negative access behavior, not inventory completeness or backup restoration. Current backup horizon remains unknown. Next return point DEL-P03 recovery composition after completeness and domain readiness, not new provider/platform work.

Official references rechecked: https://docs.oracle.com/en-us/iaas/Content/Object/Tasks/s3compatibleapi.htm ; https://docs.oracle.com/en-us/iaas/Content/Object/Tasks/s3compatibleapi_topic-Amazon_S3_Compatibility_API_Support.htm ; https://docs.oracle.com/en-us/iaas/Content/Identity/policyreference/objectstoragepolicyreference.htm ; https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm . No actual OCI requests, resources or charges in this development batch.

### REC-02 synthetic OCI provider acceptance — owner-executed PASS, 2026-12-17 IST

Owner supplied terminal evidence from detached worktree at exact `dd1485549e5804dd9df15155126aa98a84e452f0`: frozen server dependency installation succeeded with pnpm 10.11.0, the external environment file was restricted to mode 600, and the manual server-only probe completed at approximately 02:07 IST with `RECOVERY_LEDGER_SYNTHETIC_PROVIDER_WRITE_READ_IAM_PASS`. See [PR #145](https://github.com/gouthammanigonda/mudra/pull/145). This supersedes the preceding prepared/not-executed status for that probe only. The test proves conditional creation, exact readback, conflicting-record rejection, denial of direct overwrite and delete on the synthetic object, unchanged original readback and missing-record rejection; restore snapshot remains deliberately fail-closed. OCI S3 adapter write/read and tested negative permissions are demonstrated for the dedicated synthetic bucket/principal, not for production resources or all tenancy permissions. No secret, endpoint namespace, record contents or private environment path recorded. No repeat provider test needed for these exact bytes unless a material change invalidates the evidence.

Remaining: independent review of full IAM scope and cost headroom, backup/export horizon and completeness/continuity proof, isolated actual restore acceptance, integration with DEL-P03 and BE-A cleanup, branch synchronization and exact-head CI. Existing Vite audit remediation belongs to its owning track; do not bypass audit. No automatic ledger expiry, production provider selection/activation, retention lock, permanent migration registration, or public deletion release approval inferred. Leave synthetic resource disposal and credential revocation to separately authorized cleanup. Return to the account-deletion critical path; no duplicate shared authority work.


### REC-02C restore admission and completeness v0.1 — PROPOSED, 2026-12-17 IST

Review basis: synchronized REC-02 `2e556fedc5a1007c63617069f54200bda182f54a`, account deletion `855444ba85ad01e23823c76ff62bc6a8bd26a167`, develop `7369b63303bf390f06b86c353bd3b0ba2c1c013d`. Exact engineering CI passed on both branches (49906910522, 49907090864); staging/auth rehearsals failed on Docker Hub registry throttling before image/ingress verification. Prior owner synthetic OCI write/read/IAM proof remains valid for unchanged adapter/probe bytes. This supersedes the previous synchronization-pending state only.

Problem: successful exact GET for a known ID does not establish that all acknowledged deletion or purge IDs are present after a database restore. OCI Audit covers bucket rather than object events; OCI Object Storage service logging is best-effort, so neither proves a complete independent receipt history. A signed manifest generated solely from a possibly incomplete bucket listing cannot repair that gap. Sources: https://docs.oracle.com/en-us/iaas/Content/Audit/Concepts/auditoverview.htm ; https://docs.oracle.com/en-us/iaas/Content/Logging/Reference/details_for_object_storage.htm ; https://docs.oracle.com/en-us/iaas/Content/Object/Tasks/usingretentionrules.htm . No logging activation, new provider, policy mutation or cost authorized.

| Decision | Proposed contract |
| --- | --- |
| REC-C01 | Restore admission is deny-by-default. Identify the exact backup/export and trustworthy capture time; require independently recorded coverage starting no later than the first accepted deletion/purge that could affect it, through the isolated replay cutover. Unknown or unregistered exports remain quarantined, never silently restored into a serving database. Earlier backups are not destroyed or assumed safe. No automatic ledger expiry. |
| REC-C02 | Recommend first evaluate continuous append-only protection of the independent ledger from a witnessed genesis before live deletion enablement, with separately verified provider durability, complete writer/administrator scope, protection continuity and backup coverage. During an isolated recovery, fence all live writers, establish a stable replay boundary, enumerate every page of both record kinds using a separately scoped read/list identity, reject unknown keys, duplicates, noncanonical bodies, key/body mismatch, limits, pagination uncertainty or coverage gaps. Reconcile with independently authenticated continuity evidence; a current listing, object count, best-effort logs or self-declared boolean is never sufficient. If continuity cannot independently establish absence of omitted accepted records, remain closed and evaluate a separately protected acknowledgment journal/checkpoint witness as a new reviewed design. No new infrastructure, log service, retention lock, expiry or exact retention duration in this proposal. |
| REC-C03 | Reuse the existing ledger interface and deletion replay. In an isolated non-serving restored database, validate the complete recovery snapshot before cleanup; reconcile surviving account fences by exact immutable intent, replay document purges and account deletion with existing authority locks and cross-domain cleanup, then verify all referenced outcomes and readiness before allowing admission. Any pending cleanup, contradictory evidence, missing proof, unavailable provider, unknown horizon or crash keeps the target non-serving. No identity-only success as overall completion. |
| REC-C04 | Keep production selection and public routes disabled. First develop deterministic synthetic coverage/inventory verifier and isolated orchestration fixtures against explicitly untrusted inputs; these establish rejection behavior, not operational trust. Before real composition, prove authoritative backup inventory, continuous protection or an approved independent witness, actual bounded listing/read access, cost headroom and both-kind restore on disposable MySQL with synthetic objects. Require missing-record, missing/duplicate page, changed body, stale/unknown backup, policy gap, concurrent writer, crash/retry, surviving-fence and pending cross-domain cases. No new public API, migration key, environment secret or hosted change. |

Recommendation: REC-C01–04 over listing-only restore or immediate second journal/service. Continuous protection is conditional feasibility, not established OCI behavior. If current controls cannot supply independent completeness evidence, stop real restore admission and return the exact gap for a separate design decision. Preserve the existing approved fence-first order and owner instruction to develop without automatic expiry. Existing cleanup code remains an identity-row slice; BE-A owns document/reference/storage cleanup, including the approved UP-IDEM reference lifecycle. Do not duplicate that implementation. This proposal does not approve production retention, IAM changes, cost, backup disposal, cross-domain completion or deployment.

### REC-02C v0.1 — exact owner approval and synthetic increment

Owner explicitly approved REC-C01, REC-C02, REC-C03 and REC-C04 in conversation on 2026-12-17 IST against exact proposal `4e4da7fc1b66f0be2f53b8f9dd7786ab1643ea30`, authorizing isolated implementation. No automatic expiry, production selection, new provider/resource, operational trust decision or permanent migration approval. The earlier synchronized REC-02 head 2e556fed passed all three workflows after failed-job retries (engineering 49907090864, staging 49907090956, auth 49907091008). No repeat of unchanged OCI provider proof required.

First isolated increment: synthetic inventory verifier and tests in apps/server/src/infrastructure/recovery/synthetic-restore-inventory.ts and its adjacent test. Inputs are untrusted; expected inventory hashes are independent test fixtures, not a new operational manifest/journal design. Conservative coverage rule requires continuous intervals covering the exact backup capture through cutover; unknown earlier backups reject. Fixture limits: 100 pages, 1000 records, 1024 bytes per record (test bounds only, not production scale limits). Validate exact backup and cutover, stable simulated writer boundary, ordered complete page chain, unique keys and expected hashes, strict canonical record bytes and kind-specific identity, no future records, no missing/unexpected entries. Reject without returning partial results. The helper does not authenticate evidence, establish actual writer fencing, implement provider listing or open admission. Existing S3 restore method remains fail-closed; no production call site. Actual continuity/witness feasibility, operational inventory, real restore and both-kind cleanup/replay acceptance remain pending. Synthetic tests authored; exact-head CI required before claiming pass.

### REC-C03 synthetic combined replay increment — 2026-12-17 IST

Prior inventory increment 5576573231c9bce5b42dc7da947bd5454e41d3ef engineering 49915024668 stopped at pinned Prettier before tests; correct formatting without weakening checks. Staging 49915025098 passed. Add isolated synthetic replay coordinator with complete fixture inventory validation before any cleanup; existing identity recovery is exercised through fixture ledger/store ports, document purge and readiness remain explicit fixture ports. Validate surviving fence shape/time, check simulated writer boundary before and after each phase, require both kinds and readiness, return only a synthetic result and never open admission. The fixture sequence is account replay then document purge; real cross-domain ordering and idempotence require BE-A/coordinator review and disposable MySQL evidence. Test incomplete inventory, contradictory and surviving fences, pending account/purge/readiness, writer boundary and interrupted replay. Tests authored; exact CI pending. No live S3 restore change or production composition. Develop advanced to ac78f893 (UP-IDEM disposable migration and CI workflow changes); reconcile before integration, no competing migration or workflow changes here.

### REC-C03 existing MySQL fixture integration — 2026-12-17 IST

Engineering 49915995274 at 222d5c55297252362bf16b02130c71f6eacfb9c4 cleared inventory formatting but stopped at replay test formatting before execution. Simplify the long replay assertions without removing coverage. Reuse existing deletion-http.ts disposable fresh/upgrade identity replay fixture instead of another independent identity-only test. Exercise combined inventory/replay with real existing MySQL identity cleanup, require the synthetic purge port to complete and the final readiness readback to occur only then; expected marker REC_C03_MYSQL_IDENTITY_SYNTHETIC_PURGE_REPLAY_PASS. The database fixture still recreates older state in-place, not a dump/import; purge, writer isolation and inventory witness remain synthetic. No real restore or cross-domain acceptance inferred. New develop 40f18d02 includes approved upload-idempotency and ingress work; actual logical backup/import should use separate disposable source/target databases with pinned MySQL toolchain, no production export, and reconcile with coordinator-owned schema/CI before adding the dedicated acceptance step. Do not repeat unrelated identity tests or duplicate BE-A document cleanup. Exact candidate CI pending.

### REC-C03 logical backup/import identity rehearsal — 2026-12-17 IST

Exact head d8430b60c3af00be264ab82e80a5f30ca5f920f9 all three workflows passed (49918892279 engineering, 49918892203 staging, 49918892409 auth). Engineering logs confirm 9 inventory + 7 replay tests, 199 server tests, 128 frontend tests and 12 other workspace tests; REC_C03_MYSQL_IDENTITY_SYNTHETIC_PURGE_REPLAY_PASS on both fresh and upgrade histories. Formatting resolved using pinned formatter diff; diagnostic PR #157 closed unmerged.

Next increment: dedicated CI-only logical dump/import rehearsal against two explicitly named empty disposable databases on the existing MySQL 8.4 service, cloning the already migrated and unused combined identity-history CI database into the isolated source (no expansion of the coordinator migration allowlist), real signup/fence/identity cleanup, actual mysqldump and mysql import, no dump artifact or production data. Prove deleted identity/session/credentials reappear in older backup, missing inventory blocks before cleanup, valid replay removes original identity, pending synthetic document purge blocks readiness, retry is idempotent and unrelated identity survives. Expected marker REC_C03_MYSQL_DUMP_IMPORT_IDENTITY_REPLAY_PASS. Independent ledger/witness, writer isolation, password proof and document-purge completion are synthetic in this fixture; no claim of live recovery, actual document purge or actual completeness. No migration registration or provider changes. Add one isolated test step on REC-02 only; reconcile current develop 40f18d02 and its coordinator-owned migrations/workflow before integration. New exact-head CI pending.

### REC-02 shared branch reconciliation — 2026-12-17 IST

Account-deletion branch synchronized with develop 40f18d02 at 9692eee7219201f8021bd7b81550b6671789085b, retaining the approved UP-IDEM/MULTIPART changes and all three overlapping documentation histories. REC-02 retains its dedicated dump/import step after the shared migration rehearsal; no expansion of migration allowlists. Candidate 9802855a failed before test execution at Prettier (49979297226), exact formatter hunk obtained from diagnostic 49980620992 and applied without changing assertions. Prior d8430b60 evidence remains historical; synchronized exact-head CI required. Actual dump/import acceptance not yet executed. No production changes.


### REC-02 development acceptance checkpoint — verified 2026-12-17 IST

Exact synchronized account-deletion 9692eee7219201f8021bd7b81550b6671789085b passed engineering 49980818414, staging 49980818405 and auth 49980818417. Exact stacked REC-02 d50b7e91aa6740de983cc6cadb6912135b131e70 passed engineering 49980972868, staging 49980972846 and auth 49980972826. Engineering logs confirm 356 workspace tests (216 server, 128 web, 12 packages), full preflight/build and high-severity dependency audit gate, REC_C03_MYSQL_IDENTITY_SYNTHETIC_PURGE_REPLAY_PASS on both fresh and upgrade histories, UPLOAD_IDEMPOTENCY_MIGRATION_CONSTRAINTS_PASS and REC_C03_MYSQL_DUMP_IMPORT_IDENTITY_REPLAY_PASS in the dedicated isolated actual MySQL logical dump/import step. This supersedes all earlier pending CI and logical dump/import test statements for these exact revisions. The previously executed OCI synthetic write/read/negative IAM probe remains evidence for unchanged adapter/probe bytes only. Complete the development rehearsal slice; no further identity-only test batch without a concrete regression. Do not claim DEL-P04/05, full REC-02, F-06, public account deletion or production recovery accepted.

#### Outstanding operational REC-C01/02 evidence and BE-A handoff

| Gate | Required evidence before production selection/admission | State |
| --- | --- | --- |
| Backup coverage | Inventory eligible automatic/manual backups, SQL exports and restored copies, including unknown old copies; record trusted capture time, identity and restore eligibility. Apply approved REC-C01 quarantine to any unregistered or unproven backup. A witnessed pre-activation genesis and an eligible backup catalog may bound the serving-restore horizon; do not destroy old copies or infer their absence. | Unknown old exports; no complete inventory. |
| Protection continuity | Inspect actual dedicated bucket, private access, encryption, runtime principal group membership and all applicable policies, restore read/list principal, administrative policy scope, lifecycle/retention settings and coverage history. Establish independently authenticated continuity and complete accepted-record coverage from witnessed genesis through an isolated cutover; prove stable pagination and exact reads. If no trustworthy continuity evidence exists, remain closed and seek separate approval of an independent acknowledgment witness. | Single-record synthetic write/read and overwrite/delete denial proved; continuity and list permissions not proved. |
| Retention and cost | Confirm actual applicable maximum eligible restore horizon plus reviewed margin, provider controls and free-usage headroom; approve exact duration and policy before changes. OCI retention is distinct from lifecycle expiry; locking a time-bound retention rule is irreversible and has a mandatory 14-day delay. Source: https://docs.oracle.com/en-us/iaas/Content/Object/Tasks/usingretentionrules.htm . Do not configure lock, expiry, new service, or indefinite production retention in this checkpoint. | No operational retention/expiry or cost approval. |
| Real cleanup | BE-A supplies guarded reference-safe removal of draft/reservation/file/object and scoped idempotency rows before parent deletion; detach live ownership and account bindings of retained sent records without destroying document-bound evidence or independent guest grants. Verify pending provider work, shared objects and old-ID replay. BE-B owns fence/recovery orchestration and same-transaction readiness checks; no identity-only 204 for incomplete cross-domain cleanup. | Existing DOC-018/DEL-P03/UP-I04 contract, implementation handoff pending. |
| Release | Reuse existing controlled deletion composition only after approved permanent migration registration, real ledger/readiness wiring, retry reconciliation, both-kind actual cleanup/recovery, key/backup/security evidence and exact public release review. | Blocked. |

No new technical approval is inferred from the owner's request to continue. The proposed operational approach remains the approved REC-C01–04 conditional path, not evidence that OCI listing or a protected bucket alone proves completeness. Actual read-only operational inventory and proof of continuity are next; no repeat of the passed synthetic provider probe or disposable MySQL tests merely to advance status. Owner may authorize a subsequent exact production policy after evidence, not before. Preserve current production manual support path; S3 readVerifiedRestoreSnapshot still rejects. No additional infrastructure or paid resources.
