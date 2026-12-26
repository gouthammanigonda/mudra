# Mudra — Data Consistency Contracts

> Canonical visuals: [Design system](../../../design-reference/design-system.html) · [26 screens](../../../design-reference/index.html).
- ID: DOC-018
- Revision: v0.3
- Work package: WP-0302 Batch 03
- Approval: prior owner-approved baseline; v0.3 delegated security reconciliation, 2026-12-06 IST
- Execution: Done (contracts only; verification pending)
- Accountable: Product owner
- Updated: 2026-12-01 IST
- Governing: [Physical schema](PHYSICAL_SCHEMA.md), [Logical model](LOGICAL_MODEL.md), [Business rules](../../01-product/BUSINESS_RULES.md), [Backend architecture](../BACKEND_ARCHITECTURE.md), [Frontend architecture](../FRONTEND_ARCHITECTURE.md), [Physical ADRs](../decisions/ADR-038-044-physical-schema.md).

## 1. Time and version contract (CON-01)

Store absolute event instants in UTC DATETIME(3), set connection timezone UTC, obtain authoritative UTC_TIMESTAMP(3) in the transaction AFTER acquiring relevant locks, and use that sampled instant for the transition and associated records. For long operations recheck time at the final guarded transition. Acceptance linearizes at guarded write under lock and is effective only if committed; do not promise commit wall-clock precedes deadline. API instants ISO 8601 UTC with Z and milliseconds, server/client conversion tested; date-only PDF field values YYYY-MM-DD, displayed DD/MM/YYYY, initial default from signer local calendar, never recomputed on resume. No inferred timezone or conversion of date-only values. UTC duration arithmetic: 14-day request, 7-day link, 24h verification, 30m reset, 30-day inactive draft, 90-day terminal/failed retention, rolling 24h limits, inclusive expiration at now >= deadline. Revision/fence BIGINT UNSIGNED encoded decimal strings across JSON; compare as bigint or SQL, not JS Number. Explicit last meaningful update vs operational job/access changes: only persisted meaningful draft changes reset inactivity; reads/failed saves do not. Stable event ordering (occurred_at,id), ties deterministic not a guarantee of causal order. Timestamp question answered without changing approved type.

## 2. Transaction and revision protocol (CON-02)

Candidate isolation READ COMMITTED for explicit-lock transactional commands; verify MySQL configuration and isolation behavior under load. Lock document primary row first, then recipient or ordered child IDs, then associated job/event rows where needed. User-owned theme mutations lock auth user row first. Object reference operations lock object rows in stable order AFTER document locks; object sweeper locks object only and never acquires document locks, checks actual references before marking DELETING. Worker claim/heartbeat separate short job-only transaction; release before domain work. All domain queries scoped; permission, state, expiry and revision rechecked in transaction. No network, PDF processing or storage streaming inside locks. Retry entire transaction on deadlock/lock timeout at most twice with jitter only when safe, rollback first; unknown commit outcome reconcile by idempotency key/read, never blind retry. Exact lock/index feasibility tested with real MySQL before release.

Draft update: expected revision + full validated changed configuration (atomic bounded patch/snapshot contract in Batch 04), lock document, verify owner/DRAFT/unexpired retention, compare expected revision; mismatch 409 REVISION_CONFLICT with current revision and safe reload option; success increments revision once for meaningful edit, returns confirmed version/time; no-op no revision/time bump. 2s idle client serialize, capture edit generation, never clear dirty state for newer edits; no overlapping autosaves. Explicit Save/Continue/Activate waits confirmed revision; no last-write-wins. Signing same per recipient draft revision and lock; no write after submission. Theme save/apply checks both theme and preference revisions where affected; max three custom themes and unique normalized name under user lock. Active deletion atomically restores base. Upload acceptance/file/recipient mutations advance document revision, invalidate stale AI runs; client reconciles upload success rather than silently overwriting other edits.

## 3. Lifecycle, activation and submission (CON-03)

