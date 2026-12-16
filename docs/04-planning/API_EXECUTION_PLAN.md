# API execution plan — v0.2

Owner direction: 2026-12-16 IST (08:39:58 UTC), "okay go a head", after the parallel-work and development-only mock foundation proposal. Authorizes the initial isolated tooling and work coordination; not public deployment, new public contracts, new production dependencies, changed scope or waived gates. PHASE-004 / conditional G3 / WP-0403. Base develop 8c95b93f1241148cbb5b104143dd3c6926810d4a; main 5526fe0429cf6bda7dd21c65b2c14819b99d2297. Check latest heads before each batch.

Owner-approved v0.2 simplification: 2026-12-16 IST (09:23:29 UTC, conversation), following the explicit contract-only proposal against stacked PR #106 at `495eeda05a966e44ae0c36ae7612cbb0205fed5e`. Mock the API contract, not backend functionality. Fixed success/error examples only; no state, simulated business rules, fake persistence, idempotency implementation, revision calculation or query filtering. Track A/B implement real business logic exactly once. No new public API, schema, scope, deployment or release approval.

## Ownership and sequencing

- PAR-01–07: Track A owns document mutations, storage, upload, draft, editor, activation, recipient access/signing, finalization and domain event writes. Track B owns identity/deletion, dashboard/document read projections, activity read and themes. Existing runtime-configuration maintainer owns policy changes. One owner per operation; shared schema/route/contract changes require coordinated review. The existing deployment-only track remains separate.
- Track A continues eligible WP-0403 work on backend/wp0403-* branches. Track B continues feature/account-deletion under approved DEL v0.2 and fence-first amendment. Later work-package implementation remains gated; planning and fixtures do not grant implementation permission.
- Both must read current develop, reserve migration identifiers centrally, reconcile DEL-P03/UP-S05/RET-02 before conflicting writes, use shared account authority guard and consistent lock order, and verify both commit orderings with real MySQL. Preserve independent recovery ledger and reference-safe cleanup. Never treat a mock as a security or durability test.
- PAR-08–15: existing OpenAPI is the only wire-contract source, with exact amendment review before changing material API/schema. Prepare synthetic examples and scenarios before FE integration; implement real service independently; compare contract and integration evidence; explicitly switch entire workflow to real API and verify. No automatic fallback or cross-mixing of mock document IDs and real writes. No production mock route, package or external exposure. Keep develop integration and release promotion rules.

## Screen-to-API map

Paths below relative to /api/v1 except auth, which uses the existing separately documented /api/auth paths. A/B are execution owners, not new service boundaries. See [domain contracts](../03-architecture/API_CONTRACTS.md), [OpenAPI](../03-architecture/openapi.json), [identity](../03-architecture/security/IDENTITY_AND_SESSIONS.md), [runtime configuration](../03-architecture/RUNTIME_CONFIGURATION.md), [screen flows](../02-design/USER_FLOWS_AND_SITEMAP.md). The canonical HTML is unchanged. Status must distinguish contract reviewed, mock available, real implemented, real tested, FE integrated, and end-to-end verified.

| Screen | Existing or approved operation family | Owner | Mock candidate v0.2 |
|---|---|---|---|
| UI-001 Sign in | Auth sign-in/session | B | Synthetic session read only |
| UI-002 Register | Auth sign-up | B | Not available |
| UI-003 Verify email | Auth verify/resend | B | Not available |
| UI-004 Forgot password | Auth recovery | B | Not available |
| UI-005 Reset password | Auth reset | B | Not available |
| UI-006 Dashboard | GET /dashboard | B | Read fixture |
| UI-007 Documents | GET /documents; lifecycle actions | B reads / A writes | Static list; draft delete response |
| UI-008 Document details | GET /documents/:id, activity, content/final, permitted actions | B detail/activity / A content and writes | Detail and fixture PDF reads; draft delete response |
| UI-009 Profile | GET/PATCH /me, deletion confirmation and DELETE /me | B | Profile read only |
| UI-010 Upload | GET /config/limits; POST /documents/uploads, POST /documents/:id/uploads, remove/order/content | A; shared config | Limits, upload/append, order/remove and PDF response fixtures |
| UI-011 Recipients | GET/PUT /documents/:id/draft | A | Static draft read/write responses |
| UI-012 Editor | Draft read/write, content, AI runs | A | Static draft read/write responses |
| UI-013 Review | Draft read/validation | A | Static draft read/write responses |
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
| UI-026 Global states | Existing envelopes | Shared | Empty/unauthorized/unavailable/conflict/validation |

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

