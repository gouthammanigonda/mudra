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

#### Verified integration and return to owning teams

PR #146 merged into develop `fae6e04326b885aef4d0d754477163ae09807ad1`; [exact-head engineering CI](https://github.com/gouthammanigonda/mudra/actions/runs/49875016706) passed, including DEL_UP_RET_SHARED_AUTHORITY_PASS. The merge tree equals the tested head tree. This closes the shared disposable development handoff, not MIG-SAFE-04 permanent registration or complete DEL-P03/UP-S05/RET-02 endpoint acceptance. BE-A and BE-B should synchronize with this develop baseline, reuse the existing interfaces above and implement the next eligible operations in the table. Do not duplicate the guard, migration provider, PDF or recovery work. PR #92 remains draft; REC-02 is owned in PR #145 and PDF validation in #142/#144. Operation-specific tests and all existing release gates remain with their owners. Theme PR #111 remains planning-only until separately authorized. Coordinator returns to operation-level API readiness; no further shared migration expansion unless an actual blocker is demonstrated. [Verified status](PROJECT_STATUS.md#wp-0403-p0-shared-development-handoff--verified-2026-12-17-ist).


## BE-FOUNDATION v0.1 — owner-approved review scope, findings and proposed execution order (2026-12-18 IST)

Owner approved the consolidated review scope in conversation: inventory, dependency map, duplication/gaps, migration/account authority, cross-domain cleanup/recovery, reference implementation pattern and dependency-first feature continuation. This is a review and coordination record under existing ENG-01–10, DOC-015/017/018/019/029 and conditional G3; **not approval of new public contracts, schema/security policies, permanent migration registration, new work-package gates or deployment**. Findings below are a targeted connector source/PR audit at main 5526fe0429cf6bda7dd21c65b2c14819b99d2297 and develop 40f18d02b4b9179cb658fe4d219ac025158aecaa. No local checkout or execution. BF labels in owner-facing explanations are descriptive only. No separate tracker/framework.

### Reconciled evidence