Activate exact saved revision: validate ownership/verified account, no outstanding uploads, all limits and fields, freeze configuration and snapshot, set AWAITING, sample deadline +14 days, create grants and intended notification jobs/events in same transaction. Self-only enters signing on activation, no invitation. No direct status setter. Submission: lock document then recipient; verify authorized signer, active state and now < expires_at; validate exact snapshot, expected signing revision and all required and populated optional values. Accept final saved values (or atomic validated payload, API contract later), freeze field_value/mark rows, insert unique submission, mark signer Signed, append event. Count remaining signers under same document lock, viewer excluded; PARTIAL if remaining, else FINALIZING plus unique finalization job. Identical already-accepted submission returns existing safe confirmation only if actor still authorized for read/reconciliation, even after deadline or completion; conflicting repeat rejected. Never re-enable writes. Cancellation/expiry compete under same lock; at deadline reject submission even if sweep delayed; cancellation allowed only eligible active state, finalize already accepted cannot be cancelled. Expiry task idempotent. Archive separate Completed/Cancelled only. Received cancelled/expired minimal title/status; owner retains authorized management. Finalization failure preserves submissions. Retry starts new generation only from failure; retention original failure deadline not extended by retry; successful completion starts 90-day retention.

## 4. Idempotency, events and throttles (CON-04)

Require opaque client operation keys for activation, submit, duplicate, resend/reissue, manual retry and other non-idempotent commands (exact endpoint matrix next batch). Scope by stable actor/recipient identity + document + operation; current access checked on replay, replacement grants do not create new submission identity. Unique scoped digest/key; canonical versioned request fingerprint (HMAC for sensitive inputs, secret lifecycle WP-0303); same key + same fingerprint returns authorized current safe result reference, different fingerprint 409 IDEMPOTENCY_CONFLICT. Commit dedupe record with domain mutation, jobs and events; concurrent insert serialize under parent lock or unique conflict handling. Never cache raw link or full sensitive response. For resource creation without parent use actor scope and unique-key reservation in same transaction. Proposed 24h minimum replay record lifetime for ordinary commands, bounded by retention; activation/submission/final artifact uniqueness and domain state durable until purge, not dependent on replay cache. Exact duplicate semantics after key expiry disclosed in API. Failed validation/rolled-back writes do not consume operation success or quota. Resend 60s and max 5 per recipient per rolling 24h; final reissue separate purpose; manual retry 60s and max 5 per document; check and record under document lock, count committed owner operations only, not automatic jobs. Use activity_event with unique operation key, typed event and actor for manual retry/resend/final reissue; propose index(document_id,event_type,occurred_at,id), recipient-specific index if needed; no new table required initially. Durable operation time counted in window (now-24h,now]; exact boundary eligible at 60s. Provider accepted/delivered distinct, verified event dedupe, out-of-order delivery transitions safely reconciled. Activity first viewed per recipient/version, first start, one submit, one completion; final download served per successful authorized request, no claim of local save. Safe metadata only.

## 5. Durable worker (CON-05)

Proposed initial operational defaults for testing, not measured production settings: poll 1s with idle backoff up to 5s, lease 120s, heartbeat 30s, concurrency one PDF job and two email jobs per worker process, separate bounded execution for CPU-intensive PDF so heartbeat not blocked, PDF processing deadline candidate 5 minutes, network calls finite timeout. Select runnable jobs by run_at/id with indexed locking SKIP LOCKED candidate; reclaim expired leases in separate indexed pass; claim increments fence and attempt atomically; commit claim then process. Heartbeat/ack only if same fence/owner and lease valid, DB time. Expired claims count as attempts; exhausted claim recovery records failure even if worker disappeared. A failed or lost attempt retries only if eligible and attempt budget remains; finalization initial +2 automatic retries, delays 30s then 120s after failure detection, jitter bounded for load; crash recovery and permanent unsafe input policy must preserve REQ-019 (fail safely, no fake attempts; approved retry budget for retryable failures). Manual retry separate generation with three-attempt budget; use job logical key per snapshot/generation, persist generation allocation under document lock, derive next from durable finalization job/attempt history; explicit generation column amendment if needed. Finalization attempt row created atomically at claim or reconcile missing attempt using job attempt/fence; do not acquire domain locks in claim transaction. Before any consequential commit lock document then job and check fence, lease, state, retention and generation. Email candidate initial +2 bounded retry attempts for transient failure; uncertain provider acceptance reconciled, reuse stable provider idempotency key where supported; no claim of exactly-once external delivery; after provider dedupe horizon don't blindly resend. Permanent failures visible, eligible owner resend per approved rules. Graceful shutdown stop claims, drain or expire leases. No automatic reminders.

