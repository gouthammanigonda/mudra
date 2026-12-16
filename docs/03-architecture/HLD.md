# Mudra — High-Level System Architecture

> **Canonical visual references:** [Design system HTML](../../design-reference/design-system.html) · [All 26 screens — revision 02](../../design-reference/index.html). Sole visual authority; the approved product and security rules govern behavior.

- ID: DOC-013
- Work package: WP-0301
- Revision: v0.4
- Approval: Batches 01–04 approved; WP-0301 closed for architecture direction
- Execution: Done (architecture direction; G3 pending)
- Accountable role: Product owner
- Updated: 2026-12-01 (IST)
- Canonical location: docs/03-architecture/HLD.md
- Governing: [PRD](../01-product/PRD.md), [Business rules](../01-product/BUSINESS_RULES.md), [Feature catalog](../01-product/FEATURE_CATALOG.md), [User flows](../02-design/USER_FLOWS_AND_SITEMAP.md), [Wireframes](../02-design/WIREFRAMES.md), [Design system](../02-design/DESIGN_SYSTEM.md), [Master roadmap](../04-planning/MASTER_ROADMAP.md).

## 1. Objective and baseline
Design a small, maintainable, hosted e-signature portfolio application with advanced frontend engineering, not a distributed commercial SaaS. G2 approved exact DOC-012 v0.21 and the HTML visual references with deferred validation; G3 still required before production implementation. All 15 approved features, 26 requirements and 26 screen records remain in scope. React, Node.js, MySQL, self-hosted Better Auth with custom UI, Ant Design under a Mudra component layer are already approved. Resend, Storybook and remaining libraries/vendors are proposals. No version, hosting purchase, API/schema, authentication configuration or new dependency is approved by this draft.

## 2. Batch 01 — System shape (approved)

### Alternatives
| Option | Benefits | Trade-offs |
|---|---|---|
| Single synchronous application | Few processes, simple local setup | Large PDF processing can delay requests, failures couple email and request completion |
| Modular monolith + durable worker (recommended) | One backend codebase and database, clear domain boundaries, asynchronous retryable work | Worker leasing, recovery and outbox consistency must be designed |
| Microservices + broker | Independently deploy/scale domains | Network/auth complexity, multiple services and operational overhead disproportionate to a single-developer portfolio |

Select modular monolith + worker: same Node.js backend codebase, separate API and worker runtime roles. Logical modules are not separate deployed microservices. Start with one MySQL database for transactional domain state and durable work records; separate private object storage for original/final PDFs and uploaded marks. Use a same-origin web/API deployment where practical (one public origin, static SPA and reverse-proxied API); hosting/storage vendors and process sizing deferred. Do not require Redis, Kafka, Kubernetes, managed auth or a public PDF bucket at baseline. Revisit only with measured need. No cloud resource provisioned.

```mermaid
flowchart TD
  U[Owner / registered recipient / guest] --> W[React web app]
  W -->|HTTPS same origin proposed| A[Node.js API]
  A --> D[(MySQL domain state and durable jobs)]
  A --> S[Private object storage]
  D --> J[Node.js background worker]
  J --> D
  J --> S
  J --> E[Email provider]
  A -->|Explicit opt-in only| I[AI field suggestion provider]
```

The arrows describe logical interactions, not public endpoint or transport contracts. Browser must never get storage credentials or direct DB access. Any direct upload/download URL strategy must be scoped, time-limited and checked against revocation and retention; defer decision to WP-0303. AI may use a durable task where needed; provider, limits, consent and privacy design deferred.

### Module boundaries
| Logical backend module | Owns | Related requirements |
|---|---|---|
| Identity | Better Auth integration, registered identity/profile, verification/recovery | REQ-001 |
| Access | Per-document authorization, recipient/link access, expiry, revocation and policy checks | REQ-002–003,015 |
| Documents | Drafts, original file references, configuration/version, recipients and field definitions, owner actions and lifecycle | REQ-004–007,009,014,016,018,020 |
| Signing | Assigned values, marks, autosave, submission/locking; invokes lifecycle transition | REQ-010–014 |
| Finalization | Durable jobs, immutable inputs, merge/embed/flatten/validate/checksum/publish, retry/recovery | REQ-019 |
| Notifications | Invitation/final/cancellation delivery, resend limits, provider evidence | REQ-003,017,019 |
| Activity | Safe server-generated, deduplicated, owner-only events | REQ-021 |
| Themes | Built-ins, owned custom theme configs, deterministic validation, versioning/sync | REQ-022–026 |
| AI suggestions | Opt-in candidates, consent, stale/invalid result rejection | REQ-008 |

