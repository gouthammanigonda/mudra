# API execution plan — v0.4

Owner direction: 2026-12-16 IST (08:39:58 UTC), "okay go a head", after the parallel-work and development-only mock foundation proposal. Authorizes the initial isolated tooling and work coordination; not public deployment, new public contracts, new production dependencies, changed scope or waived gates. PHASE-004 / conditional G3 / WP-0403. Base develop 8c95b93f1241148cbb5b104143dd3c6926810d4a; main 5526fe0429cf6bda7dd21c65b2c14819b99d2297. Check latest heads before each batch.

Owner-approved v0.2 simplification: 2026-12-16 IST (09:23:29 UTC, conversation), following the explicit contract-only proposal against stacked PR #106 at `495eeda05a966e44ae0c36ae7612cbb0205fed5e`. Mock the API contract, not backend functionality. Fixed success/error examples only; no state, simulated business rules, fake persistence, idempotency implementation, revision calculation or query filtering. Track A/B implement real business logic exactly once. No new public API, schema, scope, deployment or release approval.

Owner-approved v0.3 real-first workflow: 2026-12-16 IST (09:37:52 UTC, conversation), against develop `e85ac7438df2dae3136d2ce86569ec5203d8c4c7` after PR #106. Supersedes the mandatory mock-first workflow and future mock backlog. Stop expanding mock APIs. The then-approved optional retention of the already-merged loopback-only utility and fixtures is superseded by v0.4; no new mock work, mandatory FE mock integration, hosted mock, hybrid routing or duplicate business logic. OpenAPI, Scalar, screen mapping, A/B ownership, existing security checks and release gates remain in force. No change to public API, database schema, product scope or release authorization.

Owner-directed v0.4 cleanup: 2026-12-16 IST (09:41:41 UTC, conversation), after real-first PR #108 at `08db171c2e8f93ee2353d6b2f0e553e08d9b970d`. Supersedes the v0.3 optional-retention decision: remove the unused standalone mock server, fixtures, mock PDF generator and dedicated mock CI checks through a coordinated cleanup PR. No additional mock functionality. Preserve existing OpenAPI contracts and validation, Scalar documentation, real API tests, all FE product code and component/preview/test fixtures outside the retired utility, and A/B ownership and gates. No application, database, deployment or scope changes.

## Ownership and sequencing

- PAR-01–07: Track A owns document mutations, storage, upload, draft, editor, activation, recipient access/signing, finalization and domain event writes. Track B owns identity/deletion, dashboard/document read projections, activity read and themes. Existing runtime-configuration maintainer owns policy changes. One owner per operation; shared schema/route/contract changes require coordinated review. The existing deployment-only track remains separate.
- Track A continues eligible WP-0403 work on backend/wp0403-* branches. Track B continues feature/account-deletion under approved DEL v0.2 and fence-first amendment. Later work-package implementation remains gated; planning and fixtures do not grant implementation permission.
- Both must read current develop, reserve migration identifiers centrally, reconcile DEL-P03/UP-S05/RET-02 before conflicting writes, use shared account authority guard and consistent lock order, and verify both commit orderings with real MySQL. Preserve independent recovery ledger and reference-safe cleanup. Never treat a mock as a security or durability test.
- PAR-08–15, as amended by v0.3–0.4: existing OpenAPI is the wire-contract source; review material contract changes before implementation. A/B implement and test actual operations in their respective branches; FE develops screens and types concurrently, then integrates the available real operations against the isolated real development backend. Coordinate dependent operations as a coherent workflow. No mock prerequisite, mock expansion, hybrid routing or automatic fallback. Keep develop integration and release promotion rules.

## Screen-to-API map

Paths below relative to /api/v1 except auth, which uses the existing separately documented /api/auth paths. A/B are execution owners, not new service boundaries. See [domain contracts](../03-architecture/API_CONTRACTS.md), [OpenAPI](../03-architecture/openapi.json), [identity](../03-architecture/security/IDENTITY_AND_SESSIONS.md), [runtime configuration](../03-architecture/RUNTIME_CONFIGURATION.md), [screen flows](../02-design/USER_FLOWS_AND_SITEMAP.md). The canonical HTML is unchanged. Status must distinguish contract reviewed, real implemented, real tested, FE integrated, end-to-end verified and released. No mock readiness measure or backlog.