## 6. PDF coordinate and value contract (CON-06)

Propose canonical unrotated native PDF user-space coordinates (absolute bottom-left axes, x right, y up, no subtraction of crop origin in stored coordinates). Page identity independent of order; source page index zero-based, file position zero-based contiguous. Store x,y,width,height in native units DECIMAL(18,6), page media/crop boxes and UserUnit, rotation 0/90/180/270. Effective visible box determined by parser (crop intersect media where applicable) and validated against independent renderer; negative origins allowed. Use PDF.js viewport affine transform [a,b,c,d,e,f]: screenX=a*x+c*y+e, screenY=b*x+d*y+f. Input coordinates relative to page CSS viewport (not canvas device pixels); inverse using nonzero determinant, map all four corners, take min/max. Quantize once at commit to 6 decimal places, deterministic half-away-from-zero candidate; validate quantized rectangle inside effective box, strictly positive size, overlap iff intersection area positive (touching edges allowed, no hidden tolerance). CR-001: geometric overlap detection is advisory for manually placed fields, not an activation invariant; AI candidate rejection unchanged. Exact minimum sizes/text-fit thresholds and supported PDF UserUnit/geometry bounds depend on fixture feasibility; no silent clamping. Frontend gesture preview transient, zoom changes projection only. Cross-page move uses target inverse transform and validates geometry. Orientation: inserted values upright in displayed original page orientation; backend must apply inverse page rotation to text/image orientation and use transformed corners, not merely copy screen width/height. Shared pure package and fixture proof required; PDF.js/pdflib outputs may disagree on inherited boxes/rotation, reject unsupported unsafe geometry explicitly per requirements or reopen ADR-012 if supported scope cannot be met. No feasibility claim.

Canonical JSON manifests versioned, stable key ordering, UTF-8, explicit ordered arrays, decimals serialized fixed 6-place strings, bigint strings, no undefined/NaN, Unicode content preserved (normalization only where explicitly required). SHA-256 for integrity of manifest and final bytes, keyed digest for sensitive value fingerprint where applicable; no legal signature claim. Dates YYYY-MM-DD; radio one selection/group, checkbox boolean, text/mark payload discriminated by type, blanks explicit; exact schema and canonical serialization implementation tests in API/feasibility. Submission hash references immutable accepted values and immutable mark content IDs/checksums. Test fixtures: all rotations, nonzero/negative origins, crop boxes, UserUnit, zoom/DPR, mixed sizes, cross-page moves, all eight types, typography, overlapping boundaries and round-trip tolerance after quantization. No runtime tests executed.

## 7. Upload, final publication and retention (CON-07)

Reserve upload bytes/file slot under document lock, including active reservations; stream privately outside lock, validate actual size, PDF safe parse/page count and checksum; acceptance locks document/reservation/object, checks expiry and aggregate count/bytes/pages, persists metadata and advances revision; reject/release on conflict; no partial accepted invalid file. 25,000,000 bytes, 10 PDFs, 50 pages, 10 recipients, 2MB uploaded marks. Staged object not readable by recipients. Reserve or record object metadata before external write, immutable unique attempt keys, no overwrite. Finalization reads frozen snapshot and submitted values, creates private staged artifact, independent validation and stored-byte integrity; transaction locks document/job/object, verifies current generation and valid lease, no purge, unique final artifact, records Completed + completion jobs + event atomically. On uncertain commit reconcile canonical row; stale attempts cannot replace it. Cleanup locks object and checks all referencing rows including pending reservations/attempts; mark DELETING before external delete, disallow new references, retry deletion and confirm absence before metadata removal. Purge starts with durable document fence and access denial; remove dependent rows in bounded ordered transactions, keep tombstone/job references until cleanup safe, release shared references without deleting retained duplicate originals. Orphan sweep for staged/abandoned objects; no public exposure. Failed finalization notice timing proposed 7 days before purge, recheck state before sending; exact notice/backup/account deletion and secure payload design WP-0303. Deadline does not extend during failure retry; purge wins over stale publication; if recovery commits before purge begins and still eligible, completion retention applies.