Shared technical adapters: DB/transactions, private storage, email and optional AI provider, structured logging, validation and error mapping. Business invariants live in domain/application services, not React components or HTTP handlers. Keep module-owned writes explicit; cross-module atomic operations use a shared transaction boundary and a clear orchestration service. Avoid a generic service/repository hierarchy that obscures domain rules.

### Frontend structure
Proposed feature-oriented React SPA: application shell/routing/providers; shared Mudra design system; feature modules identity, documents/preparation/editor, signing/viewing, dashboard/management, themes/studio and developer showcase. Separate server state/cache, local UI/editor session state and persisted backend records. Backend is authoritative for permissions, lifecycle, document revisions and themes. Use the canonical HTML for geometry/styling, not its synthetic JS as production code. React Query, Zustand, TypeScript/Vite and routing choices remain candidates for Batch 02; no package installed. Undo/redo in editor memory only, capped at 50 operations; autosave current configuration after 2s idle, revisions and stale-write checks on server. Persist normalized PDF page-space coordinates, never zoomed pixel positions; final representation and transformations deferred. UI overlays and ink remain independent of theme. PDF editor and signing/viewing reuse common rendering primitives but have separate permissions and workflows.

## 3. Critical system journeys

**Prepare / activate:** verify account and document ownership -> validate uploads (25 MB total, 10 PDFs, 50 pages), private original storage -> persist draft configuration with revisions -> validate required assignments/overlaps/title/message and current state -> atomically lock immutable request and queue invitations. Self-only activation enters Step 4 signing with no self-invitation; mixed recipients sign in parallel. Email delivery failure cannot roll back a successfully activated request.

**Sign / finalize:** authorize actor for assigned recipient/document and unexpired access -> validate submitted values against immutable configuration, lock signer once -> last required signer atomically changes state to Finalizing and records durable finalization work; viewers never block. Worker claims/retries job, reads private immutable inputs, creates temporary artifact, validates page count/order/geometry, embedding/readability and SHA-256, then publishes one durable canonical artifact and records Completed plus completion notification jobs. Design idempotency, crash recovery and duplicate-worker protection in WP-0302/0303. Initial + two automatic attempts, failure state and guarded owner retry. No intermediate PDF or other signer values exposed before completion. Original files remain unchanged. Electronic signatures only, no cryptographic signing.

**Themes:** built-in palette/token definitions shared logically by UI and server validator; registered users choose five immutable built-ins or System (Light/Dark) and up to three custom themes. Only 20 approved editable values, derive semantic/component tokens deterministically; isolated draft preview and reject invalid save/apply on server; versioned config, stale-write rejection, account-scoped caching and logout cleanup. Public/guest Light. Preserve approved token hierarchy and all five palettes; no theme effects on document geometry, assignment colors or signature ink.

**Background work:** durable outbox/jobs written transactionally with state changes; separate worker claims with leases and bounded retries; recover interrupted work, reconcile partial object writes, idempotent external effects where supported. MySQL and object storage cannot share a transaction: define staged artifacts, publish pointer and cleanup/reconciliation protocols in later packages. Email accepted vs delivered distinguished; delivery not lifecycle success. Expiry, retention and cleanup are durable scheduled tasks with server-time guards; no public original or final file access without permission. No automatic reminder feature.

