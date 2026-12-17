# WP-0403 — PDF byte ingress candidate

2026-12-16 IST · BE-A · STOR-03, STOR-07, CON-07, MICRO-02/03/07 and F-03.

Owner authorized the independent PDF validation batch in conversation (09:57:47 UTC).
Base develop `3c6fdffdcceceed3712ae3b1caf8801fc9c92e99` includes API execution plan v0.3. The independent
mock cleanup PR #109 and account-deletion PR #92 remain separate.

## Scope of this first increment

- Stream bytes to a caller-supplied private staging sink through Node pipeline.
- Screen the leading PDF signature even across chunk boundaries, enforce the
  caller-provided byte ceiling, count actual bytes, and compute SHA-256.
- Preserve backpressure; reject text-decoded inputs, incomplete signature,
  excess bytes, transport failure, cancellation and expired stream deadline.
- Return metadata only after the pipeline finishes. This is not a parser,
  storage durability acknowledgement, reservation, document acceptance,
  sanitization, API operation or authorization decision.
- A future authorized caller must derive the cap from the live reservation
  and pinned snapshot, apply approved operational deadlines and concurrency,
  close admission on deletion, use immutable private attempt keys and clean
  up partial staging objects with the approved reference-safe protocol.
  Never treat a valid prefix or checksum as proof that the PDF is safe.

The synthetic tests deliberately use a PDF-like byte sequence, not a
structurally valid PDF. A pinned independent parser and isolated hostile-input
and geometry fixtures remain required before document acceptance. The
historical feasibility pins are not production dependencies. No new dependency,
product limit, migration, API route, Scalar contract, production deployment,
or gate change in this increment.

Verification: eight Vitest cases authored; exact pinned Node 24/pnpm 10.11.0
environment unavailable in this session (direct Git DNS failed, Node 22 only).
Draft candidate requires pinned formatter/full preflight and normal CI.
No new test results claimed. See DOC-023 STOR-03/07, DOC-028 F-03 and DOC-027
MICRO-02/03/07. Next: select/review parser compatibility and resource
isolation, validate representative and hostile synthetic PDFs, then connect
the private storage/staging adapter. DEL-P03/UP-S05/RET-02 remain binding
before conflicting writes.

## Pinned preflight — 2026-12-16 IST