## 8. Verification and approval

CON-01 timestamps/revisions/date-only; CON-02 lock and optimistic revision protocol; CON-03 activation/submission/lifecycle; CON-04 idempotency, activity and quotas; CON-05 worker leases and bounded retries (timings provisional); CON-06 canonical PDF coordinates and serialization (conditional fixture verification); CON-07 upload, staged publication and purge consistency.

Proposed refinements to DOC-017 before migration: index for manual-operation counting, explicit last-meaningful timestamp if updated_at cannot exclusively represent it, finalization generation allocation/attempt recovery, durable purge coordination and secure notification delivery payload. No physical schema alteration silently approved; reconcile in later revisions. Test concurrent last signers, deadline boundary under lock, lost responses, stale autosave, quota races, lease expiry/reclaim/exhaustion, stale publication, upload races, duplicate/purge references, webhook replay, theme conflicts and PDF geometry fixtures. Real MySQL/worker/browser tests not run. Next Batch 04 REST/OpenAPI contracts, Batch 05 consolidated validation; WP-0303 security and WP-0304 deployment/testing; G3 pending.


Owner approved CON-01–07 at `80bed8754e5a69ddb6d9bcf4aa3ad51c8d74dc98`, no change requested; coordinate explanation requested. [ADR-045–051](../decisions/ADR-045-051-consistency-contracts.md); [DOC-019 REST API proposal](../API_CONTRACTS.md).


## Approved reconciliation — 2026-12-02 IST

VAL-01–04 supersede earlier candidates: use nullable-document owner-scoped first-upload reservation, atomic first acceptance, separate last_meaningful_at, persisted finalization_generation allocated under document lock, cancellation reason and approved activity index. File removal atomically removes fields on its pages without additional confirmation, never reassigns them across pages. Inclusive local dates require valid IANA zone and UTC half-open range. Active theme name-only rename may save without Apply; active token changes require Apply. Own applied image mark retrieval authorized by current recipient context; not a global mark library. Security/cleanup details pending. [ADR-059–064](../decisions/ADR-059-064-consolidated-contracts.md).


## Security reconciliation v0.3
[DOC-025](../security/SECURITY_CONSOLIDATION.md) governs atomic secret creation with notification/grant, restricted decrypt and bounded expiry, monotonic qualifying session activity, durable HMAC counters and purge fencing. Persist external purge record durably before irreversible deletion; fail closed on incomplete recovery ledger. No distributed atomicity claim. Owner rolling quotas unchanged. Exact ledger provider and restore/key drills pending WP-0304/G3.

### Post-deletion idempotent replay readiness contract — 2026-12-23 IST

- `inspectAccountUploadCleanupReadiness` remains strictly fenced (`requireFencedDocumentCleanup` mandatory) for all existing/active fenced inspections.
- `inspectAccountUploadReplayReadiness` is the reusable fail-closed companion for `createIdentityCleanup` idempotent replay: the caller must verify independent durable intent authority (`readDurableAccountIntent`) **outside** all database locks first. Inside the transaction it locks `user` → `identity_delete_fence`, rejects any existing unfenced account or mismatched fence, and returns `authorityState: 'fenced' | 'post-deletion-absent'`. When both `user` and `identity_delete_fence` are absent it still executes the full DOC-018 read-only inventory (`document` → `upload_reservation` → `idempotency_record` across all retained keys → `document_file` → `storage_object` → `job` → validated `cleanupObligations` and `unmountedReferenceTables`), failing closed on any residual record, unmounted table, malformed `job.payload.objectId`, or missing/unavailable/malformed obligation authority. Zero external network IO inside database locks.


## CR-001 — Owner-approved overlap amendment (2026-12-06 IST)
Stable final layer order must be based on immutable configuration and stable field identity, never signer submission arrival order. Exact comparator and visual fixtures to be verified before WP-0406; no new persisted z-index or public contract authorized.