## 4. Trust boundaries and failure handling
- Authentication is not authorization. Registered session and recipient link/session are distinct; each API validates role, identity, document relationship, state, expiry and permitted projection. Owner management cannot see submitted values before finalization, including owner-as-signer except own signing context. Viewer read-only; unrelated user denied. UI hiding is not enforcement.
- Treat PDF bytes, uploaded marks, JSON import, AI output, email links and user input as untrusted. Limit/validate, sanitize where applicable; worker resource bounds and isolation to be designed. Never log secret tokens, raw signing values or document contents.
- Concurrency: stale autosaves rejected, duplicate submission returns existing success if equivalent, competing cancellation/submission guarded by transaction, job retry cannot produce duplicate canonical artifact or publish after purge. Delivery statuses independent.
- Retention: draft inactivity 30 days; terminal or failed finalization 90 days per REQ-020; failed retry does not reset failure retention; duplicate draft must remain independent of source deletion. Exact purge/storage/backups and races deferred.
- Same-origin deployment is a recommendation, not approval of cookie, CSRF, CORS, OAuth redirect or token design. Detailed threat model and storage security in WP-0303. Public demo synthetic data only.

## 5. Accepted design-stage limitations — carry forward, do not waive
| Work | Responsible package / release verification |
|---|---|
| Production component variants and token bindings; five themes; density/font/radius bounds | WP-0301/0401/0407; WP-0503 |
| Exact font assets/licensing/rendering, signature glyphs and visual parity | WP-0301/0401/0406; WP-0503 |
| Keyboard, screen reader, focus, reflow, touch, contrast and reduced motion | WP-0304/0401–0408; WP-0503 |
| Real PDF fixtures, coordinate transforms, recipient overlays, ink and final output integrity | WP-0301–0303/0403–0406; WP-0501–0503 |
| Real account/recipient authorization, persistence, API integration and lifecycle | WP-0302/0303/0402–0408; WP-0501/0502 |
| Actual build, test and deployment | WP-0304/0401/0501–0504/0601–0602 |

Design smoke checks are not production test evidence or certification. Prior 36 family specimens, 26 screens, 156/156 viewport checks, 265/265 contrast pairs and 20/20 recipient-label checks are recorded in DOC-012 with their limitations. No new runtime check claimed here.

## 6. Batch 01 owner decision request
| ID | Proposed decision | Alternatives |
|---|---|---|
| HLD-01 | Modular monolith plus separate worker process from same backend codebase | All synchronous; microservices |
| HLD-02 | MySQL for domain records plus durable jobs/outbox; no separate broker initially | Redis/queue service initially |
| HLD-03 | Private object storage for document binaries/marks, MySQL metadata only | DB BLOBs; local filesystem |
| HLD-04 | Single public origin for SPA/API where practical, one repository with separate web/API/worker roles | Separate public origins; separate repos |
| HLD-05 | Feature-oriented frontend + domain-oriented backend, explicit adapters and centralized permissions | Layer-only folder tree; separate services |

Owner may approve all or change selected decisions. These are proposal labels, not final ADR IDs. No provider choice or detailed library/API/schema approved. On approval record exact revision and ADR decisions; continue WP-0301 Batch 02 technology selection (frontend/runtime/PDF/email/storage/AI and test tooling), Batch 03 detailed frontend architecture, Batch 04 detailed backend/workers and deployment shape; then WP-0302 data/API contracts, WP-0303 security/storage, WP-0304 test/deployment and WP-0305 G3. No production code before G3.

### Batch 01 approval — 2026-12-01 IST

Owner approved all five HLD-01–05 selections for exact DOC-013 v0.1 at `c7f373b31686c1998f47d257e4cbb3921b80c740`, including single repository + same public origin. No alternate selected. See [ADR-001–005](decisions/ADR-001-005-system-shape.md). Earlier proposed wording is historical; ADRs govern the selected system shape. G3 pending.

## 7. Batch 02 — Technology selection (approved with recorded conditions)

Selection principle: familiar, small, replaceable libraries; strong frontend engineering without unnecessary infrastructure. Exact compatible stable versions, dependency licenses and security checks must be recorded before installing in WP-0401; no latest-version assumption or dependency installation in this review.