| Screen | Existing or approved operation family | Owner |
|---|---|---|
| UI-001 Sign in | Auth sign-in/session | B |
| UI-002 Register | Auth sign-up | B |
| UI-003 Verify email | Auth verify/resend | B |
| UI-004 Forgot password | Auth recovery | B |
| UI-005 Reset password | Auth reset | B |
| UI-006 Dashboard | GET /dashboard | B |
| UI-007 Documents | GET /documents; lifecycle actions | B reads / A writes |
| UI-008 Document details | GET /documents/:id, activity, content/final, permitted actions | B detail/activity / A content and writes |
| UI-009 Profile | GET/PATCH /me, deletion confirmation and DELETE /me | B |
| UI-010 Upload | GET /config/limits; POST /documents/uploads, POST /documents/:id/uploads, remove/order/content | A; shared config |
| UI-011 Recipients | GET/PUT /documents/:id/draft | A |
| UI-012 Editor | Draft read/write, content, AI runs | A |
| UI-013 Review | Draft read/validation | A |
| UI-014 Send | POST /documents/:id/activate | A |
| UI-015 Sent | GET /documents/:id | B |
| UI-016 Recipient access | Exchange/context | A |
| UI-017 Signing | Context/start/pages/signing/values | A |
| UI-018 Mark creation | Marks/create/content | A |
| UI-019 Signing review | Signing/submit | A |
| UI-020 Completion | Context/final | A |
| UI-021 Viewer | Pages/final/viewed | A |
| UI-022 Appearance | Themes/preference | B |
| UI-023 Theme Studio | Themes CRUD/preference | B |
| UI-024 Showcase | No dedicated API | FE |
| UI-025 Access unavailable | Authorization errors | Shared |
| UI-026 Global states | Existing envelopes | Shared |

## Retired mock tooling — historical evidence only

