# Mudra — High-Level System Architecture

> **Canonical visual references:** [Design system HTML](../../design-reference/design-system.html) · [All 26 screens — revision 02](../../design-reference/index.html). Sole visual authority; the approved product and security rules govern behavior.

- ID: DOC-013
- Work package: WP-0301
- Revision: v0.1
- Approval: Proposed — Batch 01 architecture direction pending owner review
- Execution: In review (Batch 01 only); WP-0301 remains In progress
- Accountable role: Product owner
- Updated: 2026-12-01 (IST)
- Canonical location: docs/03-architecture/HLD.md
- Governing: [PRD](../01-product/PRD.md), [Business rules](../01-product/BUSINESS_RULES.md), [Feature catalog](../01-product/FEATURE_CATALOG.md), [User flows](../02-design/USER_FLOWS_AND_SITEMAP.md), [Wireframes](../02-design/WIREFRAMES.md), [Design system](../02-design/DESIGN_SYSTEM.md), [Master roadmap](../04-planning/MASTER_ROADMAP.md).

## 1. Objective and baseline
Design a small, maintainable, hosted e-signature portfolio application with advanced frontend engineering, not a distributed commercial SaaS. G2 approved exact DOC-012 v0.21 and the HTML visual references with deferred validation; G3 still required before production implementation. All 15 approved features, 26 requirements and 26 screen records remain in scope. React, Node.js, MySQL, self-hosted Better Auth with custom UI, Ant Design under a Mudra component layer are already approved. Resend, Storybook and remaining libraries/vendors are proposals. No version, hosting purchase, API/schema, authentication configuration or new dependency is approved by this draft.

## 2. Batch 01 — System shape (proposed)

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