| ID | Recommended selection | Alternative / reason |
|---|---|---|
| TECH-01 | TypeScript strict, Node.js 24 LTS, pnpm workspaces, Vite, React | JS or Next.js; SPA is sufficient, shared types and one lockfile; use supported patch versions. |
| TECH-02 | React Router declarative mode, TanStack React Query, Zustand, native fetch wrapper | Redux Toolkit/RTK Query, Axios; separate server data from local editor state; no Redux, avoid duplicate caches. |
| TECH-03 | Ant Design + Mudra wrappers, SCSS modules + CSS custom properties, Storybook React/Vite | Raw Ant Design or separate CSS framework; approved HTML is visual authority, theme tokens shared deterministically; showcase development-only / explicitly exposed synthetic demo, not a second UI authority. |
| TECH-04 | Express 5, Zod, REST JSON, OpenAPI contract documentation, Pino structured logging | NestJS/Fastify; thin HTTP adapter, explicit domain services; shared runtime schemas where safe, server authorization independent. |
| TECH-05 | MySQL 8.4 LTS/InnoDB, mysql2, Kysely query builder and reviewed migrations; Better Auth built-in MySQL integration | Prisma or Drizzle; type-safe SQL-like queries, explicit locks/transactions, fewer abstractions; choose a unified migration workflow, no automatic schema changes on startup. |
| TECH-06 | PDF.js (pdfjs-dist) browser rendering, custom React overlay, interact.js drag/resize; native pointer/keyboard alternatives; signature_pad for drawn marks | React-PDF wrapper, dnd-kit, custom full gesture implementation; direct viewport transformations and resize handles fit approved editor; no geometry in DOM pixels, no drag-only controls. |
| TECH-07 | pdf-lib + @pdf-lib/fontkit for worker output, Node crypto SHA-256; independent parser/render fixture validation | Commercial SDK or native PDF tooling; candidate conditional on spike for rotated/cropped pages, forms, font/glyph fidelity, preserving original content and safe rejection. No ignoreEncryption bypass, no claim pdf-lib sanitizes PDFs. |
| TECH-08 | S3-compatible private storage adapter via AWS SDK v3; Cloudflare R2 candidate, provider finalization and cost/region review in WP-0303/0304; Resend transactional email adapter | AWS S3, SES, Postmark; no provider account provisioning; use local/fake adapters for development, verify delivery events and idempotency. Direct signed URL access not automatically approved; favor server-authorized reads where revocation required. |
| TECH-09 | Durable MySQL job table/outbox, indexed claim with short transaction and SKIP LOCKED candidate, lease/fencing and retry; no BullMQ/Redis | External queue; matches ADR-002. Claiming jobs is not exactly-once delivery. |
| TECH-10 | Vitest, React Testing Library, Playwright + axe, real MySQL integration tests, ESLint/Prettier, GitHub Actions, Docker Compose for local dependencies | Jest / Cypress / additional orchestration; one cohesive toolchain; manual keyboard/screen-reader and PDF fixture checks still required. |
| TECH-11 | AI suggestion provider adapter; deterministic PDF text/layout extraction first where possible, optional external provider evaluated on synthetic fixtures before selection | Direct vendor coupling; no vendor or API key approved; approved opt-in feature remains release scope, accuracy/privacy/cost decision required before G3. |

### Editor and signing boundaries
PDF.js viewport converts page coordinates to display coordinates with scale/rotation. Store canonical page-space geometry, not CSS px or device pixel values; formal coordinate contract in Batch 03/WP-0302. interact.js is a pointer gesture adapter only; domain commands enforce bounds, selection, cross-page moves and 50-operation session history. Provide non-drag placement/move/resize via keyboard or properties. signature_pad is an input candidate, not a persistent signature profile. pdf-lib writes one final artifact from original pages and immutable submitted values; validation uses a separate parser/render pass and synthetic fixtures. Test original content, page boxes/rotation, text glyphs, checkboxes/radio, image marks, resource limits, malformed/encrypted PDFs, retries and no intermediate exposure. Exact original form/annotation preservation and sanitization policy require feasibility tests; if unsafe or incompatible, raise an ADR change, not a silent scope reduction.

### Security and reliability
No public buckets; no raw secrets or signing values in logs. Resend provider acceptance is distinct from delivery; verified webhooks and bounded provider idempotency require durable internal deduplication and reconciliation. API and worker remain separate process roles, no public worker endpoint. Better Auth account identity does not replace document authorization. No automatic reminders or scope additions. All five approved ADRs and existing design requirements remain binding.