<!-- mudra-graph
[
  {
    "id": "DOC-018",
    "type": "document",
    "title": "Data consistency contracts",
    "edges": [
      {
        "to": "DOC-017",
        "type": "depends_on"
      },
      {
        "to": "DOC-016",
        "type": "depends_on"
      },
      {
        "to": "DOC-015",
        "type": "depends_on"
      },
      {
        "to": "DOC-014",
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
        "to": "REQ-005",
        "type": "relates_to"
      },
      {
        "to": "REQ-006",
        "type": "relates_to"
      },
      {
        "to": "REQ-007",
        "type": "relates_to"
      },
      {
        "to": "REQ-008",
        "type": "relates_to"
      },
      {
        "to": "REQ-009",
        "type": "relates_to"
      },
      {
        "to": "REQ-010",
        "type": "relates_to"
      },
      {
        "to": "REQ-011",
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
        "to": "REQ-014",
        "type": "relates_to"
      },
      {
        "to": "REQ-015",
        "type": "relates_to"
      },
      {
        "to": "REQ-016",
        "type": "relates_to"
      },
      {
        "to": "REQ-017",
        "type": "relates_to"
      },
      {
        "to": "REQ-018",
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
      },
      {
        "to": "REQ-022",
        "type": "relates_to"
      },
      {
        "to": "REQ-023",
        "type": "relates_to"
      },
      {
        "to": "REQ-024",
        "type": "relates_to"
      },
      {
        "to": "REQ-025",
        "type": "relates_to"
      },
      {
        "to": "REQ-026",
        "type": "relates_to"
      }
    ]
  }
]
-->


