# Mudra runtime configuration foundation

DOC-029 v0.1 · **Owner-approved for isolated implementation** · 2026-12-11 IST

Baseline main `f74d4bfe9fdacbedb538d757389d1bddda12951a` · PHASE-004 · Conditional G3 · Backend WP-0402

[DOC-027](DEPLOYMENT_STRATEGY.md#runtime-product-limits) · [WP-0403 entry](../04-planning/MASTER_ROADMAP.md#wp-0403-entry-batch--runtime-product-configuration) · [Identity evidence](../04-planning/PROJECT_STATUS.md#wp-0402-backend-closeout-checkpoint--2026-12-10-ist) · [G3 residuals](ARCHITECTURE_READINESS.md#g3-final)

## Review decisions

Owner explicitly approved DOC-029 v0.1 CFG-R01–05 and CR-003 v0.1 Option A on 2026-12-11 IST (06:31:05 UTC, conversation), against exact proposal commit `b2753ee00a0fbfc7d0606d0903632e008a6f0d46`. Authorizes isolated local backend prototype with disposable MySQL and synthetic identities only. Executable changes must remain outside main and staging until WP-0402 acceptance and WP-0403 entry. AUTH-T20 hosted proxy/log evidence, F-01/F-02 and applicable F-03 remain binding. No public mount, paid provisioning, numeric product-limit changes or deployment approval.

| Decision | Recommendation | Alternative and trade-off |
|---|---|---|
| CFG-R01 · CFG-01/02/10, MICRO-06 | One typed JSON defaults file with five product limits and explicit hard ceilings. Seed the existing approved numeric values. Approve each later change to effective product limits separately. | A generic key-value settings API is easier to extend but makes validation, safe projection and privilege boundaries harder to review. |
| CFG-R02 · CFG-03/04/07 | Three bounded same-origin operations. Use a deployment-bound project-owner account and fresh password proof for writes. | A general role or an email allowlist is easier to provision. It broadens privilege or makes a mutable profile attribute authoritative. |
| CFG-R03 · CFG-02/08 | A singleton active row and indexed audit table in MySQL. Compare revisions and commit audit, version and active values in one transaction. Keep the latest 1,000 revision records, including the seed while it remains in that window. | An append-only version table offers longer history. It adds an archival policy and can couple audit retention to the life of documents. |
| CFG-R04 · CFG-05/06/08, MICRO-04/06 | A single in-process snapshot for advisory reads. Use the current MySQL row inside new quota-admission transactions and freeze the applicable values for admitted work. | TTL-only enforcement saves a DB query but creates a stale-permissive window. Always querying for advisory reads adds DB load without improving enforcement. |
| CFG-R05 · CFG-09/10, MICRO-01–07 | Review the local MySQL verification plan and stage the backend foundation under the existing gates or the isolated sequencing option below. | Starting the entire document slice early would bypass the approved entry conditions. |

<a id="cr-003"></a>
## CR-003 v0.1 · Approved Option A

The recorded local identity matrix and private reverse-proxy rehearsal are complete. Staging proxy behavior and review of deployed application/proxy logs are outstanding under AUTH-T20 and F-01/F-02. WP-0402 stays open. DOC-027 and DOC-004 currently place implementation of CFG first in WP-0403, after WP-0402 acceptance.

- **Option A · Owner-approved.** After the owner approves both this exact amendment and CFG-R01–05, authorize an isolated backend configuration prototype branch while WP-0402 remains open. Use disposable loopback MySQL 8.4, synthetic operator identities and explicit unmounted test composition. Include strict validation, candidate migrations, persistence, audit, caching and in-process HTTP tests. A draft review PR and synthetic CI may hold evidence. Keep all executable changes out of main and staging until WP-0402 is accepted and the WP-0403 entry is satisfied. Document features and public route mounting stay gated. Approval of the amendment authorizes only this isolated work.
- **Option B · Not selected.** Complete contract review now. Start executable foundation work only after WP-0402 acceptance and the approved WP-0403 entry. This minimizes work in progress and delays local implementation until the acceptance checkpoint.

Planning artifacts in this revision can be reviewed under either option. Oracle Cloud database provisioning is independent of local implementation and tests. F-01/F-02, applicable F-03 and deployment/release approvals retain their existing evidence requirements. A local green suite cannot satisfy the pending staging evidence.

## CFG-R01 · Limits and validation

| JSON key | Seed and proposed hard ceiling | Approved source |
|---|---:|---|
| `maxPdfBytesPerRequest` | 25,000,000 bytes | REQ-004 |
| `maxPdfFilesPerRequest` | 10 | REQ-004 |
| `maxPdfPagesPerRequest` | 50 | REQ-004 |
| `maxRecipientsPerRequest` | 10, including the owner when participating | REQ-006 |
| `maxUploadedMarkBytes` | 2,000,000 bytes | REQ-012 |

[JSON defaults and hard ceilings](../../apps/server/src/domains/runtime-config/runtime-limits.defaults.json) · [Approved rules](../01-product/BUSINESS_RULES.md#runtime-product-limits-planning-amendment)

Use one Zod strict limits schema, a strict nonempty partial shape for PATCH and a strict bootstrap document with integer `schemaVersion` equal to 1. Accept positive integers up to each hard ceiling. Require the merged `maxPdfFilesPerRequest` to be at most `maxPdfPagesPerRequest`, since every accepted file has at least one page. Validate after merging in the transaction and after loading from MySQL. Reject missing full-snapshot keys, unknown keys, nulls, fractional numbers, unsafe ranges and unsupported schema versions. Keep ceiling metadata server-side.

The initial effective policy allows only the approved seed values. An in-range change that would alter those values returns `422 VALIDATION_FAILED` until an exact product-limits amendment explicitly authorizes different values or ranges. Use injected synthetic policy values to test real changes on disposable MySQL. No account-count ceiling, lower Micro PDF limit, mark-dimension rule, retention setting, identity policy or resource budget goes in this config. Any exact Micro values require separate review. The hard caps are proposed upper validation bounds and do not establish host capacity.

## CFG-R02 · HTTP contract and operator authorization

| Operation | Eligible caller | Result |
|---|---|---|
| `GET /api/v1/config/limits` | Verified registered account with a current session | `200 {data:{revision,limits}}` for current preparation guidance |
| `PATCH /api/v1/admin/config/limits` | Verified bound operator with current account session, exact Origin, session-bound CSRF and current password proof | `200 {data:{revision,limits}}` after commit. A valid same-revision no-op returns the current snapshot without writing or refreshing revision. |
| `GET /api/v1/admin/config/history` | Verified bound operator with current account session | `200 {data:[...],meta:{oldestRetainedRevision,nextBeforeRevision}}`. Optional exclusive `beforeRevision`, newest revision first, fixed 25 records. |

[OpenAPI v0.1](runtime-configuration.openapi.yaml) · [API conventions](API_CONTRACTS.md) · [Identity controls](security/IDENTITY_AND_SESSIONS.md)

The PATCH request has exactly `expectedRevision`, `currentPassword` and `changes`. Revision fields and the cursor are canonical decimal strings in the unsigned 64-bit positive range. A stale expected revision returns `409 REVISION_CONFLICT` with `currentRevision` to an authorized operator, including for a stale no-op. A lost response is reconciled by reading the current limits or history under current permissions before deciding to submit again. The history DTO contains `revision`, `actorUserId` (null for bootstrap), `changedAt` (UTC milliseconds), `previousLimits` (null for bootstrap) and `newLimits`. The exclusive cursor is derived from the last emitted revision when an extra row exists. A cursor at or below the retention floor returns an empty page with the current floor and null next cursor. Read floor and page from the same DB snapshot. No total-count query.

Bind the operator by an exact immutable Better Auth user ID in optional private deployment setting `MUDRA_CONFIG_OWNER_USER_ID`. Omission disables both admin operations. Validate a configured ID as 1–36 ASCII letters, digits, underscores or hyphens with no trimming or case folding. A malformed ID fails configuration validation on startup. An ID with no verified account grants nothing. A bound verified account without a current credential can read history but cannot write. Establish control by verifying an existing password-capable account and obtaining its immutable ID through trusted deployment access. Rebind only by a controlled configuration redeploy of every API process. Drain processes with the old binding before accepting admin traffic under the new binding. Verify old-operator denial and new-operator eligibility. Recovery uses the existing identity recovery path or controlled deployment rebind. Signup, email/profile changes, browser claims, guest links and document ownership confer no global privilege. Config operator status gives no extra document access.

Resolve the real Better Auth account session for each request. Honor account verification, expiry, inactivity and revocation, with no inactivity extension from config reads or writes in this proposal. For reads allow absent or exact same Origin, and reject an explicitly foreign Origin. For PATCH use the existing exact-Origin and session-bound `X-Mudra-CSRF` checks, then the pinned, library-owned current-password verifier. Reuse the existing durable credential-check admission budget and identity mutex, including its safe rate/error mapping, so the new endpoint cannot multiply proof guesses. Under that identity guard, revalidate binding, verification and the locked current session through the update transaction before allowing commit. Verify compatibility on pinned Better Auth and MySQL with revocation and credential-change races. After bounded transport and Origin checks, resolve the session, check PATCH CSRF, then check account verification and operator eligibility. Check the password before revealing revision state. Guest-only and missing current account sessions receive 401. A valid account that fails the operator check receives 404 on admin operations. Keep password, cookie, proof, raw requests and bodies out of logs, audit and error envelopes. There is no proof token, elevation session or reusable authorization grant.

Accept UTF-8 `application/json` PATCH bodies only, with identity encoding and a 4,096-byte cap checked during bounded reads, including chunked bodies. GET has no body. Reject unexpected/repeated query keys and ambiguous admission headers. Use `private, no-store`, `no-referrer`, `nosniff` and request ID headers on all responses. Use standard safe error envelopes. No cache validators, automatic mutation retry, CORS expansion or cookie changes. Unknown methods return `405 INVALID_METHOD` with `Allow`; the OpenAPI lists the three supported operations only.

## CFG-R03 · Candidate MySQL 8.4 schema and migration

Both tables use InnoDB, UTC `DATETIME(3)`, positive `BIGINT UNSIGNED` revisions and an explicit positive `SMALLINT UNSIGNED` schema version. Draft DDL for review follows.

```sql
CREATE TABLE runtime_product_config (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  schema_version SMALLINT UNSIGNED NOT NULL,
  revision BIGINT UNSIGNED NOT NULL,
  limits_json JSON NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  CONSTRAINT chk_runtime_config_singleton CHECK (id = 1),
  CONSTRAINT chk_runtime_config_version CHECK (schema_version > 0 AND revision > 0),
  CONSTRAINT chk_runtime_config_object CHECK (JSON_TYPE(limits_json) = 'OBJECT')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE runtime_product_config_history (
  revision BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  schema_version SMALLINT UNSIGNED NOT NULL,
  actor_user_id VARCHAR(36) COLLATE utf8mb4_0900_bin NULL,
  changed_at DATETIME(3) NOT NULL,
  previous_limits_json JSON NULL,
  new_limits_json JSON NOT NULL,
  CONSTRAINT chk_runtime_history_version CHECK (schema_version > 0 AND revision > 0),
  CONSTRAINT chk_runtime_history_shape CHECK (
    JSON_TYPE(new_limits_json) = 'OBJECT'
    AND (
      (revision = 1 AND actor_user_id IS NULL AND previous_limits_json IS NULL)
      OR
      (revision > 1 AND actor_user_id IS NOT NULL AND previous_limits_json IS NOT NULL
        AND JSON_TYPE(previous_limits_json) = 'OBJECT')
    )
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
```

Use the generated identity ID width for the audit actor and store it as an opaque historical value. There is no live identity FK, email, IP, credential or session ID in audit. This preserves provenance when identity rows change or are removed. Use the history primary key for keyset reads and retention. Keep the latest 1,000 records, measured by revision. Delete rows outside that window inside the successful write transaction. Bootstrap is pruned like any other record, and pagination reports the oldest retained revision. Audit entries are immutable until pruned. Authorization failures contribute only safe operational metrics/logs.

Use a controlled additive migration through the existing migrator after approval. Freeze the validated v1 seed in that migration so changes to later defaults cannot rewrite past installs. Create tables before seeding. Insert singleton and bootstrap audit together at revision `1` using the same DB time and commit once. Validate the installed schema and seed on rehearsal. InnoDB DDL can commit independently of the migration's data writes. If DDL is partially applied, verify tables/checks and migration ledger before controlled forward repair. Never reseed over an existing active row, delete live audit on routine rollback or run migrations on service boot. A preceding application image can leave the additive tables in place. Use a compatible forward migration for later schema formats and reject unsupported records at read time. [MySQL atomic DDL](https://dev.mysql.com/doc/refman/8.4/en/atomic-ddl.html)

## CFG-R04 · Service, cache and coherent quota admission

Keep HTTP/auth at the application boundary, a product-configuration service in the backend and Kysely/MySQL persistence at the infrastructure boundary. Compose one service per API or worker process using the existing bounded pool. No additional DB pool or coordination service. The service exposes four responsibilities.

| Responsibility | Proposed behavior |
|---|---|
| Read active projection | Validate active schema/revision and bounded JSON, return only the five typed limits and revision. Reject unavailable or invalid source once any advisory snapshot has expired. |
| Update active limits | After operator and password admission, lock singleton by primary key with `FOR UPDATE`. Compare expected revision and validate the fully merged snapshot. A change consumes one revision, samples DB UTC time under lock, inserts the two audit snapshots, updates active, prunes history, then commits. Roll back the entire data transaction if any step fails. Reject overflow. Keep revision arithmetic exact with bigint or SQL, never JS floating point. |
| Read history page | Enforce operator at the boundary and use a consistent bounded indexed read for retention floor plus at most 26 rows. Validate every projected record. History has no process cache. |
| Resolve for quota admission | Inside the existing short consumer transaction, take any required identity/user-row locks first, then read singleton by PK with `FOR SHARE` before domain quota rows and document locks. Apply domain rules and persist the reservation or frozen snapshot as applicable. Admin updates serialize with this admission point. Release locks before I/O or PDF processing. |

New quota checks require a valid DB read. Unavailable DB, lock timeout, absent singleton or invalid configuration aborts admission with safe `503 TEMPORARY_UNAVAILABLE`. JSON defaults seed a new DB and never substitute for missing DB state. Keep the same order for operator and consumer transactions: credential mutex and identity rows if required, then configuration, then existing domain locks in their approved order. A user row used for owner quota coordination belongs before the configuration lock. Keep network I/O outside the transaction and verify same-user update/admission races. Validate the singleton lock and rollback semantics with two independent connections. [MySQL locking reads](https://dev.mysql.com/doc/refman/8.4/en/innodb-locking-reads.html) · [Existing consistency contracts](database/CONSISTENCY_CONTRACTS.md)

For advisory GET, cache at most one validated snapshot per process, with a proposed hard age of five seconds from the start of the DB read. Coalesce concurrent refreshes, use a monotonic expiry clock, rely on bounded query/pool waits, and revalidate on the first read after expiry. No background polling or stale-if-error extension. Update the writing process cache only after commit, and invalidate an overlapping refresh so an older in-flight result cannot replace a newer observed revision. Invalidate on uncertain commit and reread before serving another advisory response. Other processes observe committed state on refresh. API and worker consumers enforcing quotas always use transactional DB state or the immutable values already admitted for that work. Once the FE package needs guidance, reuse one scoped React Query read through the existing API layer; missing advisory data cannot authorize quota use.

When document packages integrate, use the following admission rules. Consumer storage and transport contracts require review in their own packages.

- First or new upload reserves bytes and a file slot under live limits and existing owner/document locks. The reservation stores the revision and applicable limits for the in-flight attempt. Accept bytes/page count against the pinned policy and recheck aggregate usage and reservation under lock before publishing. Expired reservations release capacity. A new reservation or a new attempt follows the current policy. Honor existing accepted files and normal read/removal after a decrease. Reject quota-increasing operations against current limits on an older draft that exceeds them. Revalidate against current limits at activation and provide safe validation feedback so the owner can remove surplus content. Treat duplication as a new admission.
- Activation freezes the relevant product values and source config revision alongside the request's immutable signing snapshot. Recipient uploads, resume, signing and finalization use that snapshot and independent security/deployment safety bounds. Store the actual pinned values rather than looking them up in prunable history. Workers use the same immutable values on retry. Later reductions apply to new admissions and do not discard data, revoke links, shorten deadlines or change active request semantics.
- Values are safe quotas even after a lower policy is approved. Streaming/parser/interoperability limits, authentication controls and operational capacity remain independent and fail safely.

## CFG-R05 · Local verification and portability

After the approved entry or explicitly approved isolated path, use the repository's loopback MySQL 8.4 Compose setup or an equivalent disposable MySQL 8.4 process. Point a separate synthetic test database at it and run controlled migrations using the pinned Node/pnpm dependencies. Run the existing engineering and identity suites alongside the configuration suite. Existing development/provider databases and their evidence remain undisturbed.

| Verification | Required evidence |
|---|---|
| CFG-T01 · Contract and defaults | Independent OpenAPI validation, valid request/response fixtures, schema/ceiling/seed parity, exact approved bytes, rejection of wrong types, unknown keys, above-ceiling, cross-field and product-policy violations. Test malformed, oversized and chunked bodies, headers, query and method responses. |
| CFG-T02 · Persistence and history | Fresh and existing disposable DB migration, seed replay/forward repair, UTC precision, strict JSON reading, retained audit after process restart, single/no-op version behavior, history limit and cursor boundaries, and existing schema smoke. |
| CFG-T03 · Authorization | Account/guest/no-cookie/revoked/unverified/normal account/operator matrix. Invalid Origin or proof, wrong password, rate admission, owner binding/rebinding, no inactivity extension, no credentials/audit data in logs. Test multi-connection races for expiry/revocation/password change and ordinary document permissions. |
| CFG-T04 · Transactions and cache | Two PATCH writers with the same revision, patch/admit race in both orderings, forced audit failure and uncertain commit, multi-process expiry, single-flight, refresh/update ordering, startup/restart corruption and DB outage. Show that stale cache never authorizes work. |
| CFG-T05 · Future workflow integration | Aggregate quotas and concurrent reservations, one-over cases, retry/cleanup, older drafts and stale clients, signing marks and worker retry under frozen policy after a reduction. Verify F-03 and applicable PDF/mark security independently in their owning work packages. |
| CFG-T06 · Regression and resources | Pinned preflight, standard CI, existing identity/graph/OpenAPI checks. Measure config cache, pool saturation, read/lock latency and API/worker RSS using synthetic traffic. Then measure the full Micro workload under MICRO-07 before release. F-01/F-02 retain separate acceptance evidence. |

| Direction | This foundation and remaining package |
|---|---|
| MICRO-01 | Future FE document/signing slices use visible-page PDF.js rendering and bounded mark previews. Server validation remains authoritative. |
| MICRO-02 | WP-0403 uploads/downloads use private staging, streaming and reservations with bounded bytes/time, cancellation, backpressure and cleanup. Later mark slice adds independent validated decoding. |
| MICRO-03 | Document/mark/AI packages design and test shared admission of at most one expensive operation across API and worker. Bound queues, isolate processes, preserve other jobs and fence durable leases as applicable. |
| MICRO-04 | Reuse existing pools, cache one projection per process and use indexed bounded reads. Tune pool/queue/MySQL memory through deployment configuration after actual measurement. |
| MICRO-05 | Keep integration provider-neutral. Deployment uses prebuilt compatible images and existing Compose direction with persistent private storage and verified encrypted off-host backup/purge ledger. |
| MICRO-06 | Keep infrastructure limits, security invariants and product quotas separate. Upgrades within verified safety bounds use configuration/redeployment or controlled data migration, with capacity testing before raising hard ceilings. |
| MICRO-07 | On representative 1 GB, capture idle/peak RSS and host memory, CPU, swap, latency, queue age, disk and restarts during concurrent auth/upload/render/sign/finalize, complex fixtures, recovery and overload. Set measured acceptance thresholds before release. Require safe overload, no OOM/restarts and no integrity loss in the accepted workload. |

The working scope is backend only. Any future UI follows the approved HTML. No platform admin role, dashboard, paid service or new runtime dependency is proposed.

## Review evidence

The independent pinned OpenAPI validator passed on the three-operation draft and the four existing inventories. Offline schema fixtures passed for seed and ceiling parity, invalid fields and numeric values, Unicode password payload boundaries, audit projections, and response header declarations. The graph and documentation checks passed.

Disposable loopback MySQL Community Server 8.4.13 accepted both candidate tables. The SQL rehearsal verified seed/time parity and four constraint failures, observed blocking between the singleton shared and exclusive locks in both directions, verified matching active/audit values after commit, and confirmed rollback of an active-row change after audit rejection. A synthetic history exercised the 1,000-record window and exclusive cursor boundary. These are schema and database-engine checks. Application migrations, route authorization, service/cache behavior, identity acceptance and Micro capacity remain to be verified.

## Isolated implementation checkpoint

The prototype selects a separate additive migration provider. The existing migration CLI and production route composition retain their original entry points. The v1 seed JSON lives with the configuration domain and is emitted by the server build. The default service policy accepts the five approved values. Only synthetic tests inject a policy that allows a revision to change the values.

The service uses the existing pool with one refresh per active advisory generation, at most two advisory DB reads during invalidation, and one in-flight history read. Advisory and history reads have a two-second response budget. The advisory expiry stays at five seconds from the start of the database read. The prototype enforces the four-kilobyte body cap and a three-second body read budget in the in-process boundary. A future deployed adapter must independently preserve those limits and reject duplicate or malformed raw headers before forwarding normalized requests.

Disposable MySQL 8.4.13 passed the migration and pinned Better Auth smoke. Evidence includes seed and repeat migration checks, principal and proof denial, shared credential-check admission, competing PATCH requests, no-op revisions, rollback and session-deadline rechecks, exact unsigned 64-bit revisions, bounded keyset history, cache expiry, and fresh database reads for authoritative admission. Production mount, deployed transport evidence, full feature-consumer checks and Micro capacity remain separate acceptance work.

## Controlled migration CLI candidate — 2026-12-15 IST

Under the existing CFG-R03 contract, the built migrator accepts the explicit `--runtime-config` argument to select the complete nine-migration provider. The default identity-only mode remains unchanged for the currently deployed identity preview. Unknown arguments fail before opening a database connection. The candidate CI exercises a separate disposable schema: six identity migrations, three additive configuration migrations, and a repeat run applying zero migrations. The disposable CLI case also checks preservation of an existing synthetic identity row, exact seed and audit equality, one history row after repeat, and fail-closed rejection of the old provider against the upgraded ledger. Initial standard CI (run 49561410070) failed formatting only. Pinned Prettier and full preflight passed in [draft runner 49568164972](https://github.com/gouthammanigonda/mudra/actions/runs/49568164972) (188 unit tests across workspaces, typecheck, lint, boundaries and build); exact formatted source was committed and the temporary workflow removed. [Standard engineering CI 49568565676](https://github.com/gouthammanigonda/mudra/actions/runs/49568565676) at `004154a651d18b412675abac4a1054b2d3e61331` passed, including the expanded MySQL CLI case, existing identity and configuration smoke, OpenAPI and graph checks. Private image and authentication rehearsal also passed. This revision integrates the exact tested source and CI bytes with main `6fe0274af8c02600757558a19b6c1f497a0145a6` after PR #62; combined CI and production migration review remain pending.

After applying the configuration migrations to a database, use the complete provider for subsequent migration commands; the old six-migration provider cannot safely manage a nine-migration ledger. Do not run the old migrator against an upgraded database. The deployment handoff must explicitly preserve this selection, verify the current ledger, TLS, migrator grants, recovery readiness and seed/audit readback, and retain the prior application image without removing additive tables. Do not run DDL on startup. No hosted migration or route activation is authorized by this checkpoint. PR #62 read adapter is now integrated; production composition and deployment remain gated.

## Owner approval checklist

1. Review **DOC-029 v0.1 CFG-R01** and the runtime JSON defaults file. Confirm the five unchanged seed values and proposed ceilings, with a separate product amendment required to make a different numeric policy effective.
2. Review **CFG-R02** and **OpenAPI v0.1**. Confirm the three routes and their access, private operator binding/recovery, password plus CSRF on writes and exact request/response applicability.
3. Review **CFG-R03**. Confirm both tables, atomic optimistic versions/audit and retention of 1,000 audit revisions.
4. Review **CFG-R04**. Confirm the five-second advisory cache, MySQL-based admission, existing-draft treatment and pinned in-flight/signing policy.
5. Review **CFG-R05** and explicitly choose **CR-003 v0.1 Option A** for isolated local execution or **Option B** for implementation after WP-0402 acceptance. The applicable gate record is reconciled on approval.

<!-- mudra-graph
[
  {
    "id": "DOC-029",
    "type": "document",
    "title": "Proposed runtime configuration foundation",
    "edges": [
      {"to": "CR-003", "type": "contains"},
      {"to": "DOC-027", "type": "depends_on"},
      {"to": "DOC-019", "type": "relates_to"},
      {"to": "DOC-017", "type": "relates_to"},
      {"to": "REQ-004", "type": "relates_to"},
      {"to": "REQ-006", "type": "relates_to"},
      {"to": "REQ-012", "type": "relates_to"},
      {"to": "WP-0403", "type": "relates_to"}
    ]
  },
  {
    "id": "CR-003",
    "type": "decision",
    "title": "Proposed isolated configuration development sequence",
    "anchor": "cr-003",
    "edges": [
      {"to": "WP-0402", "type": "relates_to"},
      {"to": "WP-0403", "type": "relates_to"},
      {"to": "DOC-028", "type": "relates_to"}
    ]
  }
]
-->

## WP-0403 entry and controlled integration — 2026-12-15 IST

Owner explicitly approved WP-0403 entry on 2026-12-15 IST (14:13:10 UTC, conversation), against exact main `eb32dad855d60b88ade3e70cc609e365c340a6b0`, under existing DOC-029 v0.1 CFG-R01–05 and CR-003 Option A, authorizing controlled configuration integration and frontend implementation while preserving all mandatory checks.

PR #59 integrated the isolated prototype; main engineering CI [49550945556](https://github.com/gouthammanigonda/mudra/actions/runs/49550945556) passed, including disposable MySQL configuration smoke, OpenAPI and generated graph checks. This entry supersedes earlier entry-pending statements only. First integration batch: explicit non-production injection of the read-only limits HTTP adapter, real synthetic MySQL/session smoke at the HTTP boundary, centralized FE read client and account-scoped advisory React Query hook. Admin operations remain unmounted; existing production and migration entrypoints unchanged. No new product limits, API shapes, visual design, security exception, paid service or public activation. Remaining controlled migration, deployed transport/authorization and applicable CFG-T01–06, F-03 and MICRO-07 verification remain binding.

## Controlled runtime read composition — 2026-12-15 IST

Combined migration/read integration PR #66 passed [engineering foundation 49573997768](https://github.com/gouthammanigonda/mudra/actions/runs/49573997768), private staging image and authentication preview rehearsal on `657a670922441c353d1084ae3366e583d5563af0`, then merged at `0657d9ee2bb73b2ef9b5456de3f9088475cc605c`. PR #63's tested migration bytes are preserved. This is integration evidence, not hosted migration evidence.

Next controlled candidate reuses the existing identity composition's account/CSRF resolver and existing database and lock pools with one default-policy configuration service. It requires a valid DB snapshot at composition time before exposing the read router. No startup DDL, automatic seed fallback, second identity instance for the shared resolver, admin mount or synthetic policy override is enabled in this read composition. The disposable MySQL smoke exercises missing schema, unsupported schema version, identity session projection plus configuration read on the same app, session revocation, existing transport denial checks and unmounted admin routes. Pinned [draft preflight 49575608414](https://github.com/gouthammanigonda/mudra/actions/runs/49575608414) passed (202 unit tests across workspaces, typecheck, lint, boundaries and build). The exact formatter output for both changed TypeScript paths was committed and the temporary workflow removed. The new real-MySQL assertions await standard integration CI. Existing production startup, periodic readiness, bounded shutdown for configuration traffic, deployed proxy/logging, applicable remaining CFG-T01–06, F-03 and MICRO-07 remain separate work. No live change or release approval inferred.

## Controlled read lifecycle — 2026-12-15 IST

PR #69 exact candidate `203949190b0e138a15170d63d3ba94b7f1c64831` passed all three standard workflows, including [engineering foundation 49576459881](https://github.com/gouthammanigonda/mudra/actions/runs/49576459881) with CFG_SHARED_IDENTITY_COMPOSITION_PASS and CONFIG_MIGRATION_UPGRADE_READBACK_PASS, and merged into main at `7fc35bac2f04db7098b72515165cb378b1dccf1a`. The next controlled read lifecycle candidate shares the existing validated advisory cache for readiness (maximum age five seconds, no background polling); readiness fails on unavailable/invalid configuration after expiry and immediately on stop. Admission closes synchronously; drain waits for admitted handlers and actual advisory DB reads, including those that outlive the response deadline, within the caller's shutdown budget. A false result means work remains; it is not cancellation or permission to close the shared pools as if drained. The controlled smoke tests readiness failure/recovery and shutdown denial; focused unit tests cover admitted and underlying work. Fresh CI pending. Production entrypoint, private ingress and pool ownership remain unchanged. No hosted activation or admin mount; remaining CFG verification, applicable F-03 and MICRO-07 remain binding.

The permanent develop integration direction (owner approval 15:45:11 UTC) supersedes the original branch baseline. Carry only the lifecycle batch onto verified develop `2f54c78d1ed1bc7100972d60e8b6fb65974a950a`; preserve deployment automation and stacked frontend work. Original pinned formatter completed, but draft preflight 49578628127 failed TypeScript because the test used Promise.withResolvers outside the current compiler library target. Replace only that fixture with an equivalent explicit promise resolver; no compiler/dependency change. Corrected pinned [preflight 49585509384](https://github.com/gouthammanigonda/mudra/actions/runs/49585509384) passed formatting, types, lint, boundaries, build and 204 unit tests across workspaces; all four formatted paths match the committed bytes. The temporary formatter workflow was removed. Standard MySQL/HTTP integration CI and synchronization with the latest develop remain required before merge. No main promotion or deployment.

Exact lifecycle candidate `f76d0a3b3bb55d74fa08557c5b576d68eb7f932e` passed [engineering foundation 49586411373](https://github.com/gouthammanigonda/mudra/actions/runs/49586411373), private staging image 49586411309 and authentication rehearsal 49586411551. Real MySQL/HTTP output includes CFG_READ_LIFECYCLE_PASS, CFG_SHARED_IDENTITY_COMPOSITION_PASS and CONFIG_MIGRATION_UPGRADE_READBACK_PASS. Synchronization PR #76 merged the verified main tooling into develop at `14ec5bccb998ca099cac16e1d65cfd553bbc12ba`; PR #78 became nonmergeable. This replacement candidate preserves all four tested source blobs byte-for-byte and retains both independent documentation histories. Fresh combined CI is required by the strict branch policy before integration. No main promotion, hosted activation, admin mount or release approval.

## Controlled server startup integration — 2026-12-15 IST

PR #79 exact candidate `f17d2ae860af671cd1911a6498110e2844007191` passed [engineering foundation 49589285307](https://github.com/gouthammanigonda/mudra/actions/runs/49589285307), private staging image 49589285289 and authentication rehearsal 49589285284; merged into develop at `43b41276cfda43c553246d4492d04ac34bc30c21`. The MySQL/HTTP output contains CFG_SHARED_IDENTITY_COMPOSITION_PASS, CFG_READ_LIFECYCLE_PASS and CONFIG_MIGRATION_UPGRADE_READBACK_PASS. The next controlled server factory checks the six installed identity tables and valid configuration snapshot before returning an app, mounts only the existing identity and read-only configuration routes, and borrows the caller's existing pools and session resolver. Readiness combines configuration validation and the existing identity DB connectivity probe; the probe is tracked through shutdown. All three lifecycle participants stop admission before awaiting drain under the same caller-supplied budget. The caller retains listener and pool ownership; a false drain result is not cancellation or safe pool closure. The existing MySQL smoke now exercises the combined factory, trusted-loopback peer validation, shared sessions, readiness failure/recovery, both route groups rejecting after stop, and liveness. Pinned [draft preflight 49598776632](https://github.com/gouthammanigonda/mudra/actions/runs/49598776632) passed 204 unit tests, formatting, typecheck, lint, boundaries and build. Exact formatter output for both changed TypeScript paths committed; temporary workflow removed. Standard integration CI remains required. Synchronization PR #81 is still open: GitHub rejected its merge with required foundation check expected, despite successful reported workflows; do not bypass protection. No production entrypoint, Nginx, deployment setting, public route, numeric policy, provider, or admin mount changes. Final process/pool shutdown and bounded deployed readiness/transport checks remain pending, along with applicable CFG, F-03 and MICRO-07 checks.

## Controlled admin transport candidate — 2026-12-15 IST

Under approved DOC-029 v0.1 CFG-R02 and WP-0403 entry, prepare the isolated Express adapter for the two existing admin paths only. Validate raw method/path, singleton headers, body framing, exact write Origin, peer mode, UTF-8 JSON media type and identity content encoding before dispatch to the existing authorization boundary. Bound incoming PATCH bodies to 4096 bytes and 3000 ms, including chunked input; close the connection for rejected incomplete input. Keep credentials out of logs and reject any returned Set-Cookie. The existing domain boundary continues to own schema, session, operator, CSRF, password, revision and database authorization. Synthetic loopback HTTP transport tests added; actual MySQL authorization and process composition must be reconciled with PR #83, including draining underlying history/write work, before any mount. Fresh verification pending. No new API shape, effective limit, dependency, production entrypoint, deployment or admin activation.

Admin transport preflight 49601429508 failed during pinned formatting: two regex literals were over-escaped during source generation, before any test ran. Corrected the literals to match the approved media/framing rules and separated the Express request type from the web Request type. Added a real incomplete chunked-body deadline fixture; corrected candidate 394cadcc4860c1d0302ff17ed09481b5c5805543 requires fresh verification. PR #83 subsequently merged the controlled startup implementation into develop at 7c035e6f01ac89f857fcdb7c8eeda4500da37236 (engineering CI 49600223250, CFG_CONFIGURED_SERVER_PASS). Preserve that startup and reconcile the admin candidate with the latest protected develop, including the separate deployment synchronization PR #85; no approval or deployment inferred.

Corrected pinned [preflight 49603362661](https://github.com/gouthammanigonda/mudra/actions/runs/49603362661) passed formatting, typecheck, lint, boundaries, build and 209 unit tests, including five new admin transport HTTP tests. Reused the exact formatter output on develop `7c035e6f01ac89f857fcdb7c8eeda4500da37236`. Integrated an additional synthetic loopback MySQL smoke with a separate verified bound operator, ordinary account and anonymous denial, wrong CSRF/password, valid no-op, stale revision, cursor rejection, unchanged audit and session inactivity clock. Fresh combined verification required. Admin operations remain unmounted in production; lifecycle coverage of history/write operations, owner binding/rebind and hosted ingress/log evidence remain pending. No scope or contract change.

Combined pinned [preflight 49603908335](https://github.com/gouthammanigonda/mudra/actions/runs/49603908335) passed formatting, typecheck, lint, boundaries, build and 209 unit tests. PR #85 integrated deployment-only synchronization at develop `b8df6f729751a0180cdf51c73bdbf61e9851f08c`; carry exact tested/formatted admin source and both smoke paths onto that base without changing either startup or deployment code. No temporary formatter workflow in this candidate. Standard real-MySQL and protected integration CI still required. The admin router is only explicitly mounted in synthetic tests; actual process composition, owner rebind, history/write drain, host ingress and activation are separate pending checks.

## Controlled operator binding and lifecycle — 2026-12-15 IST

PR #87 exact candidate `6f380db1941896319d3d41306f35a852b0fd5ad9` passed [engineering foundation 49607175492](https://github.com/gouthammanigonda/mudra/actions/runs/49607175492), private staging image 49607175419 and authentication rehearsal 49607175625. Real MySQL/HTTP output included CFG_ADMIN_HTTP_AUTH_PASS, CFG_CONFIGURED_SERVER_PASS and CONFIG_MIGRATION_UPGRADE_READBACK_PASS. Merged into develop at `c005a313517a3db0bd2e0ae5f18d82aa91cf9ee2`. Next controlled candidate accepts an optional exact immutable operator ID, validates it before schema checks and only injects the two admin routes when supplied. One existing service and account/CSRF resolver handle all three configuration operations. Shared lifecycle stops new boundary work; writes remain tracked through their awaited proof/transaction, and history reads remain tracked through actual DB completion even after response timeout. No second history slot, pool or service. Rebind smoke drains and closes the old listener before creating a new bound composition; verifies old/new eligibility and both admin routes rejecting after stop. Added unit assertions for environment ID validation and a timed-out history read retaining its slot until underlying completion. Existing unbound composition remains read-only. Transport admission preceding the boundary is bounded independently; the listener and pool owner remains responsible for closing ingress and not treating a false drain as cancellation. Pinned [preflight 49609756040](https://github.com/gouthammanigonda/mudra/actions/runs/49609756040) passed 211 unit tests (71 server), formatting, types, lint, boundaries and build; exact formatted source committed and temporary workflow removed. Real MySQL rebinding smoke and combined integration CI remain required. No production entrypoint or environment binding, live operator assignment, public route, approved effective limits, deployment, or gate change. Production process/pool integration and hosted verification remain pending.

## Controlled configured-process candidate — 2026-12-16 IST

PR #88 exact candidate `629915bf68101232d2a55ecd9ac35a54bca256ac` passed [engineering foundation 49615614977](https://github.com/gouthammanigonda/mudra/actions/runs/49615614977), private staging image 49615615028 and authentication rehearsal 49615615135, with real MySQL CFG_OPERATOR_REBIND_LIFECYCLE_PASS, CFG_ADMIN_HTTP_AUTH_PASS and CFG_CONFIGURED_SERVER_PASS. Merged into develop at `e19b2b2288773662416a15ab3ac538465cb24329`. The next explicit configured-preview entrypoint reuses the existing production configuration validation, normal and lock pools, shared identity/configuration composition and trusted-loopback transport. The normal mysql2 pool is owned by its Kysely dialect and borrowed by identity; the lock pool has a separate single owner. Signal handling is registered before composition, suppresses listener startup if stop is already requested, and uses a bounded shutdown helper: stop ingress, stop admission and drain, wait for listener closure, then close pools. One deadline covers these operations; failure exits unsuccessfully rather than treating unfinished DB work as cancelled. Startup does not migrate, seed, provision or call external providers. Unit cases cover ordering, failed drain, late completion, early stop and failed cleanup; disposable MySQL smoke exercises actual two-pool closure. Pinned [preflight 49621838817](https://github.com/gouthammanigonda/mudra/actions/runs/49621838817) passed formatting, typecheck, lint, boundaries, build and 215 unit tests (75 server). Exact formatter output committed and temporary workflow removed. Standard real MySQL pool shutdown and combined CI remain required. The existing identity-preview and development entrypoints, Docker/service invocation and public ingress remain unchanged. This is an explicit candidate, not authorization to launch it on Oracle; startup-failure/process-signal rehearsal, hosted migration ledger/grants, exact ingress/log evidence, CFG acceptance and applicable F-03/MICRO-07 remain separate requirements. Existing startup checks are read-only and the external supervisor must still enforce a startup deadline. PR #89 is the separate deployment synchronization path; preserve concurrent work.

## Configured process signal rehearsal — 2026-12-16 IST

PR #91 exact candidate `a2bc7a06d92f896eab089d783e8369225398a06c` passed [engineering foundation 49625182092](https://github.com/gouthammanigonda/mudra/actions/runs/49625182092), private staging image 49625182371 and authentication rehearsal 49625182174. Actual MySQL output includes CFG_PROCESS_POOL_SHUTDOWN_PASS, CFG_OPERATOR_REBIND_LIFECYCLE_PASS and CONFIG_MIGRATION_UPGRADE_READBACK_PASS. Merged into develop at `70be7ff0a5a71c8c6f9f37c46d3adbb69e986799`. Next candidate adds a subprocess smoke invoking the compiled configured-preview entrypoint with an explicit synthetic-only environment inside the existing disposable certificate-validated MySQL fixture. Verify missing config schema fails without auto-migration, malformed owner binding fails, unsupported stored version fails, valid readiness and protected anonymous requests, both SIGTERM and SIGINT clean exit, and unchanged configuration revision. Child waits are bounded, failed fixtures are terminated, and only fixed result markers are emitted; no actual provider credentials, mail or OAuth requests. Reuse existing TLS CI step rather than adding another service or relaxing production TLS. Pinned [preflight 49627927390](https://github.com/gouthammanigonda/mudra/actions/runs/49627927390) passed 215 unit tests, formatting, types, lint, boundaries and build. Exact formatted smoke source committed; temporary workflow removed. Actual TLS subprocess execution requires standard integration CI. This is not a hosted acceptance or full load test. Existing production service invocation remains unchanged; hosted migration/grants, ingress and logging evidence, remaining CFG-T01–06, F-03 and MICRO-07 remain applicable. Separate synchronization PR #89 is not merged; do not overwrite concurrent deployment work.

## WP-0403 approved upload consumer schema

Owner explicitly approved UPLOAD-SCHEMA v0.2 UP-S01–06 at `4661a1ae401b31749b1e540fac18fc1d543fd98e` on 2026-12-16 IST (2026-12-15 20:06:46 UTC, conversation). Retain approved DEL v0.2; nullable live owner only for activated retained documents, non-null reservation owner, immutable pinned policy, five-table initial slice, explicit RESTRICT and coordinated migration order. No public activation or deletion release waiver. The approved amendment is in DOC-017. See [DOC-017 amendment](database/PHYSICAL_SCHEMA.md#wp-0403-upload-persistence-reconciliation--upload-schema-v02-approved-2026-12-16-ist). PR #94 merged after actual TLS subprocess verification (engineering CI 49628741179, CFG_CONFIGURED_PROCESS_SIGNAL_PASS). Configuration consumer DDL and bounded snapshot decoding are isolated. CFG-T05, real admission/acceptance transactions and resource verification remain pending.
