# Mudra — Backend and Worker Architecture

> Canonical visual references: [Design system HTML](../../design-reference/design-system.html) · [All 26 screens — revision 02](../../design-reference/index.html). Product rules govern behavior; the HTML governs appearance.

- ID: DOC-015
- Work package: WP-0301 Batch 04
- Revision: v0.1
- Approval: Approved — exact v0.1, product owner, 2026-12-01 IST
- Execution: Done (architecture direction only)
- Accountable: Product owner
- Updated: 2026-12-01 IST
- Canonical location: docs/03-architecture/BACKEND_ARCHITECTURE.md
- Governing: [HLD](HLD.md), [Frontend architecture](FRONTEND_ARCHITECTURE.md), [Business rules](../01-product/BUSINESS_RULES.md), [PRD](../01-product/PRD.md), [system ADRs](decisions/ADR-001-005-system-shape.md), [technology ADRs](decisions/ADR-006-016-technology-stack.md), [frontend ADRs](decisions/ADR-017-023-frontend-architecture.md).

## 1. Runtime and folder architecture

One Node.js TypeScript backend codebase, two independent runtime entry points; web SPA served under the same HTTPS origin as the API. Express handles HTTP, not PDF finalization. Worker has no public endpoint. MySQL 8.4/InnoDB and private S3-compatible storage shared; provider R2 is still a candidate. Better Auth self-hosted for registered account identity; document/guest access is a separate domain policy. No Redis, Kafka, Kubernetes or microservices. No provider provisioning, package installation or production code before G3.

```text
apps/server/
  src/
    entrypoints/
      api.ts
      worker.ts
    app/
      createApp.ts
      composeDependencies.ts
      config.ts
    modules/
      identity/
      access/
      documents/
      signing/
      finalization/
      notifications/
      activity/
      themes/
      ai-suggestions/
    infrastructure/
      database/
      storage/
      email/
      pdf/
      jobs/
      logging/
    shared/
      errors/
      http/
      validation/
    worker/
      runner.ts
      handlers/
  migrations/
  tests/integration/
packages/
  contracts/
  design-tokens/
  pdf-geometry/
```

Typical module: routes/controller, service/use-case, repository, model/policy and tests when needed. Avoid mandatory files for trivial modules, generic base repositories and framework-heavy dependency injection. Explicit composition at entrypoint; HTTP adapters invoke use cases; domain rules are pure where practical; application services orchestrate transactions; repositories take explicit transaction context. Infrastructure adapters implement narrow ports for storage, provider, time, jobs and PDF processing. No module reaches into another module's repository internals; cross-domain operations use explicit public interfaces and one shared transaction. No external network or PDF CPU work inside a long database transaction. Shared packages contain safe types, validation and math, not secrets, database access or server-only authorization. Validate configuration at startup and keep separate API/worker responsibilities with common versioned migrations.

## 2. Request lifecycle and policy enforcement

```mermaid
flowchart TD
  R[HTTPS request] --> M[Request context / rate and size guards]
  M --> I[Resolve registered or guest actor]
  I --> V[Validate input with Zod]
  V --> C[Thin controller]
  C --> S[Application service]
  S --> P[Document action policy]
  P --> T[Short transaction and repository]
  T --> D[(MySQL)]
  S --> O[Private storage adapter when required]
  T --> E[Authorized response projection]
```

Authentication endpoint exceptions, upload streaming boundaries, webhook raw-body verification and middleware ordering must be explicitly designed for each route in WP-0302/0303. Better Auth session establishes registered identity only; guest grants resolve assigned document, recipient, role, expiry and allowed action, never an owner session. Server policy denies by default and checks verified account matching, role, resource ownership, document state and time at point of action. Mutations recheck under transactional lock; response projection explicitly allowlists visible fields by context. Owner-as-signer uses separate signing permission; no other signer values before Completed. Viewer gets original read representation only, no editable fields or unfinished download. Revocation, cache policy, token exchange and CSRF/OAuth design pending WP-0303. Do not leak existence through cross-account errors. Zod rejects unknown/malformed unsafe inputs; typed error taxonomy and REST/OpenAPI contracts deferred. Correlation IDs, structured Pino logs with redaction; no raw PDF content, raw marks, passwords, bearer/link tokens or signing values. Record safe activity events in same transaction for committed domain operations. Rate limiting, resource ceilings, upload handling and public demo restrictions detailed later.

## 3. Transaction and lifecycle boundaries

