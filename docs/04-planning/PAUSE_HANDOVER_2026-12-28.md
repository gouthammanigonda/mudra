# Mudra — long-term pause and restart handover

**Checkpoint:** 2026-12-28 IST · **Owner:** Goutham · **State:** PAUSED by product owner (not abandoned, not archived, not complete).

> Start here after a long break. This is a dated operational handover, not a new product specification, release approval, architecture decision, or parallel task tracker. Existing approved requirements, exact approvals, branch rules, security gates, contracts and graph remain authoritative. The owner requested that development stop for personal priorities and that GitHub contain sufficient context to resume without the chat history. Do not continue implementing until the owner asks to resume. Do not assume local uncommitted work, cloud services, credentials or CI artifacts will survive a year.

## 1. Read this first (five minutes)

Mudra is a resume-quality hosted e-signature application for individuals, not a full SaaS or legally certified signing service. The owner uploads PDFs, prepares recipients and fields, sends a parallel signing request or signs alone, and later views/downloads the finished PDF with activity. The main differentiator is a polished, reusable, accessible frontend and theme system, with actual PDF geometry and robust backend authorization.

The project is in **PHASE-004 / WP-0403 (document foundation)**. G0–G2 are approved, G3 is **conditional**; WP-0401 and WP-0402 were accepted. A limited public identity preview was deployed on 2026-12-15, not the full product. The editor's backend has an expressly isolated WP-0404 exception. Upload UI and editor candidates exist, but the real signed-document journey is not integrated or released. No G4–G6 closure.

**The next milestone is a real, controlled upload → load saved draft → edit/save → reload journey**, not more infrastructure or a second design system. Resume by reviewing the two active PRs and their incompatible contract edges before coding. Do not start request activation or recipient signing before their dependencies and applicable approvals.

### What is actually saved in GitHub?