All responses are labeled X-Mudra-Mock: true and no-store. The fixed scenario is selected at process start with MUDRA_MOCK_SCENARIO=success (default), empty, unauthorized, unavailable, conflict or validation. Success and error payloads are examples; mutation requests never modify the read examples. List query parameters do not filter or paginate. Use only synthetic inputs. Incoming bodies are discarded, not parsed, retained or validated; local origin and synthetic CSRF admission protect the mock process, not the real product. Real auth cookies and authorization headers are refused. No public URL or Oracle change.

Verification:
```sh
node --test scripts/api-mock/server.test.mjs
```
Use the existing OpenAPI validator CI venv for scripts/api-mock/validate_fixtures.py. Batch 01 exact head 7489c068008ea51874d0dd5dbdf34e7d0af13ea3 passed engineering CI [49758022820](https://github.com/gouthammanigonda/mudra/actions/runs/49758022820). This is historical baseline evidence; v0.2 candidate requires its own checks. Browser integration remains pending. No simulated write reaches a real provider or real API.

## Shared handoff

For each operation, record path/method/operationId, screen IDs, owning workstream, exact spec ref, request/response/error schemas, scope/permission/state rules, transaction/idempotency, migration owner, mock scenario and test evidence, real BE and FE acceptance, release status. Use the canonical specs for shape, not duplicated definitions in this register. Update on each material batch; no unverified completion label. This coordination register does not change the approved roadmap, graph topology, business rules or production contract.

## Batch 02 — static WP-0403 response examples

This supersedes the abandoned stateful preparation prototype at 495eeda05a966e44ae0c36ae7612cbb0205fed5e (CI failed; not merged). The existing OpenAPI contracts remain authoritative. Fixed example IDs, status and fixtures below do not imply a successful real operation or complete workflow. All paths are relative to /api/v1 except the session endpoint.

| Method/path | Success status | Fixture | Owner |
|---|---|---|---|
| GET /api/auth/get-session | 200 | session | B |
| GET /me | 200 | profile | B |
| GET /config/limits | 200 | limits | Shared config |
| GET /dashboard | 200 | dashboard | B |
| GET /documents | 200 | list | B |
| GET /documents/:id | 200 | detail | B |
| GET /documents/:id/draft | 200 | draft | A |
| GET /documents/:id/files/:fileId/content | 200 | synthetic PDF bytes | A |
| POST /documents/uploads | 201 | upload | A |
| POST /documents/:id/uploads | 201 | appendUpload | A |
| PUT /documents/:id/draft | 200 | draftUpdate | A |
| PUT /documents/:id/files/order | 200 | revisionResult | A |
| DELETE /documents/:id/files/:fileId | 200 | revisionResult | A |
| DELETE /documents/:id | 202 | deleteDraft | A |

Request and response schemas, required headers and status codes are defined in the existing OpenAPI files. The mock recognizes the fixture document ID 11111111-1111-4111-8111-111111111111 and two synthetic file IDs from fixtures.json. Repeated writes return the same predefined result; subsequent reads do not change. Select conflict or validation to receive fixed 409 or 422 mutation examples, not a calculated outcome. Unauthorized and unavailable select fixed failure examples; empty changes only the read examples. Full UI workflows, read-after-write consistency and actual validation require real backend integration. The FE must not hardcode fixture IDs or assume successful persistence from mock responses.

Generate a synthetic PDF if needed for UI-010 or editor rendering:
```sh
node scripts/api-mock/synthetic-pdf.mjs > /tmp/synthetic.pdf
```

The PDF is a deterministic one-page test asset with metadata matching the read fixture. No PDF processing or upload persistence occurs. No arbitrary PDF or real documents should be sent to the mock.

Next: verify exact candidate CI, integrate through develop, and extend fixed examples only when needed by upcoming screens. Do not implement duplicate business logic, dynamic mock autosave, mock revision management, mock database state or hybrid routing.