- Shared guard and migration development handoff already merged (#146); `withAccountAuthority` and `withAccountTransaction` in domains/identity/account-authority.ts use a pinned connection and common per-account recovery lock. #136/#146 actual disposable both commit orders and rollback, fresh/six/nine/repeat histories. Do not rebuild.
- #152 merged 40f18d0, shared `idempotency-record.ts` and 0020 migration in `combined-migration-candidate.ts`. Provider explicitly restricted to CI and 20 keys; 0001–0006 identity, 0007–0009 config, 0010 challenge, 0011–0015 document/storage/reservation/file/page, 0016 fence, 0017–0018 retention DDL, 0019 atomic retention data, 0020 shared replay. 0010–0020 not permanent allocations; live ledger not inspected. Preserve old provider history. Candidate theme 0021/0022 requested in #147 comment 7795598115, not allocated.
- #156 exact d54525c0ac242003ef7df38802d358f37a23d8c5 controlled positive fixture [50128776771](https://github.com/gouthammanigonda/mudra/actions/runs/50128776771) emitted UPLOAD_HTTP_SYNTHETIC_FIRST_ADDITIONAL_REPLAY_PASS per PR evidence; cleaned draft 4f3071145e383eeaaa27f7cb6be831218aa219d0 all three standard workflows passed. Known synthetic parser/storage peer, not live provider/production, no public mount. BE-A continues under this PR; QPDF security, shared admission, F-03 and CFG-T05 remain.
- #92 exact 9692eee7219201f8021bd7b81550b6671789085b all three workflows passed. Identity cleanup requires an injected same-transaction read-only cross-domain readiness callback, independently confirmed intent, and matching fence; no overall 204 inference. #145 d08743fa74875bb3d5a4bac66a77bb1e2231833b all three workflows passed; exact code d50b7e91 actual disposable dump/import identity replay and synthetic provider proof. Real document/theme cleanup and operational REC-C01/02 completeness remain open. Do not repeat identity-only tests without regression.
- #111 theme sequencing, HTTP and DB approved separately (THEME-PAR/HTTP/DB exact approval comments 7783752295/7783848092/7784588610). Five unmounted handlers share guard, token validation and replay. 62657e5701f8fb53303b99b9d9f7d955d0e53787 all four standard workflows passed; [49983491696](https://github.com/gouthammanigonda/mudra/actions/runs/49983491696) emitted THEME_DB_UNICODE_EXPIRY_CURRENT_REPLAY_PASS and THEME_HTTP_REAL_SESSION_REPLAY_RATE_PASS. Latest 0b87dadf74daecc408f613182d9616c99e122fbd pinned preflight, staging, auth and FE passed; standard foundation failed only formatter before new race tests. Fix with exact pinned output, remove draft workflow, verify actual both fence orders/rollback, registration and cleanup before eligible mount. Supersedes prior planning-only status, not WP-0407 gates.
- Established: Express createApp (identity/config optional composition; do not infer live mount from source), Zod, MySQL/Kysely/TLS, Better Auth/session/CSRF, durable rate limiter, Pino/request IDs, OpenAPI/Scalar, tests/CI, identity email. Config V1/V2 service, private S3 SDK/ingress and cleanup in controlled development. Worker entrypoint explicitly DB connectivity only, no job claiming. Document/guest action policies, durable worker/outbox, finalization and operational cleanup not shown integrated. Targeted inspection not exhaustive repository-wide duplication audit.
- Duplication candidates: `domains/runtime-config/http-boundary.ts` and theme candidate `theme-http-boundary.ts` both define ambiguousTransport, bounded JSON reading, request IDs and envelopes; identity and upload have separate transport adapters. Compare exact semantics before extracting only truly common helpers; keep multipart and webhook raw bytes separate. Upload/theme fingerprinters both implement HMAC and timing-safe comparison; preserve distinct domain tags/canonical fields, shared ledger; reconcile shared key lifecycle before considering narrow crypto utility. No generalized base repository or new middleware framework. Do not change error/CSRF/rate rules via refactor.

### API family dependency map

All 46 domain OpenAPI operations accounted for by family (counts refer to develop openapi.json; separate auth/config/deletion supplements follow). A/B are owners, not microservices.

| Family / count | Owner | Required shared capabilities | Verified implementation readiness |
|---|---|---|---|
| Profile GET/PATCH me (2) | B | Session, CSRF on writes, validation, authority, audit | Existing identity; deletion-compatible path #92 candidate |
| Dashboard, document list/detail, activity (4) | B | Owner/recipient read policy, document data and lifecycle projections | Later read work; no real endpoint acceptance verified |
| First/additional upload, file remove/order/content (5) | A | Authority, config, quota, replay, private storage, PDF parser, schema, revision | 2 uploads controlled #156; remove/order/content not verified |
| Draft GET/PUT (2) | A | Document schema, access, geometry/fields, revisions/transaction | Later WP-0404 |
| AI run create/read/cancel (3) | A | Draft, consent, provider feasibility, safe job/cancel | Conditional; no provider inferred |
| Activate, resend, final-access (3) | A | Draft/recipient policy, token delivery, jobs/outbox, revision | Later request workflow |
| Delete/duplicate/cancel/archive/restore document (5) | A | State, authority, references, retention, jobs as applicable | Later lifecycle; cleanup critical now |
| Owner final read/retry-finalization (2) | A | Verified immutable output, authorization, storage, worker/retry fence | Later |
| Recipient exchange/logout/context/pages/signing/viewed/start/values/marks/mark-content/submit/final (12) | A | Guest grants, recipient policy, immutable manifest, geometry, storage, revision/transactions, finalization as applicable | Later WP-0405/0406 |
| Themes GET/POST/PUT/DELETE/preference (5) | B | Identity, CSRF, account guard, shared tokens/replay, migration, cleanup | Isolated #111 |
| Email webhook (1) | A | Verified provider signature/raw body, dedupe, delivery state | Later notifications |
| Health live/ready (2) | shared | Process and DB readiness, private ingress | Existing, keep private |
| Core auth (5), recovery (4), Google (3) | B | Better Auth, session, CSRF, rate, mail, proof, OAuth | Existing controlled identity contracts; accepted release scope governs deployed status |
| Config GET limits, restricted PATCH limits, GET history (3) | config owner | Session/operator proof, durable admission, atomic config/version/audit | Controlled composition, no public activation inferred |
| Deletion confirmation + DELETE me (2) | B | Proof, account fence, independent recovery ledger, domain cleanup/readiness | #92/#145 identity slice verified; overall completion pending |

### Proposed execution batches (no change to governing contracts)

| ID / priority | Work owner and deliverable | Exit evidence |
|---|---|---|
| BFR-01 P0 | Coordinator: preserve shared migration provider, reconcile #147 with #92/#145/#156/#111; verify exact proposed theme keys with owners, target ledger and permanent allocation proposal separately | Noncolliding approved forward order; fresh/upgrade/repeat/old-provider denial/partial-DDL fail closed. No live DDL until approval |
| BFR-02 P0 | A: reference-safe draft/reservation/file/object and scoped upload replay cleanup; B: theme preference before themes and compatible retained-key replay scopes; B: same-transaction read-only readiness in existing cleanup, recovery replay | Synthetic account with themes/drafts/retained sent evidence/guest grants/shared objects, both commit orders, rollback, interrupted cleanup/retry, actual backup/import old-ID replay; no post-fence mutation, no premature identity delete/204, preserve unrelated account |
| BFR-03 P0 parallel | B: exact #111 formatter output, remove temporary workflow, new real MySQL concurrency/rollback and post-wait expiry; A: maintain #156 clean exact CI, resolve shared admission/QPDF/provider checks in existing approved scope | Standard CI, actual markers, no duplicated migration/provider or new production mount |
| BFR-04 P1 | Existing config/BE owners: compose coherent development server using approved options, route-specific policy and common safe envelope; controlled mount/readback after prerequisites | Real sessions, DB migration, rate/body budgets, negative/positive HTTP tests and FE handoff against one coherent revision |
| BFR-05 P1 | Continue WP-0403 file/content and read workflows only as eligible; later draft/editor, activation/guest, signing, finalization per approved roadmap; themes early slice retains separate WP-0407 gates | Operation-level contract, tested BE, FE integration, end-to-end and release evidence separately |

Reference API pattern (not a new framework): reviewed OpenAPI + Zod schema -> bounded HTTP adapter / existing session and CSRF/rate admission -> domain use case -> withAccountAuthority for account-bound mutation, pinned scope.db/connection -> domain locks, live policy and revision checks -> domain-specific repository + common idempotency ledger where required -> commit -> authorized response or safe typed error. External I/O outside locks; do not use withAccountTransaction as ordinary authorization. Use existing controlled upload #156 as multipart exemplar and theme #111 as JSON candidate after gates, not a generic CRUD generator. Keep guest/document action policy distinct. Use actual test matrix and no generic extraction until two equivalent consumers prove the need.

Review alternatives: API-first with incomplete shared boundaries risks repeated rework; build every possible shared abstraction upfront wastes portfolio effort and delays usable features. Recommended: existing shared foundation first on actual critical path, limited independently eligible feature work in parallel. No new framework, dependency, schema, production feature or provider choice in this review. Material decisions requiring exact owner approval: permanent migration/provider allocation and target operational path, any new public wire/schema/security/key-rotation policy, any release or gate change. Routine approved tests/coordination continue without repeat permission. No production work or tests performed by this review. Prior #147 foundation run 49877023526 failed high-severity audit on stale base; new synchronized CI must verify current lockfile, not assume old failure or pass. No separate post-merge workflow returned for develop 40f18d0; PR #152 exact head passed.

### Exact owner approval — BFR-01–05

Owner explicitly approved BE-FOUNDATION v0.1 BFR-01–05 on 2026-12-18 IST against exact review `e945d2a5c5a7180f72f85c72688b94157f0b163f` ([approval record](https://github.com/gouthammanigonda/mudra/pull/147#issuecomment-7817836401)); review CI 50133805876 passed. Prioritize BFR-01–03, then coherent development integration and eligible features. Existing owners and branches retained; no redundant approvals for routine work, no new public contracts, permanent migration/schema/security decisions, work-package closure or release approval. Shared disposable guard/provider already verified, no rebuild. BFR-01–04 remain open.


### BFR-04 controlled coherent upload composition — 2026-12-18 IST

Development candidate: extend the existing configured-server composition with an explicit opt-in upload binding. Require v2 configuration and read back the identity/configuration/upload database identity and installed tables before mounting; share the established account-CSRF authority, route-specific peer/origin policy, private scratch admission and bounded shutdown lifecycle. The caller retains pool and listener ownership. Existing entrypoints continue to omit upload binding; no permanent migration registration, production exposure, provider configuration or account-deletion implementation. The combined disposable smoke now exercises mounted sign-up/session, configuration advisory, readiness, upload denial, independent shared-slot contention and unfinished-body drain; positive mounted upload, actual worker/provider integration and resource/target evidence are still required. No new public contract or limits.

### Backend foundation catalog — BEF-01–11 (owner accepted, 2026-12-18 IST)

Owner accepted using BEF-01–11 as the descriptive catalog and existing approved BFR-01–05 as the execution plan. No second tracker, graph IDs, framework or new gate. Cross-cutting testing, security, logging and documentation start at foundation setup, not after features. Cleanup is P0 for Mudra; general job processing remains in the owning work package. Preserve DOC-015/017/018/019/029, ENG-01–10 and existing approvals.

| Catalog ID | Capability / priority | Existing reusable implementation or contract | Main consumers / status / active batch |
|---|---|---|---|
| BEF-01 | Module boundaries / P0 | DOC-015, createApp, domains, infrastructure, explicit composition | All APIs; established, no restructuring |
| BEF-02 | HTTP and response handling / P0 | Existing identity/config/upload/theme boundaries, safe envelopes and request IDs | All APIs; reuse narrow equivalent helpers only; BFR-04 |
| BEF-03 | Validation and authorization / P0 | Zod, Better Auth, createAccountCsrf, withAccountAuthority, document/guest policy contracts | All protected APIs; account foundation established, cross-domain integration BFR-02/04 |
| BEF-04 | Database/transaction/repository / P0 | Kysely, mysql2, pinned account transactions, existing migration providers | Account/documents/themes/config; 20-entry disposable rehearsal merged, permanent registration BFR-01 |
| BEF-05 | Configuration and runtime policy / P0 | loadConfig, createConfigurationService/V2, retention pins, strict schemas | Upload, quotas, retention, worker; controlled composition BFR-01/04 |
| BEF-06 | Retry/concurrency/resources / P0 | idempotency-record.ts, durable limiter, account fence, bounded upload staging | Upload/themes/deletion; #152 merged, #111 race pass, shared cleanup BFR-02/03 |
| BEF-07 | Files and storage / P0 | PrivateObjectStorage, S3 adapter, multipart, PDF ingress/QPDF | Upload/content/signing; controlled #156 evidence, production/provider gates BFR-02/03 |
| BEF-08 | Jobs/notifications/cleanup / P0 cleanup, P1 later jobs | Identity email transport, deletion cleanup/reconciler, independent recovery ledger; DOC-015 worker contract | Deletion, retention, signing; cross-domain cleanup BFR-02, worker entrypoint connectivity only |
| BEF-09 | Logs/audit/errors / P0 basic, P1 extensions | Pino, request IDs, redacted errors, versioned config audit | All APIs; baseline established, domain event extensions in owning packages |
| BEF-10 | Tests / P0 | Vitest, real disposable MySQL, CI, pinned full preflight | All APIs; established, operation evidence BFR-03 |
| BEF-11 | Developer tooling / P1 | pnpm, TypeScript, ESLint, Prettier, OpenAPI/Scalar | All work; existing tools sufficient, no generic scaffolding |

Sequence: setup (01/10/11) -> infrastructure (04/05/09) -> request boundary (02/03) -> consistency (06) -> domain infrastructure (07/08) -> eligible features. This is a dependency view, not a strict waterfall. Existing BFR-01–05 approval at e945d2a remains authoritative.

BFR-03 evidence update: exact theme #111 63c662d73aa3465ff1f111834491fd153b9a5fc9 all four standard workflows passed; engineering [50136814483](https://github.com/gouthammanigonda/mudra/actions/runs/50136814483) job 154598465869 emitted THEME_DB_BOTH_FENCE_COMMIT_ORDERS_PASS, THEME_DB_UNICODE_EXPIRY_CURRENT_REPLAY_PASS, THEME_DB_SHARED_REPLAY_CAP_FALLBACK_PASS and THEME_HTTP_REAL_SESSION_REPLAY_RATE_PASS. Formatter and both commit orders resolved; no public activation. BFR-02 theme cleanup, rollback/post-wait session expiry, coordinated migration and recovery remain open. #147 approval-only predecessor be399c2 engineering 50136906470 passed. No new local tests performed.

### BFR-01/BFR-02 current integration checkpoint — 2026-12-18 IST

BE-A controlled upload HTTP #156 merged into develop `2da12ce0b5838aaafd666c4020270c36969eedbc`; exact clean PR head 4f3071145e383eeaaa27f7cb6be831218aa219d0 passed all three standard workflows. This is controlled development integration only. Preserve the upload admission, parser, provider and public release gates. No competing new migration files in this merge; shared combined provider remains 20 entries. #111 cleanup candidate 05b44a82e3b320a96ce285c76ba3f71530ce6ced passed pinned full preflight 50138702446, all three emitted formatter blobs equal exact source bytes. Actual cleanup MySQL result pending at checkpoint. Continue existing cleanup and migration coordination; no permanent registration or release inferred.

### BFR-03 controlled shared resource admission candidate — 2026-12-18 IST

MICRO-03 single-host candidate: replace the upload negative HTTP fixture's process-local lease with a shared, private dedicated scratch-root admission primitive. Atomic directory creation admits one operation across independent processes, with no wait queue or new dependency/schema; release is explicit after all processing and scratch cleanup, never triggered by cancellation or elapsed time. A crashed process, unresolved scratch or filesystem failure denies new work. Do not remove the marker until all participating processes and isolated children are stopped and scratch has been safely reconciled. This is deliberately conservative (availability traded for safety); root must be the same trusted local filesystem/volume for all independent consumers, private and stable, not mounted inside the isolated parser. Not a distributed lock or provider settlement proof. No change to upload routes/limits, permanent migration registration or release. Four focused Node 24/pinned Vitest tests passed locally (including independent Node process contention and exit, cancellation, failed scratch cleanup and permissions). The adapted real-session negative HTTP smoke checks an independently held lease returns the existing 503 envelope, then resumes normal negative checks; its MySQL execution requires standard CI. BFR-04 still requires actual API/worker composition, shutdown/drain, trusted shared-volume readback and resource measurement. BFR-02 continues in existing #159, #111 and #145; no storage/object deletion or account service duplicated.

### BFR-03 admission integration readback — 2026-12-18 IST

#163 exact `d71eefe86fcaf5030cf0d4d7191c39a0d61ad7ef` passed engineering [50303584245](https://github.com/gouthammanigonda/mudra/actions/runs/50303584245), staging 50303583958 and authentication 50303583985. Actual job 155163505664 logs emitted UPLOAD_SHARED_RESOURCE_ADMISSION_PASS, UPLOAD_HTTP_NEGATIVE_ACCEPTANCE_PASS and UPLOAD_DURABLE_IDEMPOTENCY_PASS. Merged develop `f7c60e1cf74f91f360bbf68d6a45fb726135a260`; Git readback tree `b43a5e860edf4597d9f65168b63a15ce46d0bec3` equals local tested and PR tree exactly. Controlled admission primitive only; full API/worker composition and capacity/recovery gates remain. #111 exact 92ab438 engineering 50142292626 job 154617559528 verified disposable keys 0021_custom_theme then 0022_theme_preference, prior 20-entry prefix, interrupted DDL fail closed, fresh/identity/config/20-to-22 repeat and old-prefix rejection, fenced theme cleanup and both race orders. [Coordinator readback](https://github.com/gouthammanigonda/mudra/pull/111#issuecomment-7841600766) is not permanent allocation or target ledger approval. [REC coordination](https://github.com/gouthammanigonda/mudra/pull/145#issuecomment-7841600321) retains existing account deletion ownership. #159 synchronized again with the new develop; fresh CI required, no physical object deletion.

#159 previous synchronized head `2f65b85341bd79a894ea3b13b9f170b7579d3b63` passed all three standard workflows; engineering [50303660764](https://github.com/gouthammanigonda/mudra/actions/runs/50303660764) job 155163767021 emitted UPLOAD_FENCED_REPLAY_CLEANUP_ROLLBACK_PASS and UPLOAD_FENCED_DRAFT_REFERENCE_INVENTORY_PASS. This verifies scoped replay removal and read-only reference inventory only, not safe physical deletion or cross-domain readiness. Combined revision with #163 requires fresh CI before merging.

### BFR-02 fenced cleanup integrated; pending-reservation evidence candidate — 2026-12-18 IST

#159 merged develop `9f38714533e387c33e13c7a39f983591d1ee9878`; exact combined head 6a2afba passed all three workflows and actual job 155168121677 confirmed existing fenced cleanup rollback, draft reference inventory and shared admission markers. Merge tree matches tested tree. Next distinct candidate inspects an exact first/additional upload reservation under matching fence, records expiry, distinguishes missing pre-PUT receipt, known receipt requiring provider settlement and inconsistent state. No physical deletion, detachment, provider permission or overall readiness. See [PDF ingress evidence](WP_0403_PDF_INGRESS.md#bfr-02-pending-reservation-reconciliation-evidence-candidate--2026-12-18-ist). Retain existing #111/#145 gates, no duplicate BE-A1/A2/deletion work. Permanent provider policy and migration allocation remain material decisions; BFR-04 controlled composition requires explicit mounted verification, not inferred from this evidence.

BFR-04 drain correction (2026-12-19 IST): prior #165 foundation CI failed the final whole-server drain assertion after negative HTTP and shared admission passed. Distinguish the existing 12-second identity privacy reservation from partial-upload cancellation without shortening either production or test shutdown budget. Wait from sign-up acknowledgement, observe the actual partial file, check aborted scratch cleanup independently and assert post-drain shared lease acquisition. Actual local multipart/admission/lifecycle tests passed (19); corrected real MySQL CI pending. No public mount or production change.

BFR-04 positive candidate (2026-12-19 IST): reuse the previously verified #156 synthetic QPDF/geometry/TLS storage probe against the opt-in configured server, real mounted identity and config v2, same disposable DB and shared private scratch admission. Verify first/additional upload, replay without extra worker/provider operations, resource contention while worker owns the slot, clean scratch, next lease and final drain. Temporary same-repository branch-scoped CI job copied from the prior approved isolated runner; remove the added job before normal integration, preserve existing CI/security gates. No live provider, production mount or worker deployment; #165 must integrate first.

BFR-04 positive acceptance evidence: #166 exact `06333b5bf2b8e3bf410fc87a4c2c9fbe1e898b4f` [isolated engineering run 50507669556](https://github.com/gouthammanigonda/mudra/actions/runs/50507669556), job 155844730820 emitted `BFR_CONFIGURED_UPLOAD_SYNTHETIC_POSITIVE_PASS` and `BFR_CONTROLLED_UPLOAD_COMPOSITION_DRAIN_PASS`, alongside existing first/additional/replay and shared-admission markers. Remove the temporary job, preserve the tested probe and normal CI, and integrate only after fresh checks on the clean revision and #165. Actual production storage/worker capacity and security gates remain open.

### BFR-05 / WP-0403 owner original read authorization candidate — 2026-12-19 IST

#166 cleaned revision `27a6f91cce97d892824e0c6ebdd9c84f083c7942` passed engineering runs 50508081834 and 50508081694; job 155846032652 emitted the existing fenced reservation, shared admission and controlled drain markers. Merged `ca7a762dec26740524db6c54e60df06547627a97`; readback tree `8319f8cf5f8e5a7fcfb2044fcdee115a69630eed` exactly matches the tested tree. No staging/auth workflow triggered for this docs/probe-only diff; unchanged app code tested on #165. BFR-04 controlled synthetic integration is verified, not hosted capacity or release acceptance.

Next distinct Track A slice for UI-008/010/012: existing `getDocumentsByIdFilesByFileIdContent` (`GET /documents/{id}/files/{fileId}/content`, REQ-002/004, DOC-022 AUTHZ-01/02 and DOC-023 STOR-02). OpenAPI still marks protected streaming/range/cache/access policy pending reconciliation. Implement only the internal owner DRAFT original metadata resolver: reuse account authority and pinned DB clock, verified exact owner, composite file/document linkage and immutable verified ORIGINAL metadata, retention and purge fences; recheck after locks, no network I/O under transaction. A returned internal projection is never a URL, reusable capability or authorization for a later request. Preserve #161 reorder and #160 removal and #162 concurrency ownership; no duplicate handlers. No recipient or later lifecycle read, public HTTP route, schema, provider or new dependency.

Controlled disposable MySQL smoke extends the existing accepted-upload fixture: first/additional references, foreign/mismatched session/document/file, invalid ID, unverified/expired session, purge deadline/start, wrong lifecycle, corrupt key/receipt/storage state, expiry during lock wait, deletion fence. Local full preflight passed (175 server, 128 web, 12 package tests), exact modified integration fixture formatting and graph validation passed; actual MySQL CI pending. Before content HTTP exposure review whole-file proxy versus single-range only if PDF.js fixtures require it, sanitised fixed response headers, bounded concurrent streams/deadlines, revocation and provider integrity/failure behavior; no material contract decision inferred. FE handoff remains incomplete; uploads only are controlled verified.

### BFR-01 coordinated migration closeout candidate — 2026-12-19 IST

Scope: BFR-01 only; BFR-02 cleanup and BFR-05 PDF transport remain separately tracked. Baseline develop `447db0ddefff525e0e90843d616fde5eb1470845`, stable main `5526fe0429cf6bda7dd21c65b2c14819b99d2297`. Exact source comparison across #92 `9692eee7219201f8021bd7b81550b6671789085b` and #145 `d08743fa74875bb3d5a4bac66a77bb1e2231833b` found identical migration-related source blobs to develop (combined provider, identity/schema, configuration, document, retention, atomic DML and upload replay). #111 `92ab43804d137fa455ceca3496bd495f454f9298` preserves the shared DDL sources and extends the combined/atomic paths for 0021/0022, with `theme-table-ddl.ts`; do not copy or supersede its implementation. Existing feature PRs retain ownership. The later document metadata work does not change any migration; #168 is out of scope here.

Actual CI reread: engineering [50513435091](https://github.com/gouthammanigonda/mudra/actions/runs/50513435091), job 155862574626, confirmed 20-entry fresh/identity/config upgrade, schema parity, updated-policy repeat and upload replay constraints. #111 [50142292626](https://github.com/gouthammanigonda/mudra/actions/runs/50142292626), job 154617559528, confirmed the 22-entry variant, `THEME_MIGRATION_INTERRUPTED_DDL_FAIL_CLOSED_PASS`, `THEME_MIGRATION_20_TO_22_REPEAT_PREFIX_REJECTION_PASS`, same fresh/upgrade/parity. #136 [49874641924](https://github.com/gouthammanigonda/mudra/actions/runs/49874641924), job 153693839289, verified seed and retention connection loss/lost acknowledgement, retention rollback, lock timeout, single winner, target drift, later/pruned history no-op, and three CLI baselines. These are disposable executions, not hosted ledger/grant/backup verification. Do not repeat unrelated acceptance runs.

#### BFR-01-ALLOC v0.1 — PROPOSED permanent allocation review

| Key(s), exact order | Allocation | Disposition |
|---|---|---|
| 0001_identity_user; 0002_identity_account; 0003_identity_session; 0004_identity_verification; 0005_rate_limit_counter; 0006_identity_token_gate | Existing identity prefix | Preserve unchanged |
| 0007_runtime_product_config; 0008_runtime_product_config_history; 0009_runtime_product_config_v1_seed | Existing configuration revision, including atomic known seed | Preserve IDs and approved data semantics; never re-seed recorded history |
| 0010_identity_delete_challenge | Deletion challenge DDL | Proposed exact allocation; no deletion API activation |
| 0011_document; 0012_storage_object; 0013_upload_reservation; 0014_document_file; 0015_document_page | Document/upload tables | Proposed exact allocation, reference order preserved |
| 0016_identity_delete_fence | Account fence DDL | Proposed exact allocation, no account-deletion release |
| 0017_retention_history_check; 0018_document_retention_pins; 0019_retention_config_v2_data | Retention DDL then atomic known DML | Proposed exact allocation, preserve MIG-SAFE interruption protocol |
| 0020_upload_idempotency_record | Shared replay table | Proposed exact allocation, no new key lifecycle |
| 0021_custom_theme; 0022_theme_preference | Theme tables in FK order | Proposed reserved suffix only; actual registration depends on #111 integration and separate theme gates |

Recommend preserving the tested 20-entry prefix and reserving the 21/22 theme suffix (allocation review only); do not renumber or squash existing history, add keys for unrelated later features, or register theme before its existing owner resolves integration. Alternative: register all 22 in one coordinated change only after #111 itself is eligible (larger scope and unnecessary dependency for document work). Alternative: separate independent migrators (collision, ordering and legacy-provider risk; reject). The existing `--combined-rehearsal` remains strictly CI-only; an eventual permanent command must preserve the pinned Kysely lock, 0009/0019 atomic DML, explicit quiescence, reviewed forward DDL and no automatic repair/startup DDL. Retain identity release's six-entry mode with explicit incompatibility against upgraded targets; do not edit the Oracle adapter's current six-key release check or activate new schema under the identity-release approval.

#### Read-only target evidence and hard gate

Added `scripts/deployment/migration-readback.mjs` as a **review snapshot only**, not a second migration provider. It uses the existing pinned runtime DB connection, exact configured database check, read-only transaction, metadata-only queries, exact reviewed ledger-prefix/table inventory checks, deterministic SHA-256 of ledger and schema metadata (columns, types, constraints/checks, indexes, FKs, engines), and TLS-active boolean. No account/user rows, credentials, endpoint, raw grant names or raw schema definitions leave the container; error output is generic. It never authorizes migration. A recognized prefix alone does not prove schema equivalence; compare hashes to controlled matching baseline and investigate any drift. Existing CI combined smoke invokes it for the actual six/nine prefixes and each upgraded 20-key database, plus a disposable unexpected-table denial; pure classifier tests executed locally; real execution pending at this checkpoint. Verify exact server version and comparable metadata; the fingerprint is not a substitute for independently verified compatible schema or backup/recovery.

Read-only operator command, from current reviewed source on the owner machine with the existing authorized Oracle SSH target (substitute the already configured alias; no new access/credentials):

```sh
ssh <existing-oracle-alias> 'sudo docker exec -i mudra-preview-api node --input-type=module - --bfr01-readback' < scripts/deployment/migration-readback.mjs
```

This uses the existing container runtime configuration and does not migrate, stop services, change credentials or read user content. If access or metadata privileges deny readback, stop and review; do not grant more permissions automatically. The agent environment has no existing SSH configuration/authorized host access; no real target evidence was produced. This command does not validate migrator permissions or backups. Review the actual separate migrator account and effective scoped privileges using existing authorized operational evidence; confirm TLS identity, backup/restore verification, target ledger/schema against matching disposable baseline, writer quiescence and exact release/rollback compatibility. Do not output passwords, grant account names, raw data or backup contents. Unexpected/partial ledger, unrecorded schema, non-InnoDB/foreign tables, mismatched digest or unavailable evidence blocks registration. Do not assume the historical six-key Oracle adapter check establishes current target state.

**Consolidated approval gate:** BFR-01-ALLOC-A exact 0010–0020 allocation and preservation of 0001–0009; BFR-01-ALLOC-B reserve 0021–0022, not register or activate; BFR-01-ALLOC-C permanent migration registration only after actual target ledger, schema, migrator grants, backup/restore and compatibility evidence plus exact candidate CI. No hosted migration, live DDL, public route, release, or gate waiver authorized by this proposal. BFR-01 cannot truthfully close until the target evidence and material approval are obtained. Do not duplicate #92/#145/#111 or migrate on their behalf.
