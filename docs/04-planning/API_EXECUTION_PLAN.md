# API execution plan — v0.1

Owner direction: 2026-12-16 IST (08:39:58 UTC), "okay go a head", after the parallel-work and development-only mock foundation proposal. Authorizes the initial isolated tooling and work coordination; not public deployment, new public contracts, new production dependencies, changed scope or waived gates. PHASE-004 / conditional G3 / WP-0403. Base develop 8c95b93f1241148cbb5b104143dd3c6926810d4a; main 5526fe0429cf6bda7dd21c65b2c14819b99d2297. Check latest heads before each batch.

## Ownership and sequencing

- PAR-01–07: Track A owns document mutations, storage, upload, draft, editor, activation, recipient access/signing, finalization and domain event writes. Track B owns identity/deletion, dashboard/document read projections, activity read and themes. Existing runtime-configuration maintainer owns policy changes. One owner per operation; shared schema/route/contract changes require coordinated review. The existing deployment-only track remains separate.
- Track A continues eligible WP-0403 work on backend/wp0403-* branches. Track B continues feature/account-deletion under approved DEL v0.2 and fence-first amendment. Later work-package implementation remains gated; planning and fixtures do not grant implementation permission.
- Both must read current develop, reserve migration identifiers centrally, reconcile DEL-P03/UP-S05/RET-02 before conflicting writes, use shared account authority guard and consistent lock order, and verify both commit orderings with real MySQL. Preserve independent recovery ledger and reference-safe cleanup. Never treat a mock as a security or durability test.
- PAR-08–15: existing OpenAPI is the only wire-contract source, with exact amendment review before changing material API/schema. Prepare synthetic examples and scenarios before FE integration; implement real service independently; compare contract and integration evidence; explicitly switch entire workflow to real API and verify. No automatic fallback or cross-mixing of mock document IDs and real writes. No production mock route, package or external exposure. Keep develop integration and release promotion rules.

## Screen-to-API map

Paths below relative to /api/v1 except auth, which uses the existing separately documented /api/auth paths. A/B are proposed execution owners, not new service boundaries. See [domain contracts](../03-architecture/API_CONTRACTS.md), [OpenAPI](../03-architecture/openapi.json), [identity](../03-architecture/security/IDENTITY_AND_SESSIONS.md), [runtime configuration](../03-architecture/RUNTIME_CONFIGURATION.md), [screen flows](../02-design/USER_FLOWS_AND_SITEMAP.md). The canonical HTML is unchanged. Status must distinguish contract reviewed, mock available, real implemented, real tested, FE integrated, and end-to-end verified.

| Screen | Existing or approved operation family | Owner | Mock batch 01 |
|---|---|---|---|
| UI-001 Sign in | Auth sign-in/session | B | Synthetic session read only |
| UI-002 Register | Auth sign-up | B | Not available |
| UI-003 Verify email | Auth verify/resend | B | Not available |
| UI-004 Forgot password | Auth recovery | B | Not available |
| UI-005 Reset password | Auth reset | B | Not available |
| UI-006 Dashboard | GET /dashboard | B | Read fixture |
| UI-007 Documents | GET /documents; lifecycle actions | B reads / A writes | Read fixture, partial filters |
| UI-008 Document details | GET /documents/:id, activity, content/final, permitted actions | B detail/activity / A content and writes | Detail read only |
| UI-009 Profile | GET/PATCH /me, deletion confirmation and DELETE /me | B | Profile read only |
| UI-010 Upload | GET /config/limits; POST /documents/uploads, POST /documents/:id/uploads, remove/order/content | A; shared config | Limits only |
| UI-011 Recipients | GET/PUT /documents/:id/draft | A | Draft read only |
| UI-012 Editor | Draft read/write, content, AI runs | A | Draft read only |
| UI-013 Review | Draft read/validation | A | Draft read only |
| UI-014 Send | POST /documents/:id/activate | A | Not available |
| UI-015 Sent | GET /documents/:id | B | Detail read only (draft example, not sent) |
| UI-016 Recipient access | Exchange/context | A | Not available |
| UI-017 Signing | Context/start/pages/signing/values | A | Not available |
| UI-018 Mark creation | Marks/create/content | A | Not available |
| UI-019 Signing review | Signing/submit | A | Not available |
| UI-020 Completion | Context/final | A | Not available |
| UI-021 Viewer | Pages/final/viewed | A | Not available |
| UI-022 Appearance | Themes/preference | B | Not available |
| UI-023 Theme Studio | Themes CRUD/preference | B | Not available |
| UI-024 Showcase | No dedicated API | FE | Not applicable |
| UI-025 Access unavailable | Authorization errors | Shared | Selected synthetic errors |
| UI-026 Global states | Existing envelopes | Shared | Empty/unauthorized/unavailable |