| Operation | Transactional work | External work / compensation |
|---|---|---|
| Upload | Reserve bytes/file count, check current draft/access; after safe parse finalize accepted metadata and page count under lock; release reservation on failure | Stream to private quarantine/staging; validate format, safe parse, page count and actual size; cleanup abandoned objects. Concurrent uploads cannot exceed 25,000,000 bytes, 10 files, 50 pages. |
| Draft save | Check owner/draft and expected revision, validate references and fields, persist next revision and safe event | No PDF mutation; stale revision rejected, no last-write-wins |
| Activate | Revalidate exact saved revision, complete uploads, recipient/field/title rules (manual overlap advisory only; CR-001); freeze configuration, set Awaiting signatures, create invitation records and durable jobs | Worker delivers emails; failure does not roll back activation. Self-only Step 4 no self-invitation. |
| Signer autosave | Check assigned fields, access, active state/deadline, expected revision and not submitted; persist own values only | No other recipient values in response |
| Submit | Lock document then relevant recipient; check current time/state, immutable configuration and latest values; validate and lock once; record event; update progress; last required signer sets Finalizing and durable job atomically | Return confirmed status after commit; worker finalizes. Viewers excluded. Identical duplicate returns existing success, conflicting repeat rejected. |
| Cancel / expire | Compete with submit on same locked document state; first eligible committed transition wins, strictly before deadline for submit. Revoke unfinished access; queue cancellation notifications when required | No cancellation or expiry after Finalizing; expiry guard checked on request even if sweeper delayed |
| Retry / publish | Guard generation, current lease fence, retention, state and unique artifact pointer; atomic Completed + activity + completion notifications only after verified durable object | Stage immutable attempt artifact, verify before publish; orphan cleanup/reconcile after crash |
| Theme save/apply | Validate owner, expected version, allowlist, derived contrast, custom limit/name; active edits atomic; no stale overwrite | Shared pure token engine; no arbitrary CSS or PDF mutation |
| Duplicate / purge | New IDs and independent original retention, safe object-reference accounting; tombstone or purge fence prevents later publish | Private object deletion/reconciliation, notice and backups per WP-0303 |

Lock ordering proposal: document -> recipient/config -> related job/event records; maintain consistent order across API and worker. Claim transaction must finish before domain work to avoid lock inversion. Guard state and version again immediately before each consequential commit; deadlock retry only when safe and bounded, operation deduplication when outcome uncertain. Exact indexes, SQL, isolation, revision columns, constraints, time source and idempotency contract in WP-0302. DB time in UTC candidate for authoritative state/deadline; never client time. Retention as approved: draft 30 days inactivity; terminal/failed 90 days; failure retry does not reset original failed retention; recovery starts completion retention. Archive independent visibility flag. No return from terminal state to active.

```mermaid
flowchart LR
  D[Draft] --> A[Awaiting signatures]
  A --> P[Partially signed]
  A --> F[Finalizing]
  P --> F
  A --> C[Cancelled]
  P --> C
  A --> E[Expired]
  P --> E
  F --> X[Finalization failed]
  X --> F
  F --> K[Completed]
```

Diagram is lifecycle only; retry/failure and archive/retention guards above apply. No UI-driven direct status assignment; service transitions enforce invariants.

## 4. Durable worker and outbox

Use MySQL-backed job/outbox records written with corresponding domain mutation. Logical jobs: invitation, cancellation and completion emails; finalization; expiry sweep; retention notice and cleanup; abandoned upload/object reconciliation; AI suggestions if external work requires background execution. No automatic reminder feature. Small indexed poller, bounded concurrency by job type (CPU/memory-heavy PDF processing separated from email), short claim transaction using SKIP LOCKED candidate, lease expiry/heartbeat, monotonic fencing generation, attempt count, next run time, stable logical dedupe key and safe terminal error classification. Exact schema and SQL pending. Claim -> commit -> work outside transaction -> fence-checked outcome transaction. Lost lease means no publish/ack; recover eligible expired leases, reconcile outcome. Stale worker cannot overwrite newer generation. No exactly-once claim: design for at-least-once jobs and idempotent domain effects; providers may have bounded idempotency windows or uncertain responses. Avoid infinite retries. Graceful shutdown stops claims, drains or yields leases; process crash recoverable.