PR [#105](https://github.com/gouthammanigonda/mudra/pull/105) and [#106](https://github.com/gouthammanigonda/mudra/pull/106) introduced 14 static operation examples, then v0.3 ended mock development. Their recorded CI passes ([49758022820](https://github.com/gouthammanigonda/mudra/actions/runs/49758022820), [49763775754](https://github.com/gouthammanigonda/mudra/actions/runs/49763775754)) are historical tooling evidence, not real API acceptance. v0.4 removes that utility and its dedicated checks rather than maintaining it. Do not use its commands or IDs, introduce replacement mock servers or gate FE work on mock integration. Existing OpenAPI examples and ordinary unit/component fixtures remain legitimate tests and documentation. Real HTTP operations are verified against isolated real development data.

## Shared handoff

For each operation, record path/method/operationId, screen IDs, owning workstream, exact spec ref, request/response/error schemas, scope/permission/state rules, transaction/idempotency, migration owner, real BE implementation and test evidence, FE acceptance, release status. Use the canonical specs for shape, not duplicated definitions in this register. Update on each material batch; no unverified completion label. This coordination register does not change the approved roadmap, graph topology, business rules or production contract.

## Current real API handoff (v0.4)

1. API coordinator confirms the existing contract, operation ownership, dependencies and applicable work-package eligibility. No new contract or schema is approved implicitly.
2. BE A/B implement and test real HTTP operations against disposable migrated MySQL, synthetic identities and private test storage. Check actual response schema/status/errors, authorization, side effects, readback, and applicable limits, concurrency, idempotency, recovery and cleanup. Reuse existing tests and evidence; do not repeat unrelated successful acceptance.
3. FE develops canonical screens and typed client integration in parallel; integrate real operations when a coherent dependency set is available. Use existing real-only development proxy and real synthetic test sessions; no production account data, mock IDs or fallback. Verify loading/error/success, accessibility and actual end-to-end workflows using existing tooling.
4. Record operation-level readiness with exact spec revision, implementation commit, test/CI evidence and FE integration evidence. Merge eligible tested feature branches to develop; public release remains independently gated. Keep DEL-P03/UP-S05/RET-02 reconciliation, shared migration registration and existing mandatory checks.

No work-package completion, real API test pass or hosted activation follows merely from this workflow amendment. See [real API handoff evidence](https://github.com/gouthammanigonda/mudra/pull/106#issuecomment-7765861353).


## P0 shared backend foundation — 2026-12-16 IST

Owner approved ENG-01–10 and the P0-first correction at 10:40:19 UTC. See [engineering rules](../../AGENTS.md#engineering-execution-discipline--eng-0110-owner-approved-2026-12-16-ist). Review baseline develop `48cf91bb9b67984df4f26493b0b1a9f530fbf974` (cleanup PR #109 merged); DEL PR #92 exact head `7b24baaf2bf1334b60fc77b05599be91baf0381d`. Current phase/package remains conditional G3 / WP-0403.

**Migration coordination (not a new migration framework):** verified existing provider source and approved DOC-017/018. Keep applied names immutable. Distinguish registered providers, disposable keys and candidate DDL; none of these observations establishes the live Oracle ledger.

| Slice | Evidence / current registration | Owner / next action |
|---|---|---|
| Identity 0001–0006 | Existing reviewedMigrations provider; default migration CLI | B; preserve exact names and auth schema |
| Runtime config 0007–0009 | Explicit runtimeConfigMigrations provider; controlled CLI selection | Existing config owner; preserve existing history and seed |
| Deletion challenge 0010 | Disposable combined rehearsal key; DDL not permanently registered | B; reconcile actual target ledger and fence |
| Document tables 0011–0015 | Disposable document, storage_object, upload_reservation, document_file, document_page order; no permanent provider | A; preserve dependency order, coordinate with B |
| Deletion fence | Separate DDL candidate, directly applied in isolated fence rehearsal; no permanent key | B; include before enabling guarded service composition; exact key subject to combined review |
| Retention v2 | Isolated DDL/upgrade candidate after existing prerequisites; final registration pending | Config owner + A/B; reconcile ordering and verify pin/audit integrity |
| Theme tables | Not started; no keys reserved | Deferred; no upfront future migrations |

Track B owns the existing `withAccountAuthority` / `withAccountTransaction` contract and DEL-P03. Do not introduce another lock or guard. Fix exact-head foundation CI: run 49774207110 failed at pinned Prettier on `apps/server/src/domains/identity/deletion-admission.test.ts`; two other workflows passed. Standard full checks still required, and isolated fence/restore evidence does not establish external ledger durability, permanent cleanup or all identity entrypoint fencing. Track A continues eligible isolated PDF ingress/parser work (#110/#113); no conflicting document writes before UP-S05/RET-02 reconciliation. Theme #111 stays planning-only.

**Combined handoff:** B supplies reviewed guard/admission/recovery and cleanup ordering; A supplies document service lock/persistence requirements; config owner supplies compatible retention upgrade and provider requirements. Compare exact current provider keys with actual disposable and target ledger evidence, allocate one noncolliding ordered candidate set, test a single coherent provider from fresh and existing nine-entry baseline, verify schema/FKs, zero-op repeat and old-provider rejection, then exercise both account-deletion vs upload/write commit orders, rollback and recovery. No network I/O under authority locks. No renumbering applied keys, auto-repair, startup DDL, production migration, new route or gate waiver. Review material schema/contract decisions before registration. Do not wait for unrelated future migrations. Use existing PRs and tests; no additional tracker, framework or mock tooling.

### Disposable P0 development handoff

[PR #136](https://github.com/gouthammanigonda/mudra/pull/136) provides the combined development rehearsal. Build with `pnpm --filter @mudra/server build`. On a disposable local MySQL 8.4 database, set `CI=true DB_HOST=127.0.0.1 DB_PORT=<local-port> DB_USER=mudra_test DB_PASSWORD=synthetic-test-only DB_NAME=mudra_combined_fresh_test` and run `pnpm --filter @mudra/server migrate --combined-rehearsal`. The six-entry and nine-entry rehearsal names are `mudra_combined_identity_test` and `mudra_combined_config_test`. Preserve their existing keys. Order is identity 0001–0006, runtime configuration DDL 0007–0008 and atomic v1 seed 0009, deletion challenge 0010, document/storage/reservation/file/page 0011–0015, deletion fence 0016, retention history/pin DDL 0017–0018 and atomic v2 transition 0019. Keys 0010–0019 remain rehearsal allocations.

BE-A should call `withAccountAuthority(pool, { userId: session.userId, session }, work)` for account-bound document mutations. In `work`, use the supplied pinned `scope.db` and `scope.connection`. Read live configuration with `readActiveV2(scope.db, 'admission')`, then lock document, reservation and object as applicable. Recheck session and authority-sensitive state after lock waits, use the pinned upload snapshot for quota and live policy for new retention pins. Staging, PDF inspection and external I/O take place outside this transaction. BE-B should use `withAccountTransaction` only for ordered internal work that intentionally handles fenced accounts, such as replay or cleanup. The transaction helper alone does not authorize normal account writes. Use the existing fence checks and recheck proof or recovery intent under the applicable locks.

| Operation | Shared dependency | Next endpoint work | Production gate |
|---|---|---|---|
| First-document upload | Guard, coherent schema and retention pins rehearsed. Fixture uses an existing draft. | BE-A implements owner-scoped reservation and atomic first-draft creation. | Real endpoint, private storage, PDF-VAL-01, F-03, CFG-T05 and release review. |
| Additional-file upload | Guard, pinned quota, retention, both commit orders and rollback rehearsed. | BE-A implements reserve/stage/accept, aggregate counts and idempotent recovery. | Same as first-document upload. |
| Remove and reorder files | Common account and document lock order available. | BE-A implements exact revision writes, file ownership and reference-safe removal. | Endpoint/concurrency acceptance and release review. |
| Document metadata/detail | Coherent schema available. | BE-B implements permission-scoped detail and lifecycle projections. | Recipient binding, authorization acceptance and release review. |
| Authorized PDF delivery | Schema available. Shared upload acceptance is independent of this read. | BE-A implements current authorization and private streaming. | Live provider, authorized delivery and applicable PDF security acceptance. |
| Account deletion | Fence ordering, stale writes and rollback rehearsed. | BE-B continues controlled proof, reconciliation and cleanup integration on #92. | REC-02 provider/restore review on #145, personal-data cleanup and release review. |
| Retention and cleanup | Configuration migration and pinning rehearsed. | BE-A implements document/reference work. BE-B coordinates deletion replay. | Independent ledger, backup replay, reference safety and release review. |

### Owner-approved early theme slice — 2026-12-17 IST

Owner explicitly approved THEME-PAR v0.1, THEME-PAR-01–04, on 2026-12-17 IST (conversation), at exact `b9a46a07b65c2d69224ef3e86f31b985e5ec8fe2`; [approval record](https://github.com/gouthammanigonda/mudra/pull/111#issuecomment-7783752295). This authorizes early isolated theme implementation only; exact wire/schema/security changes and guarded integration remain gated. See [THEME-PAR v0.1 and proposed THEME-HTTP v0.1](THEME_API_PARALLEL_SLICE.md). Supersedes only the planning-only hold for eligible isolated work in PR #111. Track B ownership unchanged; use current develop and existing account guard. Do not reserve permanent migration IDs or merge theme mutations until shared deletion, idempotency, recovery and concurrency safeguards reconcile. BE-A and final WP-0407 gates unchanged.

### THEME-HTTP approval — 2026-12-17 IST

Owner explicitly approved THEME-HTTP v0.1, THEME-HTTP-01–06, on 2026-12-17 IST at exact `3c8dab522ce05754ba9a66e4ecd5c173a80f2196` ([approval](https://github.com/gouthammanigonda/mudra/pull/111#issuecomment-7783848092)). The approved choices authorize eligible implementation; exact migration registration, shared idempotency provider/retention, deletion cleanup, integration and public release remain gated.

### THEME-DB approval and isolated persistence — 2026-12-17 IST

Owner approved THEME-DB v0.1 at exact `8baccc6e13e850b249323b5d9d1835a49a7b0e2f`, THEME-DB-01–04, 2026-12-17 IST ([approval](https://github.com/gouthammanigonda/mudra/pull/111#issuecomment-7784588610)). All four standard workflows passed on the approved revision. No permanent registration, shared replay provider or recovery release approval inferred.

Added unregistered two-table DDL, guarded account-scoped collection read, preference change and theme update services, and a disposable MySQL fixture for passive defaults, cross-account FK, exclusive mode, stale concurrent rename and fence denial. No route, create/delete command, permanent key or default CLI change. Shared UP-IDEM v0.1 approval is reconciled from develop `7369b63303bf390f06b86c353bd3b0ba2c1c013d`; coordinate the common provider and actor-scope cleanup, not a second ledger. Remaining fixtures include both fence commit orders, Unicode boundary/collation, cap race, rollback, cleanup/recovery and coordinated migration upgrade/repeat. Local pinned environment unavailable; draft-only pinned formatter/full preflight and ordinary CI required.