## CR-002 — owner-approved recovery gate amendment
CR-002 v0.1 RCV-01–03 approved by product owner (2026-12-07 IST, 2026-12-06 21:32:51 UTC, explicit go-ahead following review), proposal commit 485e60403e60aca77370abf281d77422d57d6ae0; implementation and F-01/F-02 acceptance remain pending.
See [approved CR-002](../../04-planning/PROJECT_STATUS.md#cr-002) for exact contract. The baseline now includes 28 application tables plus four library tables; 46 Mudra REST operations unchanged. Library-owned hashing, token validation and sessions remain; controlled latest-only digest gate, atomic single-use claim, fail-closed ambiguous results, fixed same-origin confirmation and no raw-token logging. No new public payload contract or UI change approved. Historical counts and approvals remain historical. Verify issuance/consumption ordering, expiry, replay, account isolation, delivery, revocation and raw-route bypass before enabling recovery.

## DEL v0.1 — proposed consistency obligations

Owner approved the account-deletion and account-bound recipient authorization direction in conversation, 2026-12-16 IST (2026-12-15 19:25:13 UTC). This approves product direction, not an exact technical contract revision, implementation acceptance or deployment. Establish deletion fencing and a consistent account/document lock order across login, recovery, Google callbacks, recipient binding, activation and upload acceptance; recheck authority in each conflicting write. Identity records must be removed atomically where possible; object/provider cleanup uses durable retryable work, not an external action inside a database transaction. Preserve document-bound values and shared objects until their own retention allows cleanup. Verify uncertain responses, duplicate requests, stale jobs, deletion/restore replay and no account resurrection. Exact lock order, ledger and worker contract pending review.

## Approved upload snapshot and deletion reconciliation

Owner explicitly approved UPLOAD-SCHEMA v0.2 UP-S01–06 at `4661a1ae401b31749b1e540fac18fc1d543fd98e` on 2026-12-16 IST (2026-12-15 20:06:46 UTC, conversation). Retain approved DEL v0.2; nullable live owner only for activated retained documents, non-null reservation owner, immutable pinned policy, five-table initial slice, explicit RESTRICT and coordinated migration order. No public activation or deletion release waiver. The approved amendment is in DOC-017. [DOC-017 amendment](PHYSICAL_SCHEMA.md#wp-0403-upload-persistence-reconciliation--upload-schema-v02-approved-2026-12-16-ist). Pinned configuration does not pin authority; recheck deletion fence and exact live owner at reservation and acceptance. Exact cross-domain locking and cleanup protocol must be reconciled with DEL-P03 before implementing conflicting writes. No change to existing product limits, retention or authorization semantics.

## Approved prospective retention — RET-02/03

Owner explicitly approved DOC-029 v0.2 RET-01–06 exactly at `b1e7b22bcaf2a663b12d74273368b61277c5d066` (PR #100), 2026-12-16 IST (2026-12-15 21:18:57 UTC, conversation). Implementation and verification authorized within owning work packages and existing release gates. No change to effective defaults or numeric policy; no production migration, public activation or gate waiver.

CON-01/02/03/07 use pinned applicable duration/revision and persisted purge_at under authoritative UTC and required locks. New draft or terminal transition pins live policy; meaningful draft edits reuse original duration; failed retry retains first failure deadline; successful eligible completion pins completed duration. Purge never recomputes from current config. Preserve DEL-P03 and external purge ledger. [Exact contract](../RUNTIME_CONFIGURATION.md#retention-configuration-amendment--doc-029-v02-proposed-scope-approved).

### DEL-P03 / UP-S05 / RET-02 reconciliation

The combined order starts with identity authority. Deletion and Google operations requiring the global Google account lock acquire it before the per-user recovery lock. Any operation taking both uses that same order. The per-user recovery lock and applicable identity row locks protect the exact account and session check and the deletion fence check before acquiring the live configuration singleton lock (`FOR SHARE` for admission). Acquire the applicable document and reservation row locks after configuration and sample database UTC after the required locks. Paths that only need a suffix must not acquire an earlier lock afterwards. A first upload has no document row to lock, so same-account admission and deletion must still serialize at the account boundary. The transaction retains its authority locks until commit or rollback.

The reservation's pinned policy supplies its attempt limits at acceptance. Recheck the live account, deletion fence, configuration validity, document ownership and lifecycle, and locked reservation state. If deletion commits first, stale acceptance must fail. If acceptance commits first, deletion must see and explicitly handle the resulting draft and references. Object IO, PDF parsing and mail run outside database locks. Independent intent and restore replay require fail-closed handling if ledger state is uncertain. A challenge row, its foreign key and the existing Google or recovery locks alone provide no deletion fence. Login and all session-producing paths still require verification against the same fence. Require both commit orders in concurrent MySQL tests before implementing conflicting service writes under UP-S05.

Current source places the session lock before the user row in profile updates, explicit Google linking and configuration operator writes. Keep that order when an operation needs both rows. Password recovery uses the per-user lock. Explicit Google linking takes state, then Google account, then per-user locks, while the ordinary Google callback takes state and Google account locks. Credential signup and login currently call the shared Better Auth handler after request admission. Rate admission is separate from deletion authority. Cover these differences, token issuance and consumption, and session activity in the fence review before changing the identity write paths.

### Approved fence-first deletion ordering

Owner explicitly approved the fence-first execution and shared recovery-ledger direction in conversation on 2026-12-16 IST (00:40:58 UTC), against the review of DEL v0.2 and DOC-018 at PR #92 head `8400f8dcfeb4a010134bc81c2dc8609ed5c6ccd3`. This amendment supersedes the prior DEL-P03 ordering only; DEL-P01/02/04/05/06, UP-S05, RET-02 and existing gates remain binding.

Commit the preparatory account fence under the reconciled identity/session/user lock order before external ledger I/O. All account-bound authority reads and final writes must check that fence. Release locks before writing and confirming the independent deletion intent. Do not acknowledge durable intent or irreversibly delete data until independent persistence is confirmed. Reconcile uncertain writes by immutable intent ID; no blind retries or automatic unfencing. Cleanup reacquires the required ordered locks, handles every reference created before the fence and rejects new conflicting writes. The deletion linearization point for live account authority is the committed fence, not physical user removal. Preserve pinned reservation quotas but never pinned authority. Both upload/fence commit orders, concurrent login/session creation, stale OAuth/recovery callbacks, crash before and after external intent confirmation, duplicate intent, unavailable ledger, cleanup interruption and isolated restore must be verified. A restored snapshot preceding an unrecorded fence cannot prove an accepted intent; never acknowledge such intent and fail closed on unresolved recovery evidence. See [approved identity amendment](../security/IDENTITY_AND_SESSIONS.md#del-v02--approved-fence-first-recovery-amendment). No schema or migration ID specified here.

### Owner-confirmed ordinary OAuth and deletion ordering — 2026-12-16 IST

Apply [DEL-P03-OAUTH v0.2](../security/IDENTITY_AND_SESSIONS.md#del-p03-oauth-v02--owner-confirmed-account-specific-ordering): if ordinary login resolves the original ID first, later fencing revokes all its sessions; if physical identity removal commits first, a valid ordinary Google callback may register a new immutable ID. While fenced and pending, deny old account authority. Never restore old-ID proofs or data to the new account, and never invalidate unrelated users' OAuth attempts. No global invalidation or new marker/tombstone/generation; existing locks and provider checks stay. This clarifies the earlier stale-callback/no-resurrection obligations without waiving independent recovery or cross-domain acceptance.
## UP-IDEM v0.1 — upload retry and atomic result proposal (PROPOSED)

2026-12-17 IST. Applies only to the two WP-0403 upload operations. DOC-017 already describes idempotency_record, CON-04 requires scoped replay and atomic result, and the existing OpenAPI requires Idempotency-Key (16–128 characters). The disposable 19-entry provider merged in #146 does not implement that table. This supplement requests the exact remaining scope, not new business functionality. No public route, permanent migration allocation, provider change, or security exception is authorized by this proposal.

| Decision | Proposed behavior | Alternative / trade-off |
|---|---|---|
| UP-I01 | Implement existing DOC-017 idempotency_record only, with opaque UUID, nullable document FK RESTRICT, three BINARY(32) digests, operation VARCHAR(48) ASCII binary, bounded strict JSON result reference (file ID, committed revision, duplicateWarning), UTC created/expiry, unique scope/operation/key and expiry index. Require non-null document/result for committed upload rows. Add a forward rehearsal migration after the existing 19 with the migration coordinator; preserve old IDs/atomic data steps and refuse unsupported provider/ledger combinations. No raw key, filename, document content or cached response in this record. | In-memory keys fail after restart; using reservation ID alone cannot dedupe a browser retry. No new table beyond the existing dictionary. |
| UP-I02 | Separate domain-tagged HMAC-SHA256 digests using a dedicated 256-bit server secret for stable actor + target scope, opaque client operation key, and canonical fingerprint. Use unambiguous versioned JSON arrays: scope [v1,accountId,documentId-or-null]; key [v1,key]; fingerprint [v1,operation,documentId-or-null,expectedRevision-or-null,accepted original filename,actual byteLength,actual SHA256,allowDuplicate]. Distinct operation names for first/additional. Validate exact public fields before hashing; compare binary digests. No session ID or multipart boundaries in fingerprint. Keep key outside database, CI synthetic fixture only, no fallback. Rotation/restore retain compatible key until all live records expire or are reconciled; fail closed during incompatible key state. Exact configuration composition and rotation rehearsal before activation. | Plain content-derived digests enable guessing private metadata; rotating the secret without retaining compatibility could permit duplicate documents. No new dependency. |
| UP-I03 | Compute fingerprint after bounded byte ingress, before acceptance, not from client-supplied digest. Under existing account authority, check current authorized scope and operation key before optimistic revision/quota acceptance; same fingerprint with valid record returns current authorized file/document projection and committed result reference, different fingerprint 409 IDEMPOTENCY_CONFLICT. First upload scope has null document; committed row links resulting draft. Recheck live owner, lifecycle/purge fence and retained original file; deleted/inaccessible references conceal with existing RESOURCE_UNAVAILABLE, never recreate on replay. Insert result in same transaction as document/file/page/object promotion and reservation removal. Unique index plus account guard prevents two accepted writes; no retry of uncertain commit without readback. Rejects and rollback do not create success record. No object network call in transaction. | A separate post-commit dedupe transaction leaves a crash gap; storing whole response could leak revoked data. Concurrent staging may still consume resources; bounded admission/cleanup required. |
| UP-I04 | 24-hour replay window from committed acceptance, no extension on read; at or after deadline a key may be treated as new only after documented expiry and reference-safe cleanup. No stale-key reuse by FE within window or blind automatic mutation retry after expiry. Account/draft deletion/purge removes appropriate dedupe references before deleting parent; no replay permission from historical hash/email or revoked session. Exact expiry and restored-backup handling with DEL/REC owner; no new cleanup worker outside approved scope. | Infinite history adds privacy and retention burden; shorter window increases duplicate risk after disconnect. 24h follows CON-04 proposed ordinary-command minimum and requires explicit approval. |

Verification: actual disposable MySQL first/additional duplicate key same/different fingerprint, two simultaneous same-key commits, failure before result insert rolls back every row, lost response/uncertain commit readback, stale revision replay, current ownership and deletion fence, removed file/draft, expiry equality, key compatibility and restore, fresh/upgrade/repeat/legacy-provider refusal, bounded JSON/no secrets. HTTP tests must confirm no duplicate success and no raw parser/provider/DB details. Keep QPDF controlled synthetic-only gate, actual parser/content policy, resource/cleanup, F-03/CFG-T05/MICRO-07 and permanent migration registration unchanged. Coordinate schema/key allocation, recovery cleanup and actor authorization with #92/#147, do not independently allocate permanent keys or alter the 19-entry provider until exact approval.

### UP-IDEM v0.1 — exact owner approval

Owner explicitly approved UP-I01–04 at `c812f21e546eef8cd730455c460bccca1967e1f6` on 2026-12-17 IST in conversation. The proposal above is retained as exact historical text; its approval is now effective for coordinated implementation and verification. No permanent migration key registration, hosted DDL, public activation or waiver of PDF/provider gates. PR #148 merged into develop `200679c79433512d4d247c38141fb0a0455d79a9` after engineering 49890760509 (UPLOAD_ATOMIC_FIRST_ADDITIONAL_WRITE_PASS and other upload checks), staging 49890760476 and auth 49890760453. The write helper remains unmounted until durable result and real inspection are composed.

### THEME-DB approval and isolated persistence — 2026-12-17 IST

Owner approved THEME-DB v0.1 at exact `8baccc6e13e850b249323b5d9d1835a49a7b0e2f`, THEME-DB-01–04, 2026-12-17 IST ([approval](https://github.com/gouthammanigonda/mudra/pull/111#issuecomment-7784588610)). All four standard workflows passed on the approved revision. No permanent registration, shared replay provider or recovery release approval inferred.

Added unregistered two-table DDL, guarded account-scoped collection read, preference change and theme update services, and a disposable MySQL fixture for passive defaults, cross-account FK, exclusive mode, stale concurrent rename and fence denial. No route, create/delete command, permanent key or default CLI change. Shared UP-IDEM v0.1 approval is reconciled from develop `7369b63303bf390f06b86c353bd3b0ba2c1c013d`; coordinate the common provider and actor-scope cleanup, not a second ledger. Remaining fixtures include both fence commit orders, Unicode boundary/collation, cap race, rollback, cleanup/recovery and coordinated migration upgrade/repeat. Local pinned environment unavailable; draft-only pinned formatter/full preflight and ordinary CI required.

## WP-0404-DRAFT v0.2

WP-0404-DRAFT v0.2 — owner-approved business amendment, 2026-12-27 IST. Remove PDFs and their associated fields atomically without additional confirmation; remove recipients and their assigned fields automatically. Allow incomplete radio groups in drafts; enforce at least two options before sending. Preserve LAST-PDF-01 and canonical HTML designs. No entry, migration registration, resource-limit or release approval inferred.

### WP-0404-DRAFT v0.2 — isolated implementation approval

Owner explicitly approved WP-0404-DRAFT v0.2 against `ee5ae39165ddcdb2659953a3183f207413c33a65` on 2026-12-27 IST: isolated backend implementation; DRAFT-01–03 retrieval, persistence and revision handling; provisional limits of 1,048,576 UTF-8 bytes, 500 fields, 250 radio groups and 10 recipients subject to performance validation; automatic removal of assigned fields on signer-to-viewer conversion; disposable testing of 0024–0026 only. Preserve LAST-PDF-01, canonical HTML, WP-0403 acceptance and F-03, account fences and all release gates. Permanent allocation/registration, hosted migration and public activation remain unapproved.