```mermaid
flowchart LR
  A[Domain transaction] --> B[(Durable job)]
  B --> C[Claim + lease + fence]
  C --> D[Process outside transaction]
  D --> E{Outcome}
  E -->|Success and fence valid| F[Commit result]
  E -->|Retryable| G[Backoff]
  G --> B
  E -->|Exhausted or permanent| H[Record failure / recovery]
```

Finalization initial attempt + two automatic retries (three total), proposed delays 30s and 120s with bounded jitter only as candidate subject to detailed job policy; permanent unsafe input should fail safely without pretending recovery occurred, reconcile retry accounting with REQ-019. Owner retry after exhausted failure only, 60s cooldown and max 5 per rolling 24h, no new signer submissions. Lease duration, heartbeat, backoff, polling, concurrency, timeouts and dead-letter handling must be specified/tested before G3; no measured capacity yet. Email delivery separate queued/provider accepted/delivered/failed/unknown states; verified webhook dedupe and out-of-order events; do not report delivered solely on API acceptance. Provider retries and logical notification dedupe; resend atomically revokes earlier link and derived sessions, keeps progress and deadline, same approved 60s/5 per rolling 24h limits. Durable email payload containing sensitive link material requires encrypted restricted storage or safe generation/reconciliation design in WP-0303; never store raw tokens in logs, generic job metadata or activity. External AI only after consent and provider evaluation; send minimum authorized data, reject stale/invalid results, no values or recipient assignment. Cancellation best effort for external processing; no application of stale suggestions.

## 5. PDF finalization and storage consistency

Original PDFs immutable after activation; draft reorder/removal separate metadata. Freeze versioned manifest of page order, stable page IDs, geometry, assigned fields and immutable accepted values/marks. Worker reads original objects and values with service privileges restricted to work scope, generates separate temporary attempt artifact using conditional pdf-lib/fontkit candidate and shared geometry. Never mutate original or overwrite canonical final in place. Independent parser/render checks: readable PDF, page count/order, media/crop boxes, rotation/user units, correct position/orientation and glyphs/ink, all submitted values, optional blanks omitted, no Mudra placeholders, preserved original visible content, approved handling of existing forms/annotations and active content. SHA-256 checksum verifies stored byte integrity only; not cryptographic digital signature. Reject corrupt/encrypted/unsafe inputs; pdf-lib not sanitization engine. No public or recipient access to staged objects. Verify storage bytes/metadata and existence before atomic publication pointer; fence and retention checks inside publish transaction. Only Completed and authorized final download route exposes canonical object. Unique logical artifact and completion event, deduped notification jobs. Crash after staging before publish -> reconcile or clean orphan; after commit before ack -> find already-published result, no second artifact/notification. Purge/duplicate reference accounting and revocation must not break other retained drafts. Exact S3 key names, checksums, versioning/encryption, scoped grants, scanning/isolation and cleanup in WP-0302/0303.

Feasibility gate before G3: synthetic fixtures normal/rotated/cropped/mixed-size pages, forms/annotations, multiple PDFs, all eight fields, Unicode and three mark fonts, PNG/JPEG transparency, malformed/encrypted/unsafe input, 50 pages/25 MB, independent visual verification. If candidate fails, reopen ADR-012 and propose supported alternative; no scope reduction or test weakening. No feasibility run performed here.

## 6. Deployment topology and operations

```mermaid
flowchart TD
  B[Browser] --> H[Single HTTPS public origin]
  H --> W[Static React assets]
  H --> A[Express API]
  A --> D[(Private MySQL)]
  A --> S[(Private object storage)]
  J[Private Node worker] --> D
  J --> S
  J --> M[Email provider]
  A --> I[Optional AI adapter]
```

One repo, separate deployable API and worker processes from same versioned server build; static assets behind same-origin routing. Local Docker Compose for MySQL and compatible development adapters; local fake email/AI only for explicit development/testing, not claim of real delivery. Separate dev/test/staging/production configuration and data; no production credentials in Git or frontend bundles. Apply reviewed migrations once in controlled release step, not concurrent API startup; compatible deploy/rollback plan in WP-0304. Health/readiness and worker heartbeat, queue age/depth, job failure, latency, storage integrity and safe structured logs; no personal data or secrets in metrics. Backup/restore, encryption, retention/cleanup, least-privilege credentials, traffic/resource limits and cost caps are mandatory planning items. Actual hosting vendor, capacity, pricing, monitoring thresholds, domain and provisioning not selected. No paid service authorized.

## 7. Verification and remaining contracts