| Ref at pause | Exact immutable checkpoint | Meaning |
|---|---|---|
| main | [`5526fe0429cf6bda7dd21c65b2c14819b99d2297`](https://github.com/gouthammanigonda/mudra/commit/5526fe0429cf6bda7dd21c65b2c14819b99d2297) | Stable release branch; public identity-preview history. This is NOT the exact currently deployed artifact claim. |
| develop | [`76be1f22acbe6f83d310153dae7f14a66ac71fd9`](https://github.com/gouthammanigonda/mudra/commit/76be1f22acbe6f83d310153dae7f14a66ac71fd9) | Shared integrated FE/BE baseline, includes #208. 778 commits ahead of main / 0 behind, per GitHub compare on this date. |
| frontend/wp0403-local-pdf-engine | [`69eb270ba19c004463bdc3ffa8b43380be4a13a8`](https://github.com/gouthammanigonda/mudra/commit/69eb270ba19c004463bdc3ffa8b43380be4a13a8) | [PR #77](https://github.com/gouthammanigonda/mudra/pull/77), open draft; latest cumulative FE candidate, including actual UI-010 route. |
| backend/wp0404-draft-persistence | [`9ca40db0ea911da4e4e540f76206597899357687`](https://github.com/gouthammanigonda/mudra/commit/9ca40db0ea911da4e4e540f76206597899357687) | [PR #213](https://github.com/gouthammanigonda/mudra/pull/213), open draft; isolated BE-A4/A5/A6 including attached-field and fenced cleanup candidate. |

Compare: [main → develop](https://github.com/gouthammanigonda/mudra/compare/5526fe0429cf6bda7dd21c65b2c14819b99d2297...76be1f22acbe6f83d310153dae7f14a66ac71fd9). Head SHAs are immutable references to work captured before the documentation-only handover. Review fresh branches first after the break. The most recent owner's local screen observation is useful UX feedback, not proof of hosted integration; unpushed workstation changes and infrastructure were not accessible for this audit.

### Latest GitHub Actions readback (not rerun)

| Revision | Workflows observed at exact head |
|---|---|
| main `5526fe04` | [Foundation](https://github.com/gouthammanigonda/mudra/actions/runs/49658439525) and [graph](https://github.com/gouthammanigonda/mudra/actions/runs/49658439725): success (push). |
| develop `76be1f22` | [Foundation](https://github.com/gouthammanigonda/mudra/actions/runs/51983475906): success (push). Do not infer other path-filtered workflows executed at that SHA. |
| #77 `69eb270b` | [Foundation](https://github.com/gouthammanigonda/mudra/actions/runs/52013682342), [frontend browser](https://github.com/gouthammanigonda/mudra/actions/runs/52013682292), [staging image](https://github.com/gouthammanigonda/mudra/actions/runs/52013682318), [auth rehearsal](https://github.com/gouthammanigonda/mudra/actions/runs/52013682290): all success (PR). |
| #213 `9ca40db0` | [Foundation](https://github.com/gouthammanigonda/mudra/actions/runs/52021659145), [staging](https://github.com/gouthammanigonda/mudra/actions/runs/52021659085), [auth rehearsal](https://github.com/gouthammanigonda/mudra/actions/runs/52021659032): all success (PR). This supersedes older pending-CI descriptions. |
| #205 `ac0f96ae` | [Foundation](https://github.com/gouthammanigonda/mudra/actions/runs/51518922177), [staging](https://github.com/gouthammanigonda/mudra/actions/runs/51518922162), [auth](https://github.com/gouthammanigonda/mudra/actions/runs/51518922198): success; **manual Scalar browser acceptance still failed/deferred**. |
| #209 / #171 | [#209 foundation](https://github.com/gouthammanigonda/mudra/actions/runs/51519812707) and [#171 foundation](https://github.com/gouthammanigonda/mudra/actions/runs/50588871172): failure, not approved merges. |

CI success is evidence at a particular SHA, not owner acceptance, an activated route, production migration, or release authorization. GitHub may expire logs/artifacts: preserve important sanitized receipts outside ephemeral workflow artifacts within the established evidence workflow; never store private PDF contents, dumps or credentials in Git.

## 2. Where to find everything (reading order)

| Need | Canonical source |
|---|---|
| Project rules, approval and implementation discipline | [AGENTS.md](../../AGENTS.md), [constitution](../00-governance/PROJECT_CONSTITUTION.md), [approval protocol](../00-governance/TASK_APPROVAL_PROTOCOL.md), [documentation standards](../00-governance/DOCUMENTATION_STANDARDS.md) |
| What to build and why | [Product vision](../01-product/PRODUCT_VISION.md), [feature catalog](../01-product/FEATURE_CATALOG.md), [business rules](../01-product/BUSINESS_RULES.md), [PRD / acceptance](../01-product/PRD.md) |
| What it should look like | [canonical design system](../../design-reference/design-system.html), [all 26 screens](../../design-reference/index.html), [flows](../02-design/USER_FLOWS_AND_SITEMAP.md), [wireframes](../02-design/WIREFRAMES.md), [design decisions](../02-design/DESIGN_SYSTEM.md) |
| How it is structured | [HLD](../03-architecture/HLD.md), [frontend architecture](../03-architecture/FRONTEND_ARCHITECTURE.md), [backend/worker architecture](../03-architecture/BACKEND_ARCHITECTURE.md), [architecture decisions](../03-architecture/decisions) |
| DB and consistency | [logical model](../03-architecture/database/LOGICAL_MODEL.md), [physical schema](../03-architecture/database/PHYSICAL_SCHEMA.md), [consistency contracts](../03-architecture/database/CONSISTENCY_CONTRACTS.md), [DB-PROP-001](DATABASE_DECISION_PROPOSAL.md) |
| Expected API behavior | [REST contracts](../03-architecture/API_CONTRACTS.md), [OpenAPI](../03-architecture/openapi.json), [runtime configuration](../03-architecture/RUNTIME_CONFIGURATION.md), [API execution plan](API_EXECUTION_PLAN.md); multiple OpenAPI files are indexed in [docs index](../INDEX.md). Check exact branch and route availability. |
| Security | [Identity/session policy](../03-architecture/security/IDENTITY_AND_SESSIONS.md), [document authorization](../03-architecture/security/DOCUMENT_AUTHORIZATION.md), [private storage](../03-architecture/security/PRIVATE_STORAGE.md), [threat model](../03-architecture/security/THREAT_MODEL.md), [security consolidation](../03-architecture/security/SECURITY_CONSOLIDATION.md) |
| What has actually happened | [Project status / chronological evidence](PROJECT_STATUS.md), [roadmap](MASTER_ROADMAP.md), [graph](graph.json), [docs index](../INDEX.md) |
| Tests, deployment, operations | [test strategy](../03-architecture/TEST_STRATEGY.md), [conditional G3 register](../03-architecture/ARCHITECTURE_READINESS.md), [deployment strategy](../03-architecture/DEPLOYMENT_STRATEGY.md), [hosted acceptance runbook](HOSTED_ACCEPTANCE_RUNBOOK.md), [private object boundary](WP_0403_PRIVATE_OBJECT_BOUNDARY.md), [WP-0402 acceptance](WP_0402_ACCEPTANCE.md), [REL-AUTH-01](../../deploy/preview/RELEASE.md) |
| Latest unmerged FE | [#77 status](https://github.com/gouthammanigonda/mudra/blob/69eb270ba19c004463bdc3ffa8b43380be4a13a8/docs/04-planning/PROJECT_STATUS.md), [visual remediation](https://github.com/gouthammanigonda/mudra/blob/69eb270ba19c004463bdc3ffa8b43380be4a13a8/docs/04-planning/FRONTEND_VISUAL_REMEDIATION.md), [#77 changed files](https://github.com/gouthammanigonda/mudra/pull/77/files) |
| Latest unmerged BE | [#213 execution plan and registration evidence](https://github.com/gouthammanigonda/mudra/blob/9ca40db0ea911da4e4e540f76206597899357687/docs/04-planning/API_EXECUTION_PLAN.md), [#213 status](https://github.com/gouthammanigonda/mudra/blob/9ca40db0ea911da4e4e540f76206597899357687/docs/04-planning/PROJECT_STATUS.md), [#213 changed files](https://github.com/gouthammanigonda/mudra/pull/213/files) |

**Important contradictions reconciled at pause:** older README and main-only docs describe WP-0401 or say nothing is hosted; those are stale. Main is not the current integration baseline. Some append-only entries still say #92/#111/#145/#194/#199/#207/#208 are unmerged or 0021–0023 unregistered; GitHub merge history supersedes those earlier execution statuses, not the unresolved hosted/security gates. Older FE records describe 36 catalog families and Storybook-only screens; five-family catalog approval supersedes catalog scope, and #77 now has a real protected upload route (still unmerged). Old DELETE confirmFieldRemoval behavior remains in develop and #77 while #213 contains the approved v0.2 change. Do not implement from an old section in isolation.

## 3. Product scope and design rules to retain

| Area | Approved baseline / latest amendment |
|---|---|
| Roles | Document owner manages their own documents. Signer and viewer are recipient roles; registered and restricted guest links; no platform-admin product role. Internal config operator is not a product admin. |
| Preparation | Up to 10 PDFs, 50 total pages, 25,000,000 bytes, 10 recipients including owner (runtime limits fetched from approved API; fail closed if unavailable). Duplicate PDF allowed only with explicit warning/consent. |
| Editor | Eight approved field types, native PDF points, stable page IDs, title 120 chars / message 1000 / default text 500; required signer Signature or Initials at send; overlap advisory per CR-001, not blanket send block. 2s autosave, 50-action undo/redo session-only. Exact PRD and business rules govern. |
| Draft v0.2 | Owner approved 2026-12-27, on #213 only until integrated: atomic removal of PDF and attached fields, recipient removal and automatic signer-to-viewer assigned-field cleanup without extra confirmation. LAST-PDF-01 still rejects removal of only accepted PDF (409 INVALID_STATE). Incomplete radio groups allowed in draft, at least two options at activation. No silent transfer of fields. |
| Signing | Parallel, owner-as-signer allowed; self-only review enters signing not self-invite. Typed/drawn/uploaded marks, explicit finish/review, per-request reuse, no permanent signature profile. Preserve original and produce one final merged PDF; final-only recipient download under authorization. |
| Expiration | Verification 24h; reset 30m; request 14d; guest invite 7d; separate final access 7d (replace/revoke old link on reissue). Sessions absolute 7d, inactivity 24h (review exact security docs). Draft retention 30d; terminal lifecycles 90d with recorded cleanup gates. |
| Theme | Five built-ins, three custom themes/user, controlled tokens, preview, import/export and persistence, contrast checks; guests default; independent of actual PDF appearance. |
| Explicit exclusions | Commercial parity, cryptographic signature certification, platform administrator, post-send editing, sequential signing, templates/workspaces outside approved scope, unapproved AI/provider/cost scope. |

Never substitute a mock backend, frontend-only simulated persistence or throwaway screen to prove an API. Use canonical HTML for all actual product screens. AntD standard controls plus approved Mudra wrappers and tokens are mandatory, not optional; specialized PDF canvas/geometry and semantic layout remain exceptions. Use the developer component catalog for components, not as the production application. Current approved five families: Typography, Icon, Button, Card (incl SummaryCard), Dialog (not Sheet). Other components are still available in production source/stories/tests. Five themes × three densities; visual, keyboard, responsive and a11y checks remain binding. New design is not implicitly approved.

## 4. Architecture and code map

```text
Browser (React / Vite / TS / AntD / tokens)
  | feature page -> React Query (server state) / scoped Zustand (transient)
  | centralized typed api client -> same-origin /api/auth or /api/v1
  v
Nginx / same HTTPS origin
  | Node 24 / Express 5 modular monolith
  | session + CSRF + owner/recipient authorization + runtime limits
  | domain validation -> transaction/repository -> MySQL 8.4 (Kysely/mysql2)
  | durable jobs/outbox -> private worker -> PDF processing / Resend
  | private S3-compatible objects, never expose keys or direct URLs
  v
Scoped backup / recovery / audit evidence (separate authorization)
```

| Location | Purpose |
|---|---|
| `apps/web/src/shared/ui/`, `packages/design-tokens/` | Canonical reusable UI, tokens, AntD scope. No API/feature coupling in shared UI. |
| `apps/web/src/api/apiClient.ts`, `apps/web/src/api/<domain>/` | Central relative same-origin transport, typed decoders, safe errors, CSRF, session lifecycle. No raw backend messages or browser tokens/PDFs in persistent cache. |
| `apps/web/src/app/` | Providers, auth/session guards and routing. #77 additionally uses data router / shared navigation guard (FE-NAV-01; approved there). |
| `apps/web/src/features/preparation/` (#77) | Actual UI-010 `pages/UploadDocumentsPage.tsx`; local PDF inspection, transient partitioned upload queue, serialized API mutations, navigation controls and file preview. |
| `apps/web/src/shared/pdf/` (#77) | PDF.js parsing/rendering/cleanup, native geometry; `localPdfEngine.ts` / `LocalPdfCanvas`. interact.js for editor gestures, not HTML element positions as stored coordinates. |
| `apps/server/src/app/` | Express app/composition, controlled upload and file routers, config, admission; `configured-server.ts` is composed test/dev boundary. `entrypoints/api.ts` on develop still mounts health only. |
| `apps/server/src/domains/` | Typed domain rules and validation, shared auth and document logic. |
| `apps/server/src/infrastructure/database/` | Transaction/fence order, migration providers, repo commands, resource bounds, persisted revisions/retention, cleanup participants. |
| `apps/server/tests/integration/` | Disposable real MySQL / HTTP smoke, recovery, authorization, failure and concurrency fixtures. |
| `tools/bruno/` | Secret-free generated local operation catalog and synthetic workflow; #210 merged. Regenerate from versioned OpenAPI; chained real workflow still unverified. |
| `scripts/`, `.github/workflows/`, `deploy/` | Boundaries, graph, CI, private image and owner-approved release planning/rehearsals. Not authorization to deploy. |

Pinned common foundation on develop: Node >=24 <25, pnpm 10.11.0, React 19.1.0, AntD 6.7.2, React Router 7.18.7, React Query 5.108.6, Zustand 5.1.0; Express 5.1.0, Better Auth 1.7.29, MySQL driver 3.25.0, Kysely 0.28.17, Zod 4.6.6, Pino 9.7.0, S3 SDK 3.1191.0. These are snapshot package values, not future upgrade recommendations. FE PDF dependencies are on #77; re-read its lockfile and approved ADRs on resume. No Redux, Material UI, new framework or paid service without approval.

Design principle: frontend does UI, local PDF tools and transient work; backend owns all actual persisted document order, removal, revision, permissions and finalization. Reuse account authority and transaction/retry code instead of rebuilding them per endpoint. Preserve MySQL global REPEATABLE READ; approved explicit scoped READ COMMITTED paths only. Every mutation must be ownership/verified-session/state/revision/fence checked; CSRF on writes; do not expose DB, private object keys, logging PII, real documents or secret values.

## 5. Work package / feature checkpoint

| Package | At pause | Remaining exit requirement |
|---|---|---|
| WP-0001/02, 0101–04, 0201–05 | Done / G0–G2 approved | Retain approved scope and visuals; do not reopen old approvals absent a material change. |
| WP-0301–05 | G3 conditional direction accepted | Residual F-01–06 and production safety remain per readiness register. F-01/F-02 identity scope accepted at WP-0402; do not generalize to every API. |
| WP-0401 | Foundation accepted; follow-up FE foundations integrated #138/#211, BE BFR slices in develop | Preserve checks; pending manual VoiceOver, Safari clipboard; FE screen reconciliation. |
| WP-0402 | Identity accepted; REL-AUTH-01 public identity preview historically deployed | Reverify live status only on resume; cost readback, credential/account cleanup and later release checks not automatically closed. |
| WP-0403 | Active but paused. Registered dev migrations 0001–0023; controlled config, upload, reorder, remove and content candidates. FE actual upload route on #77, not merged. | Real integrated controlled backend/browser workflow; exact whole-file transport and resource/provider proof; F-03 disposition and owner acceptance. No public route activation. |
| WP-0404 | Isolated backend implementation only (#213); earlier local FE editor exists on #77 | Permanent migration registration, complete draft GET/PUT + UI, autosave/reload/conflicts, attached field cleanup, F-03, actual geometry, acceptance. No normal package closure. |
| WP-0405 | Planned request activation/recipient/lifecycle | Implement only after approved draft/persistence and activation contracts; send validation, invitations, durable jobs, no accidental real messages during tests. |
| WP-0406 | Planned real signing/consent/submission/finalization | Guest authorization, mark application, signer autosave/explicit submission, final PDF fidelity, completion, expiry and failures. Local UI specimens are not implementation proof. |
| WP-0407 | Early theme slice #111 integrated into develop; dashboard/docs UI candidates on #77 | Real list/detail/activity/theme & lifecycle API mapping and integrated user experience; account deletion/REC-02 remain operationally gated; AI optional under existing conditions. |
| WP-0408, G4 | Not closed | Real end-to-end product workflow incl negative paths; evidence against REQ/UI/API; owner approval. |
| PHASE-005, G5 | Not started/closed as whole | Regression, threat review, accessibility, performance, release candidate and owner signoff. |
| PHASE-006, G6 | Identity-only historical preview, not full deployment phase closure | Zero-cost approved environment + restore/rollback + exact release, smoke, portfolio README/demo/architecture/interview notes. |

### Current backend dependency inventory

| Slice | Recorded integrated/candidate state | Next unresolved step |
|---|---|---|
| BFR-01 / DB-PROP-001 | Permanent **development** registration #180/#181/#203/#204: 0001–0023; prefix immutable, 0021 custom_theme, 0022 theme_preference, 0023 background_job. Disposable upgrade/restore, schema/ledger parity and repeat evidence. | Isolated **managed Oracle** restore and operational preflight before hosted migration (Option 1). Never run migrations just because local CI passed. |
| BFR-02 | #197, #204, #111, #92, #145 merged; cleanup/readiness, provisional worker, reference constraints, recovery fixtures and per-domain checks are integrated in develop. | Real independent intent/obligation ledger, provider scoped four-principal permissions, authoritative write-fence and cleanup, live settlement and guest/retained owner evidence, no premature worker activation. |
| BFR-03 | #194/#199/#200 merged; deadlock, lock expiry, ordering, shared admission tested in development. | Consolidated hosted cgroup/scratch/QPDF/resource acceptance; global isolation unchanged. |
| BFR-04 | #201/#202 merged; safe headers, single DB identity, controlled composition and graceful drain. | Actual FE integration and hosted acceptance; ordinary dev entrypoint is health only. |
| BFR-05 / BE-A3 | #167/#208 merged; protected original content stream controlled, tested range capability retained. | PDF-READ-01 whole-file 200 first; exact public wire/resource/provider/browser/Nginx decision and acceptance. |
| BE-A1 | #206 merged on develop; transactional reorder + HTTP evidence. | E2E FE contract with preserved page IDs, stale revision/concurrent reorder, attached fields on v0.2 schema. Do not rebuild. |
| BE-A2 | #207 and #212 merged; field-free reference-safe DELETE + LAST-PDF-01. | #213 v0.2 automatic attached-field removal **candidate**, reconcile old wire/FE and register schema only after explicit approval. No unguarded physical object deletion. |
| BE-A4/A5/A6 | #213 candidate adds draft GET/PUT and bounded snapshot, field-aware remove, account cleanup and linked-recipient detach. | Exact 0024–0026 permanent registration decision, complete composed cleanup, final contract + integrated FE/performance + applicable gates. |
| Theme/account/recovery | #111/#92/#145 merged, not equivalent to operational activation. | Real independent ledger, guest lifecycle, safe scoped provider/host acceptance; avoid creating duplicate deletion/recovery or theme implementation. |
| Tooling | #210 merged Bruno, #205 deferred Scalar. | Bruno workflow against real controlled API unverified; defer Scalar browser automation. No dummy API/UI to mask integration gaps. |

### Actual API surface and dependency sequence

Paths below are suffixes of `/api/v1` except identity. Use exact OpenAPI and code per branch, not this summary as a wire contract. `GET /config/limits` is controlled read (config v2); identity preview is separate. **Default develop entrypoint exposes health only**; there is no approved live document endpoint.

| API | Source/status | Needed in UI |
|---|---|---|
| POST /documents/uploads | Controlled, upload-router; creates draft/file, revision, duplicateWarning; verified + CSRF + idempotency multipart. | UI-010 first accepted file. |
| POST /documents/:id/uploads | Controlled, same response + expectedRevision. | Further files, serialized; exact revision/chained idempotency. |
| PUT /documents/:id/files/order | #206 controlled; exact permutation; stable file/page IDs, no-op and stale handling. | Move uploaded PDFs without disassociating fields. |
| DELETE /documents/:id/files/:fileId | #207 controlled field-free, #212 guard. #213 replaces confirmation-dependent contract with automatic attached fields cleanup. | Remove one file; last file rejects; coordinate v0.2 transport. |
| GET /documents/:id/files/:fileId/content | #208 controlled content; range implemented but initial approved FE 200-only full GET. | Preview persisted originals, verify length/magic/bytes/revocation; no cache/direct URLs. |
| GET /documents/:id/draft | #213 only, controlled; returns full authorized consistent saved draft with file/pages/recipient/group/field config. | Resume draft after refresh/tab/device navigation and conflict recovery. |
| PUT /documents/:id/draft | #213 only, controlled complete snapshot with expectedRevision, no-op unchanged, rollback, automatic assignments cleanup. | Autosave, editor state persistence and real resume. |
| Send/request/sign/finalize/etc. | Later planned work under approved contract/gate. | Not present as released core journey. |

**FE/BE conflict to fix first:** #77 still contains `confirmFieldRemoval` UI/transport semantics matching old #207. #213 approved v0.2 no separate attached-field confirmation, automatic recipient/sign-to-viewer field cleanup; its revised request removes the old confirmation requirement. Do not send old field to new strict parser or remove protection before the BE atomic candidate is verified. Reconcile contracts, remove the obsolete extra confirmation only in the matching integration; preserve duplicate-warning, navigation/discard dialogs, last-PDF guard and safe revisions. Also reconcile #77's approved FE-NAV-01 data-router DOC-014 v0.3 with develop/main. Draft retrieval is needed for a real reload; do not invent a draft recovery endpoint or fake IDs.

## 6. Frontend continuation (PR #77)

Latest implementation and acceptance evidence is in the [branch status](https://github.com/gouthammanigonda/mudra/blob/69eb270ba19c004463bdc3ffa8b43380be4a13a8/docs/04-planning/PROJECT_STATUS.md#fe-010-04c1--pdf-preview-lifecycle-and-transport-hardening-2026-12-27-ist). Search headings FE-010-04A / A.1 / A.2 / B / C / C.1 if the browser changes anchor punctuation.

- User-facing actual route `/documents/new` is protected by session + verified route guard. UI-010 is the upload stage, not the editor. Test through sign-in and actual app navigation; Storybook previews are supplemental component/synthetic verification, not substitute app screens.
- `upload.api.ts`, `files.api.ts`, `validators.ts`, `useDocumentUploadMutations.ts`, `useDocumentFileMutations.ts`, `uploadQueueStore.ts`: centralized XHR multipart progress, same-origin CSRF/idempotency/AbortSignal, stable persisted IDs, partition local vs confirmed, serialize uploads and delay competing mutations; gate on conflict. No local files are claimed saved until acknowledged by backend.
- `useNavigationGuard.ts`, `createAppRouter.tsx`, `LeaveUploadDialog.tsx` protect in-app popstate/exit/reload with owner-approved FE-NAV-01. Discard clears only unconfirmed local work, not server-confirmed draft; deleting entire draft is a separate lifecycle feature. Reconcile historical separate “Save as draft” vs canonical “Save & exit” copy if still conflicting (owner decision).
- `content.api.ts`, `useDocumentFilePreview.ts`, `previewLifecycle.ts`, `localPdfEngine.ts`: preserve local in-memory PDF first, fetch persisted original only when server IDs exist and no local proxy; 200/application/pdf only, content-length and streamed byte cap, magic, same-origin, no-store, no Range, AbortSignal; cancel unconsumed bodies, bounded error JSON, no binary stored in QueryClient/browser storage. Preview keyed by document/file/limits/retry token to avoid stale image flash and double worker cleanup.
- Persisted preview can work only if same-session upload yields real IDs, local proxy is absent and controlled upload/content APIs are active. Refresh/resume/from dashboard/other device is not reachable until GET draft integration. The FE candidate contains local PDF parse, real native canvas, gestures, local four-step review/self-only signing specimens; none establishes server editor, recipient submission or finalization acceptance.
- On return, verify exact #77 vs develop and #213; preserve FE shared foundation and branch-specific product work. Incorporate only scoped contract changes. Test data-router navigation, upload/duplicate/replay/cancellation, stale revision, protected preview (whole 200), reload from real GET draft; document unit, Playwright, axe, themes/density/mobile. Manual VoiceOver and Safari clipboard remain owner-deferred. Review actual canonical screens (not only component preview).

## 7. Backend continuation (PR #213)

Latest [exact implementation plan](https://github.com/gouthammanigonda/mudra/blob/9ca40db0ea911da4e4e540f76206597899357687/docs/04-planning/API_EXECUTION_PLAN.md#wp-0404-draft-v02--controlled-implementation-checkpoint), [registration readiness](https://github.com/gouthammanigonda/mudra/blob/9ca40db0ea911da4e4e540f76206597899357687/docs/04-planning/API_EXECUTION_PLAN.md#wp-0404-draft-cleanup-and-permanent-registration-readiness).

- Approval on 2026-12-27 against `ee5ae39165ddcdb2659953a3183f207413c33a65`, recorded commit `25ec7e3217d7111f747d576dcea0b37de09b8a3c`: isolated backend implementation DRAFT-01–03; provisional 1,048,576 bytes, 500 fields, 250 groups, 10 recipients, automatic signer-to-viewer field cleanup; disposable 0024–0026 only. No permanent allocation, registration or deployment.
- `apps/server/src/infrastructure/database/draft-migration-candidate.ts`: 0024_recipient, 0025_radio_group, 0026_field. Real disposable MySQL fresh/upgrade/repeat and schema parity verified per branch docs; existing 23-entry provider unchanged. Re-check global numbering and exact DDL, registration approval, old-provider fail-closed behavior before changing migration registry.
- `draft-router.ts`, `draft-command.ts`, `draft.ts`, `bounded-json.ts`: consistent complete snapshot read/save, bound payload, owner + verified session + CSRF + account guard, lock draft, compare revision, global stable UUID, preserve pages/files and server-managed binding, no-op unchanged, reject foreign references. Update child rows and retention atomically.
- `file-removal-command.ts`: enforce LAST-PDF-01, delete only affected fields in same transaction, leave incomplete groups draft-editable. Do not bypass restrictive FK, safe storage reference or retirement policy. Activation minimum-two-options validation remains later send work.
- `draft-account-cleanup.ts` adds fenced owned-draft child removal (field → group → recipient) and exact linked-recipient detachment with DETACHED binding, no email matching, preserving retained document/progress/signing data and preventing concurrent save from restoring old binding. Default readiness fails closed if unmounted tables visible. Real cleanup must include participants plus existing independent obligation and parent/file/object/guest/recovery logic.
- Branch documentation records both autosave/removal/reorder orderings, rollback, stale/no-op, authorization, foreign IDs, fences, max-size HTTP save/readback (two local samples 163/326ms only); hosted performance not demonstrated. Latest exact GitHub CI green above. Reuse evidence only for unchanged exact revision.
- Review registration separately with proper governing revision; ensure #213's business amendment carried across product rules, PRD, wireframes, API/schema/consistency/OpenAPI. No schema activation until paired BE-A2 works on field tables, new references participate in deletion and previous provider can safely fail closed; no public mount without normal gates.

## 8. How to restart on your computer (safe development only)

**First day do not touch Oracle production.** Clone/fetch; if same machine, make a private backup of any uncommitted/staged/untracked source or local config before switching branches; never commit secrets. Check whether the branch heads still match the snapshot and read changes made since.

```bash
git clone https://github.com/gouthammanigonda/mudra.git
cd mudra
git fetch origin --prune
git status -sb
git log -1 origin/main
git log -1 origin/develop
git log -1 origin/frontend/wp0403-local-pdf-engine
git log -1 origin/backend/wp0404-draft-persistence
git switch develop
git pull --ff-only origin develop
```

If the repo is already cloned, skip clone. Use two separate local worktrees or clean branches for candidate review; do not overwrite uncommitted files. For immutable snapshots, use `git show <SHA>` or create a new local review branch from the recorded SHA, not force-reset existing branches. Keep feature integration via protected PRs; `main` release, `develop` integration, no direct feature push, force-push, deletion, bypass or uncoordinated merges.

Use pinned Node 24/pnpm and current checked-in package files. Install only locked dependencies, not blind upgrades:

```bash
node --version
pnpm --version
pnpm install --frozen-lockfile
python3 scripts/validate_graph.py
pnpm preflight:full
```

For ordinary UI/health development after inspecting the checked-in environment templates and compose filename/config (avoid live DB/credentials):

```bash
# Terminal 1, disposable local environment only:
docker compose config --services
# If a local mysql service is configured:
docker compose up -d mysql
# Copy examples only when the target env file does not already exist.
# Read apps/server/.env.example and apps/web/.env.example first.
pnpm dev:api

# Terminal 2:
pnpm dev:web
```

Vite uses loopback; `MUDRA_API_PROXY_TARGET` defaults to http://127.0.0.1:3000. Ordinary `pnpm dev:api` at the pause SHA is a health-only server; it cannot make sign-in/upload work. Use the repo's existing controlled HTTPS identity / integrated composition tests and review the applicable runbook to start a safe real local workflow. Do not fabricate a mounted API or use production credentials. The managed DEV/Scalar tooling under #205 is unmerged/deferred; its prior launcher and test commands are not guaranteed on develop. For Vite port selection, pass flags without an extra literal `--`, e.g. `pnpm dev:web --port 5174 --strictPort` if supported by the current scripts. Actual frontend UI requires #77; verify the environment and approved sign-in acceptance routes first. If you forgot local credentials, use the supported password reset flow for an account you control rather than bypassing auth.

Useful commands (verified script names at develop snapshot; read package.json again before execution):

```bash
pnpm --filter @mudra/web test
pnpm --filter @mudra/web build
pnpm --filter @mudra/web build:storybook
pnpm --filter @mudra/web storybook
pnpm --filter @mudra/web test:browser
pnpm --filter @mudra/server test
pnpm audit:dependencies
```

Read [Bruno instructions](https://github.com/gouthammanigonda/mudra/tree/76be1f22acbe6f83d310153dae7f14a66ac71fd9/tools/bruno) for local synthetic requests. Real integration needs an explicit, existing or reviewed controlled composition (same-origin HTTPS, synthetic user, disposable DB/storage/email), not a permanently enabled production route. Use CI smoke sources for exact run guidance; no migration against live data without approval. Browser acceptance is not performed merely by serving Storybook.

## 9. Pause checklist for the owner (no host mutation performed)

This handover preserves code, approvals and work in GitHub, but **it does not turn off or validate cloud services, cancel resources, rotate keys, save private data, or stop billing**. You may leave the repo private and intact. If staying paused many months, make a separate explicit decision on public identity preview and infrastructure.

- [ ] Verify local repository has no valuable unpushed changes. Preserve a second private backup of code/history if desirable; never put credentials or actual document data in the repo.
- [ ] Verify ability to sign in to GitHub, Oracle Cloud, domain/DNS service, Resend and Google OAuth project; keep MFA recovery/access in your own secure password manager. Do not store actual keys or passwords in handover.
- [ ] Review live URLs, TLS renewal, scheduled service health, storage/DB backups, private firewall/DB/runner isolation and current provider quotas/charges **before** deciding whether to keep managed services online. Provider terms/free-tier eligibility/availability might change; current cost/live status is unverified.
- [ ] Decide whether to leave the limited public identity preview running or take it offline/maintenance mode under a separately reviewed plan. Public sign-up during a long pause may accumulate private user records, email activity, maintenance/security obligations and data deletion requests. Do not remove data/resources or turn off backups casually. Confirm retention/legal/privacy obligations with appropriate professional review if necessary.
- [ ] If shutting down, capture authorized backups (encrypted, access-restricted), restore test and service inventory/rollback before destructive changes. Do not assume a VM or database will survive inactivity. Document actual restoration, not just backup creation.
- [ ] If leaving public, keep dependency/security updates, operational alerts, access, expiry and cost review owned by someone; otherwise offline/maintenance mode is the safer recommendation. No paid provisioning or unapproved disclosure. COST-01 requires verified actual INR 0 recurring; budget alerts are not hard caps.
- [ ] Do not share provider tokens, SSH private keys, DB passwords, CA/private key material, live cookie/session, email tokens, actual document bytes or full DB dumps with future agents. Use restricted paths/roles and sanitized receipts.

Historical host record: [REL-AUTH-01](https://github.com/gouthammanigonda/mudra/blob/5526fe0429cf6bda7dd21c65b2c14819b99d2297/deploy/preview/RELEASE.md), [hosted acceptance runbook](https://github.com/gouthammanigonda/mudra/blob/76be1f22acbe6f83d310153dae7f14a66ac71fd9/docs/04-planning/HOSTED_ACCEPTANCE_RUNBOOK.md). Oracle ARM + managed MySQL, Docker/Nginx/systemd/same origin, Resend and Google OAuth are historical setup, not fresh live readback. Separate dev/prod OAuth and credentials; no direct database access from browser. Private service boundaries and strict TLS host identity must remain.

## 10. First next tasks in priority order

| Order | Concrete task / definition of done | Review/gate |
|---|---|---|
| 0 | Owner says resume. Fetch main/develop and all active PR heads; check rule protection, security/dependency drift; review this snapshot vs current evidence. Decide whether to restore local and hosted env; keep the old public deployment untouched until separately reviewed. | No new architecture approval needed for read-only audit. |
| 1 | Review #213 exact head vs fresh develop, inspect migrations and account cleanup; resolve old/new DELETE contract mismatch with #77. Record precise permanent 0024–0026 allocation/registration proposal, same migration fence and real MySQL acceptance, include rollback/restore and composed readiness. | Exact owner approval for permanent registration; no hosted migration. |
| 2 | Reconcile #77 with latest development backend and approved v0.2 contract; create a genuine protected controlled composition for browser acceptance using existing shared FE/BE modules. Verify runtime config, authenticated upload/duplicate/replay, reorder/removal, whole-file protected preview, no stale UI/security leak; run negative/concurrency tests. | PDF-READ-01 exact wire/provider/resource acceptance, applicable F-03/owner review; no production activation. |
| 3 | Wire GET/PUT draft into actual preparation flow: restore after reload, all stable page/recipient IDs, native field rectangles, 2s autosave with one in-flight snapshot/revision and conflict recovery, session-only 50-operation undo/redo. Verify both sides across refresh, error, retry, navigation; complete WP-0403 acceptance and normal WP-0404 entry/acceptance as required. | Approval on changed material UX/contract/security; maintain normal WP-0403→0404 dependency despite isolated exception. |
| 4 | Complete actual recipient/review/send lifecycle under WP-0405; distinguish self-only vs parallel request; validate required signer fields/radio groups at activation, exact outbox/invite/expiry. | Requirement/contract review, no real email in disposable tests. |
| 5 | WP-0406 actual guest and registered signing, viewer access, explicit submit and finalization; PDF fidelity/font/mark fixtures; download scoped final artifact. | F-03 + security, lifecycle and release gates. |
| 6 | WP-0407 actual document dashboard/details/activity/management and themes using existing FE/BE, test AI only if eligible and safe. | Avoid duplicate account deletion/theme work and unapproved external models/providers. |
| 7 | WP-0408 full vertical flow, regression/negative/access/performance/a11y checks, G4–G6 and exact zero-cost release/runbook. | Never claim full release based on auth preview, synthetic fixtures or green CI alone. |

Parallelize only truly independent tests or slices after dependency review; avoid splintering the same integration path. Do not spend the first week chasing Scalar or adding generic infrastructure. Hosted Oracle restore, live independent recovery and real object-provider permission proof remain a hard prerequisite to any hosted migration; they do not prevent eligible disposable local development. For release only, follow current operator runbook / signed exact artifact + rollback + authorization and verify COST-01, F-04/F-06, provider and privacy gates. Revisit F-05 only when approved optional AI work is useful.

## 11. Open PR inventory at pause (25 total)

This is a snapshot of GitHub open PR metadata; it is not permission to merge or close anything. Mergeability was read at the pause time, not a stable state. All listed PRs and branches were deliberately preserved. Use linked full commit SHAs to recover exact checkpoint even if branch names later change. No PR was merged, closed or retargeted in the audit.

| PR | State at snapshot | Head → base | Exact head | Resume disposition |
|---|---|---|---|---|
| [#213](https://github.com/gouthammanigonda/mudra/pull/213) | Draft / mergeable at snapshot | `backend/wp0404-draft-persistence` → `develop` | [`9ca40db0ea91`](https://github.com/gouthammanigonda/mudra/commit/9ca40db0ea911da4e4e540f76206597899357687) | Active isolated draft/field/cleanup candidate; review exact registration gate; do not deploy. |
| [#209](https://github.com/gouthammanigonda/mudra/pull/209) | Open / mergeable at snapshot | `chore/agents-credit-saving-ci-workflow` → `main` | [`2456b41d98c3`](https://github.com/gouthammanigonda/mudra/commit/2456b41d98c383655327777b7c9294bde6e7a6e0) | Owner-directed credit-saving CI rule; documentation-only main PR, foundation failed. Reconcile with current AGENTS. |
| [#205](https://github.com/gouthammanigonda/mudra/pull/205) | Draft / conflicts or not mergeable at snapshot | `antigravity/api-doc-01` → `develop` | [`ac0f96ae92ce`](https://github.com/gouthammanigonda/mudra/commit/ac0f96ae92ce308a74a4d881c57028191e30a5d3) | Deferred Scalar DEV docs; CI green but manual rendering not accepted and conflicts with develop. Bruno is the current local alternative. |
| [#176](https://github.com/gouthammanigonda/mudra/pull/176) | Draft / conflicts or not mergeable at snapshot | `backend/bfr02-joint-cleanup-evidence` → `develop` | [`9f8245592d04`](https://github.com/gouthammanigonda/mudra/commit/9f8245592d04622def9f7c7a6343b369cb918e9b) | Disposable joint integration evidence — explicitly DO NOT MERGE. |
| [#171](https://github.com/gouthammanigonda/mudra/pull/171) | Open / mergeable at snapshot | `docs/owner-action-alerts-main` → `main` | [`2e409a785625`](https://github.com/gouthammanigonda/mudra/commit/2e409a785625fc56d8f301b6dc5de72e115721e7) | Main-side owner-actions warning; develop counterpart #172 merged, foundation failed on this PR. Reconcile governance only. |
| [#168](https://github.com/gouthammanigonda/mudra/pull/168) | Draft / conflicts or not mergeable at snapshot | `backend/wp0403-original-transport-review` → `develop` | [`d8d824872fd5`](https://github.com/gouthammanigonda/mudra/commit/d8d824872fd524eafe2576c0a051a64499d4ca44) | Synthetic PDF transport proposal/feasibility, direction captured by #208; historical evidence, not implementation merge target. |
| [#162](https://github.com/gouthammanigonda/mudra/pull/162) | Draft / conflicts or not mergeable at snapshot | `test/wp0403-file-mutation-compat` → `develop` | [`1ac038e32ed9`](https://github.com/gouthammanigonda/mudra/commit/1ac038e32ed998d816a8bbe4b84893c07f5a1691) | Disposable reorder/remove concurrent rehearsal — explicitly DO NOT MERGE. |
| [#161](https://github.com/gouthammanigonda/mudra/pull/161) | Draft / conflicts or not mergeable at snapshot | `backend/wp0403-file-reorder` → `develop` | [`22b635df84fb`](https://github.com/gouthammanigonda/mudra/commit/22b635df84fb1ef53f56dd047eb4dbda799effe9) | Older reorder evidence; feature successor #206 merged. Do not duplicate. |
| [#160](https://github.com/gouthammanigonda/mudra/pull/160) | Draft / conflicts or not mergeable at snapshot | `backend/wp0403-file-removal` → `develop` | [`23148d992b1c`](https://github.com/gouthammanigonda/mudra/commit/23148d992b1c16f9f320645d1e700b49b32acf5e) | Older field-free removal evidence; successor #207/#212 merged, #213 advances attached fields. Do not duplicate. |
| [#137](https://github.com/gouthammanigonda/mudra/pull/137) | Draft / conflicts or not mergeable at snapshot | `docs/mandatory-architecture-compliance` → `develop` | [`00e4b9dac25b`](https://github.com/gouthammanigonda/mudra/commit/00e4b9dac25b4b914b1533ca6e1b04aed93a50a3) | Owner-directed documentation-first / approved-library discipline; draft conflicts, reconcile exact ENG-11–14; apply owner direction without asserting merge. |
| [#97](https://github.com/gouthammanigonda/mudra/pull/97) | Open / conflicts or not mergeable at snapshot | `docs/deployment-release-runbook` → `main` | [`7e12341a1981`](https://github.com/gouthammanigonda/mudra/commit/7e12341a1981e03a97cf77c3004a02058f6f6ab6) | Release-operator runbook and signing key setup; foundation passed, conflicts with main. Reconcile current trust policy/runbook before any release. |
| [#96](https://github.com/gouthammanigonda/mudra/pull/96) | Draft / conflicts or not mergeable at snapshot | `backend/wp0403-document-schema-review` → `develop` | [`4661a1ae401b`](https://github.com/gouthammanigonda/mudra/commit/4661a1ae401b31749b1e540fac18fc1d543fd98e) | Exact UPLOAD-SCHEMA v0.2 approval reference; do not merge stale proposal separately. |
| [#77](https://github.com/gouthammanigonda/mudra/pull/77) | Draft / mergeable at snapshot | `frontend/wp0403-local-pdf-engine` → `develop` | [`69eb270ba19c`](https://github.com/gouthammanigonda/mudra/commit/69eb270ba19c004463bdc3ffa8b43380be4a13a8) | Active cumulative FE integration candidate; use this, not older preview PRs. |
| [#75](https://github.com/gouthammanigonda/mudra/pull/75) | Draft / mergeable at snapshot | `test/wp0403-connected-format` → `frontend/wp0403-connected-preparation` | [`6f62c88e7804`](https://github.com/gouthammanigonda/mudra/commit/6f62c88e780486ed903cabdcb4ce672e41da2a0c) | Temporary connected FE formatter/preflight only; preserve evidence, not feature work. |
| [#72](https://github.com/gouthammanigonda/mudra/pull/72) | Draft / conflicts or not mergeable at snapshot | `test/wp0403-local-pdf-validation` → `frontend/wp0403-local-pdf-engine` | [`326a50bcfc24`](https://github.com/gouthammanigonda/mudra/commit/326a50bcfc24f362791b153863f62426488a0337) | Temporary PDF dependency/format validation only; preserve evidence, not feature work. |
| [#70](https://github.com/gouthammanigonda/mudra/pull/70) | Draft / conflicts or not mergeable at snapshot | `frontend/wp0403-connected-preparation` → `develop` | [`b83e823980f5`](https://github.com/gouthammanigonda/mudra/commit/b83e823980f50b13de34cbeb5ff7182123858829) | Older connected four-step local FE candidate; cumulative successor #77. Preserve ancestor/history. |
| [#68](https://github.com/gouthammanigonda/mudra/pull/68) | Draft / mergeable at snapshot | `frontend/wp0403-details-upload-preview` → `frontend/wp0403-documents-preview` | [`0226f4910961`](https://github.com/gouthammanigonda/mudra/commit/0226f4910961dfd2f1ee62f2a0deccedc270d1b3) | Older UI-008/UI-010 synthetic compositions stacked on #67; cumulative successor #77. |
| [#67](https://github.com/gouthammanigonda/mudra/pull/67) | Draft / mergeable at snapshot | `frontend/wp0403-documents-preview` → `frontend/wp0403-dashboard-composition` | [`a9ee6df8b80a`](https://github.com/gouthammanigonda/mudra/commit/a9ee6df8b80ae33cc14bb7674294ac1bbca718fe) | Older UI-007 documents synthetic preview stacked on #65; cumulative successor #77. |
| [#65](https://github.com/gouthammanigonda/mudra/pull/65) | Draft / conflicts or not mergeable at snapshot | `frontend/wp0403-dashboard-composition` → `develop` | [`1fcdc4191422`](https://github.com/gouthammanigonda/mudra/commit/1fcdc41914229dc4db488b594ac5fc553f249a4c) | Older dashboard synthetic preview; cumulative successor #77. |
| [#63](https://github.com/gouthammanigonda/mudra/pull/63) | Draft / conflicts or not mergeable at snapshot | `backend/wp0403-controlled-config-migration` → `main` | [`004154a651d1`](https://github.com/gouthammanigonda/mudra/commit/004154a651d18b412675abac4a1054b2d3e61331) | Historical controlled config migration candidate; reconcile registered 23-key develop provider, do not independently install old nine-key runner. |
| [#58](https://github.com/gouthammanigonda/mudra/pull/58) | Draft / conflicts or not mergeable at snapshot | `docs/incremental-hosted-delivery` → `main` | [`d902c610cfc1`](https://github.com/gouthammanigonda/mudra/commit/d902c610cfc12478ded4e320aa6567c44ae5dcfb) | Historical incremental delivery proposal; direction already recorded in main/develop; no separate feature promotion. |
| [#55](https://github.com/gouthammanigonda/mudra/pull/55) | Draft / mergeable at snapshot | `test/google-link-quota-window` → `test/wp-0402-integrated-identity` | [`b858bbb8102b`](https://github.com/gouthammanigonda/mudra/commit/b858bbb8102ba7b3f4693c1859732828a741c7c7) | Historical auth test candidate on old stack; WP-0402 closed; review only if new regression. |
| [#54](https://github.com/gouthammanigonda/mudra/pull/54) | Draft / mergeable at snapshot | `deploy/identity-preview` → `test/wp-0402-integrated-identity` | [`eeddc26793a3`](https://github.com/gouthammanigonda/mudra/commit/eeddc26793a36510351f483e857097d9b30381b6) | Historical public identity preview candidate; REL-AUTH-01 deployed at separate approved revision; do not redeploy this branch. |
| [#48](https://github.com/gouthammanigonda/mudra/pull/48) | Draft / mergeable at snapshot | `backend/runtime-config-prototype` → `docs/cfg-foundation-review` | [`d7805406af77`](https://github.com/gouthammanigonda/mudra/commit/d7805406af7728f948a1449b567a9dfc86319799) | Historical configuration prototype; superseded by approved config integration; do not independently promote. |
| [#2](https://github.com/gouthammanigonda/mudra/pull/2) | Draft / conflicts or not mergeable at snapshot | `docs/compact-graph-ui` → `main` | [`0c6def7be404`](https://github.com/gouthammanigonda/mudra/commit/0c6def7be40449318195a6346c723a933d20c3be) | Old compact graph UI proposal; noncritical; reconcile current graph workspace before any revival. |

Key merged successors: #206 reorder, #207 removal, #212 LAST-PDF-01, #208 content, #210 Bruno, #138/#211 FE foundation, #204 development registration, #111 theme, #92 account deletion, #145 recovery, #197/#200/#201 BFR. GitHub merge history is the authority; no duplication of these implementations. PR #77 and #213 are the two core active integration candidates. Review historical drafts individually before any housekeeping; do not delete evidence branches just to tidy the list.

## 12. Restart prompt (copy this into a new session)

> Resume Mudra from the 2026-12-28 pause handover. First fetch current main/develop and active PR heads, read AGENTS.md, docs/INDEX.md, docs/04-planning/PROJECT_STATUS.md and MASTER_ROADMAP.md, plus this handover. Reconcile GitHub actual state vs the frozen snapshot. Confirm the real next eligible vertical integration task, exact revisions, owner approvals, dependencies and tests. Work from develop through a compliant PR, reuse existing mandatory FE/BE foundations and canonical HTML, preserve historical evidence and all release/security gates. Do not repeat approved work, invent status, deploy, run hosted migrations or spend paid resources without approval. Keep Scalar deferred and avoid mock or throwaway frontend. Report what is implemented/tested/integrated/deployed separately.

The goal is to allow the owner to resume as a frontend engineer with no need to reconstruct context from AI chat. If the project has been paused a year, the old SHA is evidence, not a requirement to run outdated dependencies or infrastructure. Re-audit compatibility, provider terms, security advisories, product priorities, and exact contracts before changing them. Keep the restart small, focused and verifiable.

## Audit boundaries

Sources: GitHub connector readback of main/develop, exact PR heads, PR metadata/changed filenames, governing documents, repository package/entrypoint source and workflow statuses; earlier executed test claims are identified as recorded evidence, not re-executed here. No local repo checkout, production host, DB, provider billing, secret store, browser, latest original-workstation edits, Linear or release artifact independently inspected. No application code or graph topology change; no new material approval or gate waiver. The owner's pause is administrative and does not mark any work package Done or alter graph dependencies. The snapshot is deliberately immutable in meaning; add future reconciliation rather than silently rewriting history.