### Primary references reviewed / candidate references
- Node.js release schedule: https://nodejs.org/en/about/previous-releases ; Vite: https://vite.dev/guide/ ; pnpm: https://pnpm.io/workspaces/
- React Router modes: https://reactrouter.com/start/modes ; React Query state boundary: https://tanstack.com/query/latest/docs/framework/react/guides/does-this-replace-client-state
- Better Auth Express/MySQL: https://better-auth.com/docs/integrations/express and https://better-auth.com/docs/adapters/mysql ; Kysely: https://www.kysely.dev/docs/intro ; Zod: https://zod.dev/
- MySQL locking: https://dev.mysql.com/doc/refman/8.4/en/select.html ; PDF.js: https://mozilla.github.io/pdf.js/examples/ ; interact.js: https://interactjs.io/docs/restriction/ and https://interactjs.io/docs/resizable/ ; pdf-lib: https://pdf-lib.js.org/docs/api/classes/pdfdocument and https://github.com/Hopding/pdf-lib/blob/master/README.md
- R2 S3 compatibility: https://developers.cloudflare.com/r2/get-started/s3/ ; Resend idempotency: https://resend.com/changelog/idempotency-keys ; Playwright accessibility: https://playwright.dev/docs/accessibility-testing

Selected primary documentation checked 2026-12-01; full compatibility, maintenance/security audit and feasibility spikes not executed. No exact patch versions, paid plan, provider provisioning or implementation. Owner review TECH-01–11 requested; on approval record ADRs and continue Batch 03 frontend architecture. Provider and security contracts remain subject to subsequent decisions.

### Batch 02 approval — 2026-12-01 IST

Product owner explicitly approved TECH-01–11 for exact DOC-013 v0.2 at `d12d68cdbc5707d5abc4fa2395bb59ecab8827e3`, no requested changes. [ADR-006–016](decisions/ADR-006-016-technology-stack.md) record all selections and original conditions, including conditional pdf-lib/fontkit feasibility, R2 candidate only and AI provider evaluation before G3. No versions installed or accounts provisioned. Earlier review language is checkpoint history. G3 pending.

## 8. Batch 03 — Frontend architecture proposal

See [DOC-014 Frontend Architecture v0.1](FRONTEND_ARCHITECTURE.md) for workspace/folder structure, route and screen mapping, state ownership, API/autosave, component/token/theme architecture, PDF geometry/editor responsibilities and verification. Seven FE decisions proposed; no production code. Next Batch 04 backend and worker architecture after owner review.

## Batch 03 approval and Batch 04 proposal

Owner approved exact DOC-014 v0.1, FE-01–07 without changes, 2026-12-01 IST; [ADR-017–023](decisions/ADR-017-023-frontend-architecture.md). See [DOC-015 Backend and Worker Architecture v0.1](BACKEND_ARCHITECTURE.md) for seven proposed BE decisions. No production code; G3 pending.

## WP-0301 closeout

DOC-015 v0.1 BE-01–07 approved without changes at `f584daa27de92746f58dcabc88f762dbe81f224d`. [ADR-024–030](decisions/ADR-024-030-backend-architecture.md). All four batches approved; conditional feasibility, security, exact contracts and deployment/testing remain open for WP-0302–0305. Begin [DOC-016 logical database model](database/LOGICAL_MODEL.md).

<!-- mudra-graph
[
  {
    "id": "DOC-013",
    "type": "document",
    "title": "High-Level System Architecture",
    "edges": [
      {
        "to": "DOC-007",
        "type": "depends_on"
      },
      {
        "to": "DOC-008",
        "type": "depends_on"
      },
      {
        "to": "DOC-009",
        "type": "depends_on"
      },
      {
        "to": "DOC-010",
        "type": "depends_on"
      },
      {
        "to": "DOC-011",
        "type": "depends_on"
      },
      {
        "to": "DOC-012",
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

### PDF-VAL-01 v0.1 — TECH-07 approved conditional validation

Owner-approved PDF-VAL-01 v0.1 at `9a4f58266fb488eedf70f24f5e9a2d9f2e1025b2` (2026-12-16 IST, 11:40:11 UTC). QPDF 12.4.3 is the conditional independent structure candidate, not a sanitizer or production approval. F-03, STOR-03/07 and MICRO-03/07 remain binding. [ADR-012](decisions/ADR-006-016-technology-stack.md#adr-012).