- Integration against actual MySQL: rollback of activation + job, concurrent upload reservation, stale drafts, last-signer/cancel/expiry races, duplicate submit, lease recovery/fencing and publish/purge races, theme atomicity; no mocked-only transactional guarantees.
- Worker tests: crash before/after object upload or DB commit, duplicate/expired lease, retry exhaustion and owner retry cap, email response lost and webhook ordering, storage failure and cleanup.
- Access tests: owner/signer/viewer/unrelated/guest matrix; revoked/replaced links, stale session, forbidden values and final access, authorization before list/count pagination.
- PDF fixtures and security/visual checks per section 5; no actual execution yet.
- WP-0302 defines schema, state transitions, API contracts, canonical coordinates, idempotency and job schema; WP-0303 defines security/access/storage, provider selection and threat model; WP-0304 defines tests/hosting/rollback; WP-0305 consolidated G3. AI provider evaluation and PDF feasibility before G3. All 26 REQs and deferred design checks stay in scope.

## 8. Batch 04 decision request

| ID | Proposed decision |
|---|---|
| BE-01 | Domain-oriented server modules, explicit dependency composition and separate API/worker entry points; thin controllers, services, repositories with shared transaction context. |
| BE-02 | Central per-resource action policy and role-specific projections; validated REST input, safe errors/logging and transactional activity. |
| BE-03 | Short transactions and consistent locks/version guards for draft, activation, submission, cancellation, expiry, theme, purge; no external calls inside domain transactions. |
| BE-04 | Durable MySQL jobs/outbox with claim leases/fencing, bounded retries, recovery and idempotent logical effects; exact timings and schema later. |
| BE-05 | Immutable inputs, staged verified final artifact, fence-checked atomic publish and recovery; pdf-lib/fontkit conditional feasibility. |
| BE-06 | Separate notification and AI adapters with delivery evidence, revocation, dedupe, explicit consent and provider evaluation; retention/cleanup scheduled jobs. |
| BE-07 | Same-origin SPA/API and private worker/storage topology, controlled migrations, isolated environments and operational checks; hosting/cost/security contracts later. |

Approval authorizes backend architecture direction only. Proposed retry delays and claim parameters are not final contracts. On approval record ADRs and WP-0301 closeout, then begin WP-0302 data and API contracts; G3 still pending. No production implementation.

## Batch 04 approval

Owner approved BE-01–07 without changes, exact v0.1 at `f584daa27de92746f58dcabc88f762dbe81f224d`, 2026-12-01 IST. [ADR-024–030](decisions/ADR-024-030-backend-architecture.md) recorded. Detailed contracts and conditional feasibility remain pending.

## CR-001 — Owner-approved overlap amendment (2026-12-06 IST)
Do not reject otherwise-valid activation for manual overlap; preserve authorization, frozen revisions, required marks and bounds. Finalizer renders every submitted value in stable order from immutable configuration, independent of submission or retry order; verify representative overlaps and unchanged original pages before publication.


## Delegated Micro backend resource supplement — 2026-12-11 IST
[Micro resource and portability direction](DEPLOYMENT_STRATEGY.md#micro-resource-portability) (MICRO-02–07): bounded streams and staging, shared admission for one expensive operation initially, isolated parsing/finalization, bounded DB pools and memory, portable deployment profiles and measured resource acceptance. Engineering lead may resolve routine resource tuning within approved contracts. Preserve security, durability, job fencing, authorization and data integrity. Exact thresholds and implementation evidence pending; no scope or schema changes implied.

<!-- mudra-graph
[
  {
    "id": "DOC-015",
    "type": "document",
    "title": "Backend and Worker Architecture",
    "edges": [
      {
        "to": "DOC-013",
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
        "to": "DOC-009",
        "type": "depends_on"
      },
      {
        "to": "ADR-001",
        "type": "depends_on"
      },
      {
        "to": "ADR-002",
        "type": "depends_on"
      },
      {
        "to": "ADR-003",
        "type": "depends_on"
      },
      {
        "to": "ADR-004",
        "type": "depends_on"
      },
      {
        "to": "ADR-009",
        "type": "depends_on"
      },
      {
        "to": "ADR-010",
        "type": "depends_on"
      },
      {
        "to": "ADR-012",
        "type": "depends_on"
      },
      {
        "to": "ADR-013",
        "type": "depends_on"
      },
      {
        "to": "ADR-014",
        "type": "depends_on"
      },
      {
        "to": "ADR-016",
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