[Run 49771793755](https://github.com/gouthammanigonda/mudra/actions/runs/49771793755) at `9d251ae23ca8dba7d6d6100c240dbd30f9d88bd7` passed locked install, Prettier, types, lint, boundaries, tests and build after runner-local formatting. All eight ingress cases passed, 238 total unit tests across workspaces (98 server). Exact formatted source blob 7c32a2dd125a345d41e9803b97832ff4202439ae unchanged; formatted test blob 3036274e0834e5f6f2b529b78d4aba8a4ea26231. Commit exact formatter output and remove temporary workflow; normal CI required on resulting head. No parser or HTTP acceptance inferred.

Owner reiterated actionable errors on 2026-12-16 IST (10:12:45 UTC); see [PR comment](https://github.com/gouthammanigonda/mudra/pull/110#issuecomment-7766982789). Existing DOC-019 error envelope and codes govern HTTP mapping; safe messages derived from verified causes and policy, never raw parser or provider exceptions. Negative HTTP tests and Scalar examples remain required.

## Verified combined candidate

Exact head `32b2731a50c2569a0d02c580299d057e892b1b3e` passed engineering [49777800067](https://github.com/gouthammanigonda/mudra/actions/runs/49777800067), private staging [49777800026](https://github.com/gouthammanigonda/mudra/actions/runs/49777800026) and auth rehearsal [49777800081](https://github.com/gouthammanigonda/mudra/actions/runs/49777800081). Synchronize owner-approved ENG-01–10 from PR #114 without altering tested source. Fresh normal CI required. P0 shared account guard and combined migration provider remain binding; no document writes.

## Next independent increment — validation composition

2026-12-16 IST, develop 4d385fdf5f3156525d6d307186d4de94bed7e03d. STOR-03/07, PDF-VAL-01, CON-06, F-03. Reuse inspectPdfStructure and verifyPageGeometry; do not introduce a parser, dependency, duplicate structural check or public API. After verified stored-byte input, run the existing structural check first, require a completed separate content-policy verdict, then require matching bounded native/rendered geometry observations. Short-circuit on rejection, cancellation or unavailable stages; treat ambiguous structure/process failure conservatively. A success identifies verified internal inspection only, not authorization, publication or upload acceptance. The caller must provide the same immutable isolated input to all stages and own shared admission, termination and resource controls. Typed internal ports represent actual future worker observations; synthetic unit fixtures verify orchestration only, not production parsing. No production QPDF 12.4.3, hostile input, new wire code, schema, provider or release waiver. Geometry PR #142 has separate actual synthetic evidence; final integration CI pending. P0 DEL-P03/UP-S05/RET-02 remains binding.

## Real upload reservation admission — WP-0403

2026-12-17 IST. Shared development baseline `fae6e04326b885aef4d0d754477163ae09807ad1` (PR #146); actual MySQL 49875016706 passed DEL_UP_RET_SHARED_AUTHORITY_PASS and combined fresh/six/nine migration and parity checks. Follow DOC-017 UP-S01–05, DOC-018 CON-01/02/07, DOC-029 CFG-T05 and RET-02, and API execution plan v0.4. Owner authorized continuing controlled implementation despite the repository-wide Vite audit block. First upload reserves one independent future draft, owner-bound with null document_id; no visible document. Existing draft reservation checks exact owner, revision, status, purge fence and deadline. Use the existing account authority, live v2 configuration shared lock, existing v1 quota projection and quota arithmetic. Sample database time after locks; count actual accepted and unexpired reserved capacity under the parent lock. Store a unique STAGED object and RESERVED attempt atomically, including immutable v1 quota snapshot. Recheck locked session before writes. No retention extension on reservation. Lease duration is a trusted caller-supplied development bound, not a new default or public input; production budgets remain unapproved. No storage or parser I/O under locks, no blind retry, no new schema, public route, idempotency behavior or error codes. Durable idempotency persistence, receipt/staging/acceptance transaction, reconciliation and cleanup remain subsequent work before real HTTP activation. Add actual synthetic MySQL service acceptance to the existing combined rehearsal; preserve the mandatory dependency audit. No QPDF execution or real user document inputs.

### Durable receipt before private PUT

The existing stageAndInspectUpload callback must persist the exact length and SHA-256 before any provider PUT. Use the same guarded account/session and document/reservation/object lock order; match the trusted admission identity, original expected revision and live unexpired reservation. Confirm STAGED/ORIGINAL and empty receipt fields; validate length against reserved bytes, immutable digest and current session/deletion/purge state. Write the receipt once, not VERIFIED; repeated or conflicting receipt requires reconciliation, not a second PUT. No retention extension, visible document creation, network I/O under lock, or production activation. This is a narrow internal implementation of existing STOR-SDK-01 and UP-S02/05, not new API/idempotency semantics. Actual storage readback and acceptance follow separately.

### Verified reservation and receipt — 2026-12-17 IST

Exact head 2fc441fd0758f1e09e68944bdc4b2a9bfcef352e passed engineering 49887029176, staging 49887029155 and auth 49887029195. Actual MySQL markers UPLOAD_FIRST_RESERVATION_PASS, UPLOAD_DURABLE_RECEIPT_PASS, UPLOAD_RESERVATION_QUOTA_RACE_EXPIRY_PASS and UPLOAD_RESERVATION_DELETION_FENCE_PASS. Dependency audit zero known vulnerabilities. Geometry PR #142 merged f546a67857ca50c7a820eadaab221f7a683808b8; synchronized reservation branch 8c67de357efa992cc768efced2f5c99774c58bf1. This evidence precedes the following new increment.

### Atomic accepted upload write (internal, not mounted)

CON-01/02/04/06/07, UP-S02/05, RET-02, BR document initiation and approved owner-scoped first upload. The caller must already hold the existing authenticated account-authority transaction and must commit a durable dedupe result with the mutation before any HTTP response. Keep no independent transaction/commit in the write helper; do not add a no-op dedupe fallback. Acquire live config before document/reservation/object; recheck session, exact ownership, draft revision, retention deadline, reservation expiry, immutable recorded size/hash, pinned aggregate quota and explicit duplicate permission under locks. First acceptance creates a DRAFT at revision 1 with a new retention pin; subsequent acceptance keeps the original retention pin and increments revision once. Persist zero-based file positions and source page indices, immutable original object VERIFIED only after successful independent inspection/readback, document/file/pages and reservation removal in one transaction. Persist native geometry at DECIMAL(18,6) with deterministic decimal half-away-from-zero candidate quantization, reject out-of-range or collapsed geometry rather than clamp. No new dependency, schema or HTTP contract. Disposable MySQL tests exercise the write helper under the real guard; this is not full idempotency or parser acceptance. The existing five-table provider does not yet include idempotency_record; exact migration/operation-key scope and replay/fingerprint review are still required before mounting either upload route. No public QPDF activation.

### Upload HTTP boundary and multipart dependency — 2026-12-17 IST

BE-A PR #152 connects reserve/receipt/private staging/verified readback/inspection/atomic idempotent result. Existing-operation replay hashes incoming bytes without creating another reservation, rechecks account/current file authorization and projects current file/page metadata. Unmounted Express router handles both canonical POST paths using existing createAccountCsrf and resolveIdentityPeer, singleton/raw path checks, bounded parser/admission ports, cancellation, safe existing error mapping and private no-store. No production startup mount or mock backend. Current exact head prior to HTTP work 8fc47061ad2b8a630979ca54eedfb18d798b309e failed engineering 49897799255, staging 49897799211, auth 49897799145 before applicable checks because Docker Hub image pulls for MySQL/Node/Nginx were rejected (unauthorized / failed-login rate limit). This does not establish either code correctness or code failure. Shared UP-I01 migration not yet integrated; actual full parser/cleanup/admission and HTTP acceptance pending.

**MULTIPART-01 v0.1 — PROPOSED, exact dependency only.** The current server package and lockfile have no streaming multipart decoder. Recommend pinning `@fastify/busboy@3.2.7` in the server workspace, subject to exact provenance, license, lockfile, audit, Node 24 and bounded fixture verification. Registry lists 3.2.7 latest (https://www.npmjs.com/package/@fastify/busboy?activeTab=versions, checked 2026-12-17 IST); upstream prior releases address oversized boundary/prototype header denial and CRLF injection (https://github.com/fastify/busboy/security/advisories/GHSA-xjh9-v7x6-24jw, https://github.com/fastify/busboy/security/advisories/GHSA-x8mw-p69m-v3mx, https://github.com/fastify/busboy/security/advisories/GHSA-gxm5-99cw-xjw9). This is a framework-independent parser, not a migration to Fastify. Alternative Multer 2.5.0 adds Express middleware/storage layer on top of Busboy (https://expressjs.com/en/blog/2026-10-31-security-releases/); not preferred for explicit scratch lifecycle. Do not hand-roll multipart or buffer complete bodies with Request.formData. No new paid service. Permit only exact OpenAPI file/allowDuplicate/expectedRevision, one PDF, reject duplicate/unknown/truncated parts and invalid headers/boundary (1–70 chars), all field orders, bounded total request/field/part/header/disk/concurrency/deadline, private opaque scratch, close/dispose on abort/error; complete parse before any durable acceptance. Actual operational budgets remain separate existing approval scope, no new production defaults. Test exact size boundaries, file first/last, malformed and aborted requests, hostile parser cases only as permitted by separate synthetic multipart fixture scope; no hostile QPDF inputs. Approval of parser pin is requested before installing it. No dependency or wire schema change yet. Preserve UP-IDEM, F-03, CFG-T05, MICRO-07 and public-upload gate.

### MULTIPART-01 v0.1 — exact owner approval

Owner explicitly approved MULTIPART-01 v0.1 at `621c7011c23ee987fc40f3ab90845d00428e6185` on 2026-12-17 IST. Authorizes the exact pinned @fastify/busboy 3.2.7 development dependency and bounded decoder, conditional on provenance, license, locked installation, audit and actual acceptance. No production budget, public activation or waiver. Prior proposal retained as history. Registry currently lists 3.2.7; newly identified security advisory GHSA-5mv5-vr5f-hmvr reports fix in 3.2.7; exact registry audit remains mandatory.

### Multipart verified preflight — 2026-12-17 IST

Exact PR #152 head 2a8b5114b9a6efdda4dd07b5384aa80860d3ea97 passed temporary non-Docker preflight 49901298863, job 153788753129, using Node 24 / pnpm 10.11.0, real pinned Busboy 3.2.7, frozen install, exact formatter output, typecheck/lint/build, 12/12 actual multipart transport fixtures, 170/170 server unit tests, 128/128 web tests and registry audit no known vulnerabilities. Apply the emitted integration fixture formatting before removing the temporary runner. No real MySQL idempotency execution yet; shared UP-I01 migration is missing. Normal CI 49901298775, staging 49901298850 and auth 49901298964 failed; no required gate waiver. The real upload-idempotency.smoke.ts fixture is ready for the coordinated provider (no ad-hoc schema). Both real handlers remain unmounted, full parser binding/admission, cleanup and HTTP acceptance pending. Public QPDF gate unchanged.

### Known rejected upload quota release — 2026-12-17 IST

CON-07 release after a definite rejection or replay/non-written command result and settled I/O: expire the exact reservation under shared account authority, document/reservation/object locks, current session and STAGED/no-file-reference recheck. Preserve the durable reservation/object receipt for the existing planned reference-safe sweeper. Do not delete the provider object, create new cleanup schema/state, modify draft revision/retention or expire a reservation on an uncertain PUT/commit. Fenced/stale sessions leave normal expiry/recovery intact. Integration fixture checks owner mismatch, repeated release, retained object, quota re-admission and no release of accepted attempt. This is not a full sweeper implementation or verified MySQL evidence. No new approval scope.

### Shared idempotency storage extraction — 2026-12-17 IST

Theme #111 owner directed dependency-first execution. Refactor the existing upload command on its owning branch, extracting only bounded record lookup and insert into `idempotency-record.ts`. Preserve exact upload HMAC domains/fingerprint bytes, domain-specific validated reference, document-before-result lock order, expiration, unique constraint, same-transaction atomicity and current authorization. Generic storage is an internal transaction participant, not a generic permission or replay service. Theme can later use the same functions with its own approved domain validation and null document ID after #154 integration; no theme operation activated, cleanup/key-lifecycle approval or new migration allocated. #154 reports local 19-to-20 migration and pre-extraction #152 smoke pass; those are not evidence for the extracted revision. Standard CI remains blocked by #153; local pinned toolchain unavailable in this editing environment. Draft read-only pinned preflight required; no weakening of CI, no public route or production changes.

### Registry recovery and formatting correction — 2026-12-17 IST

Owner reported Docker issue resolved. Exact #152 candidate `12a5822ced992d7bd800b3bec7ae0e962bdd0a28` staging 49907702302 and authentication 49907702091 passed; foundation 49907702093 initialized MySQL successfully, then failed preflight formatting of existing `submit-upload.ts`. Draft preflight 49907702358 job 153811980606 emitted pinned formatted shared storage bytes but failed on the same pre-existing formatting warning before typecheck/tests. Apply formatter output and correct submit-upload formatting only; rerun pinned preflight and normal checks. Retain temporary formatter only until exact output verification. Triggered failed-job reruns for #154 migration and #111 theme; no success inferred. No runtime or production configuration change; shared integration and actual MySQL verification remain required.

### Controlled positive HTTP worker integration — 2026-12-17 IST

Move the existing validation composition to the isolated-worker boundary, not the HTTP event loop. The upload service receives a trusted inspection adapter (no request-provided verdict). Controlled synthetic worker reuses exact compiled QPDF/geometry/policy, historic feasibility pdf-lib/PDF.js and object-signal traversal. Only independently generated known fixture hashes may enter QPDF 12.4.3; no general clear verdict, real input, or production dependency claim. Positive HTTP rehearsal must exercise actual Better Auth, combined MySQL, S3 adapter TLS transport peer and both HTTP handlers; no mock Mudra API. Production content-policy completeness, patched QPDF, shared admission and operational gates remain mandatory.

### HTTP acceptance preflight correction — 2026-12-17 IST

PR #156 exact candidate `4c1b6edb01742b543b7e8b07c4da5397750ead3f` passed private staging and authentication rehearsal; foundation 49917895018 stopped before tests on two formatting warnings. Diagnostic run [49980914386](https://github.com/gouthammanigonda/mudra/actions/runs/49980914386), job 154061505100, emitted exact pinned Prettier blobs `1a1ae5f4a588ee4701721ee53771e1e37f9a2fe4` and `a9d9250bd7eca1c899c04b735625f2df1ab807c4`; both were committed with matching blob readback. Removed diagnostic. The standalone synthetic workflow had no returned run on either previous candidate, so the same controlled ARM job is temporarily scheduled in the registered foundation workflow, restricted to this same-repository draft PR against develop. Standard foundation checks remain unchanged. Remove temporary job after actual synthetic acceptance evidence and reverify normal CI before integration. No public route, production parser approval, live provider evidence or F-03 acceptance inferred.

### Controlled first/additional upload and replay — verified 2026-12-18 IST

Exact PR #156 candidate `d54525c0ac242003ef7df38802d358f37a23d8c5` passed [engineering CI and isolated ARM rehearsal](https://github.com/gouthammanigonda/mudra/actions/runs/50128776771) (foundation job 154570130295; synthetic-http job 154570131052), private staging 50128776765 and authentication 50128776710. Actual logs emitted `UPLOAD_HTTP_NEGATIVE_ACCEPTANCE_PASS` and `UPLOAD_HTTP_SYNTHETIC_FIRST_ADDITIONAL_REPLAY_PASS`. The latter exercised two independently generated synthetic PDFs through actual HTTP/Better Auth/CSRF/multipart, combined disposable MySQL, signed AWS SDK requests to a synthetic TLS peer, verified private-object readback, isolated non-root/no-network QPDF 12.4.3 (archive checksum verified), pdf-lib/PDF.js and compiled geometry/policy. First and additional writes returned revisions 1 and 2; same-key replay returned the expected projection without repeated parser or PUT/GET, and scratch cleanup and lease release were asserted. The fixture's in-memory admission and TLS peer are not production shared admission or live cloud storage. No general content-safety verdict or F-03 acceptance. Removed the temporary CI job; preserved the tested probe scripts and unchanged normal CI with the permanent negative HTTP smoke. Final normal CI on the cleaned candidate remains required before develop integration. No production route, migration, dependency, provider provisioning or release authorization.

### BFR-02 upload replay cleanup transaction candidate — 2026-12-18 IST

After controlled upload HTTP #156 merged at 2da12ce0, the next distinct BE-A slice reuses the shared upload fingerprinter and account deletion fence for scoped retry-record cleanup before removing or detaching owned document IDs. Only first-upload actor scope and additional-upload actor/document scopes for currently attached documents are removed; operation tags and exact retained key derivations are preserved. Requires confirmed independent deletion intent and existing account transaction, complete compatible key inventory and no prior owner detachment. No inference of overall deletion readiness or historical orphan scope completeness. Disposable fixture tests real existing first/additional rows, prior-key rows, a synthetic unrelated actor sharing the document FK, wrong/unfenced denial, rollback, retry and preservation of document/files. No storage deletion, owner detachment, recipient schema, migration allocation or public activation. Next reference-safe document cleanup requires a durable association for provider-pending objects and safe in-flight upload quiescence; do not remove the last reference to an object before cleanup is safely recoverable. Full CI pending.