## Batch 01 — local mock foundation candidate

Use the existing Node runtime and static JSON fixtures rather than add Prism at this initial checkpoint. This is a narrow development tool, not a second domain backend or a generic OpenAPI generator. The earlier Prism suggestion is deferred to avoid another dependency/lockfile change; consider it only if broader fixture needs justify it. No package, DB, auth, storage, provider or production configuration is modified. Existing Scalar remains documentation-only.

Start from repository root in a dedicated worktree on this branch (after merge, current develop):

```sh
node scripts/api-mock/server.mjs
```

In a separate terminal with normal frontend dependencies installed:

```sh
MUDRA_API_PROXY_TARGET=http://127.0.0.1:4010 pnpm dev:web
```

Use a clean browser profile, no real account or cookies, loopback only, default development mode. Do not point a hosted build at the mock, expose Vite on a public interface, or forward these ports. The existing dev-only proxy routes all API traffic to this isolated server; it does not fall back to real endpoints. Stop mock mode and use the existing real dev proxy for real operations. The mock synthetic session is not authentication, issues no cookie and cannot perform a real action.

Available HTTP read endpoints: GET /api/auth/get-session (X-Mudra-CSRF: bootstrap), /api/v1/me, /api/v1/config/limits, /api/v1/dashboard, /api/v1/documents, /api/v1/documents/11111111-1111-4111-8111-111111111111, and its /draft suffix. All return synthetic fixture JSON, X-Mudra-Mock: true, no-store. Set MUDRA_MOCK_SCENARIO=empty, unauthorized or unavailable before restarting the process; default success. Unknown endpoints are unavailable; all non-GET requests are rejected with 405, not fake success. List supports scope/status/archive/search/page/pageSize/sort against a single row; date/timezone filters explicitly rejected until implemented. No PDF bytes, upload, autosave, real auth, mutations or session renewal; no claim of complete screen flows. The fixture's file metadata is not a downloadable document.

Verification:
```sh
node --test scripts/api-mock/server.test.mjs
```
Use the existing OpenAPI validator CI venv for scripts/api-mock/validate_fixtures.py. Candidate CI and browser integration pending. No public URL or Oracle change. The next batch adds coherent isolated, stateful synthetic preparation scenarios (upload, valid fixture PDF, revision-aware draft writes) after confirming exact wire contracts and frontend needs. No simulated write may reach a real provider or real API. Reconcile current FE routes/guards and exact response/error compatibility before declaring FE integration.

## Shared handoff

For each operation, record path/method/operationId, screen IDs, owning workstream, exact spec ref, request/response/error schemas, scope/permission/state rules, transaction/idempotency, migration owner, mock scenario and test evidence, real BE and FE acceptance, release status. Use the canonical specs for shape, not duplicated definitions in this register. Update on each material batch; no unverified completion label. This coordination register does not change the approved roadmap, graph topology, business rules or production contract.

## Batch 02 — synthetic first-upload and PDF preview candidate

Stacked on the corrected batch 01 head 7489c068008ea51874d0dd5dbdf34e7d0af13ea3 while its CI is running. No changes to real APIs, contracts, production or dependencies. Generate only the deterministic synthetic fixture:

```sh
node scripts/api-mock/synthetic-pdf.mjs > /tmp/synthetic.pdf
MUDRA_MOCK_SCENARIO=preparation node scripts/api-mock/server.mjs
```

Start FE with the existing mock proxy command above in a separate terminal. Select /tmp/synthetic.pdf in UI-010; never select a real document. The preparation scenario initially has no draft. POST /api/v1/documents/uploads accepts only the exact generated PDF under filename synthetic.pdf, with local Origin, synthetic CSRF and an idempotency key. The successful 201 response matches UploadResult; same accepted key/flag replays, conflicting or additional upload rejects. In-memory acceptance enables dashboard/list/detail/draft and GET /api/v1/documents/:id/files/:fileId/content (application/pdf) for the fixture. Restart resets the scenario. The success scenario also serves the fixture PDF. Actual upload limits, reservation, file validation, persistence, concurrent database work, multiple uploads and draft mutations are not simulated or verified. Mock transport bounds input to 16 KiB, not the production product limit. All other mutation methods remain unavailable. This is a narrowly scoped fixture for early FE preview, not a production PDF engine. Batch 01 and batch 02 CI, binary render and FE integration are separate acceptance items.
