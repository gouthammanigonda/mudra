# Mudra — Technology decisions

> Canonical visual references: [Design system HTML](../../../design-reference/design-system.html) · [All screens revision 02](../../../design-reference/index.html).

WP-0301 Batch 02; owner approved TECH-01–11 with no requested changes, exact [DOC-013 v0.2](../HLD.md) at commit `d12d68cdbc5707d5abc4fa2395bb59ecab8827e3`, 2026-12-01 IST. Existing system-shape ADRs remain binding. Approval is for the proposed stack and its explicitly conditional selections, not vendor provisioning, exact package versions, production implementation or G3.

<a id="adr-006"></a>
## ADR-006 — Language, runtime and workspace

- Revision: v0.1; Approval: Approved; Accountable: Product owner; Updated: 2026-12-01 IST.
- Problem: TECH-01 selection in DOC-013 v0.2.
- Options: TypeScript strict, Node.js 24 LTS, pnpm workspaces, Vite and React; alternatives: JavaScript; Next.js.
- Decision: TypeScript strict, Node.js 24 LTS, pnpm workspaces, Vite and React.
- Rationale: Readable typed SPA and shared code with one lockfile
- Consequences: Pin supported compatible releases; no version installation yet.
- Supersession: none.

<a id="adr-007"></a>
## ADR-007 — Frontend state and routing

- Revision: v0.1; Approval: Approved; Accountable: Product owner; Updated: 2026-12-01 IST.
- Problem: TECH-02 selection in DOC-013 v0.2.
- Options: React Router declarative mode, TanStack React Query, Zustand, native fetch wrapper; alternatives: Redux Toolkit/RTK Query; Axios.
- Decision: React Router declarative mode, TanStack React Query, Zustand, native fetch wrapper.
- Rationale: Separate server cache and local interaction state; avoid duplicate caches
- Consequences: Define query keys, cache invalidation, session scope and fetch/error boundaries.
- Supersession: none.

<a id="adr-008"></a>
## ADR-008 — Design system

- Revision: v0.1; Approval: Approved; Accountable: Product owner; Updated: 2026-12-01 IST.
- Problem: TECH-03 selection in DOC-013 v0.2.
- Options: Ant Design + Mudra wrappers, SCSS modules, CSS custom properties, Storybook React/Vite; alternatives: Raw Ant Design; separate CSS framework.
- Decision: Ant Design + Mudra wrappers, SCSS modules, CSS custom properties, Storybook React/Vite.
- Rationale: Preserve approved visual references and reusable accessible controls
- Consequences: Verify actual Ant Design adapter/portal styling, token validation, font assets and showcase access.
- Supersession: none.

<a id="adr-009"></a>
## ADR-009 — Backend API

- Revision: v0.1; Approval: Approved; Accountable: Product owner; Updated: 2026-12-01 IST.
- Problem: TECH-04 selection in DOC-013 v0.2.
- Options: Express 5, Zod, REST JSON, OpenAPI documentation, Pino; alternatives: NestJS; Fastify.
- Decision: Express 5, Zod, REST JSON, OpenAPI documentation, Pino.
- Rationale: Thin transport and explicit domain services
- Consequences: Contract/error/security design and sensitive-log redaction remain open.
- Supersession: none.

<a id="adr-010"></a>
## ADR-010 — Database access

- Revision: v0.1; Approval: Approved; Accountable: Product owner; Updated: 2026-12-01 IST.
- Problem: TECH-05 selection in DOC-013 v0.2.
- Options: MySQL 8.4 LTS/InnoDB, mysql2, Kysely and reviewed migrations; Better Auth built-in MySQL integration; alternatives: Prisma; Drizzle; raw SQL alone.
- Decision: MySQL 8.4 LTS/InnoDB, mysql2, Kysely and reviewed migrations; Better Auth built-in MySQL integration.
- Rationale: SQL-like queries and explicit transactions/locks
- Consequences: Unified auth/domain migration workflow and integration compatibility required.
- Supersession: none.

<a id="adr-011"></a>
## ADR-011 — PDF editing

- Revision: v0.1; Approval: Approved; Accountable: Product owner; Updated: 2026-12-01 IST.
- Problem: TECH-06 selection in DOC-013 v0.2.
- Options: PDF.js (pdfjs-dist), custom React overlays, interact.js, signature_pad; alternatives: React-PDF wrapper; dnd-kit; full custom gesture code.
- Decision: PDF.js (pdfjs-dist), custom React overlays, interact.js, signature_pad.
- Rationale: Independent rendering, gestures and domain geometry
- Consequences: Verify worker setup, cross-page movement, keyboard alternatives and canvas/rotation fixtures.
- Supersession: none.

<a id="adr-012"></a>
## ADR-012 — Conditional PDF finalization

- Revision: v0.1; Approval: Approved (conditional feasibility); Accountable: Product owner; Updated: 2026-12-01 IST.
- Problem: TECH-07 selection in DOC-013 v0.2.
- Options: pdf-lib + @pdf-lib/fontkit, Node crypto SHA-256, independent parser/render validation; conditional on feasibility; alternatives: Commercial SDK; native PDF tooling.
- Decision: pdf-lib + @pdf-lib/fontkit, Node crypto SHA-256, independent parser/render validation; conditional on feasibility.
- Rationale: Lightweight candidate with explicit acceptance gates
- Consequences: Do not finalize engine choice until rotated/cropped pages, form/annotation preservation, glyphs, safety and output fidelity pass. No sanitization or encryption bypass claim.
- Supersession: none.

<a id="adr-013"></a>
## ADR-013 — External services

- Revision: v0.1; Approval: Approved; Accountable: Product owner; Updated: 2026-12-01 IST.
- Problem: TECH-08 selection in DOC-013 v0.2.
- Options: Private S3-compatible adapter using AWS SDK v3; R2 candidate; Resend transactional email adapter; alternatives: AWS S3; SES; Postmark.
- Decision: Private S3-compatible adapter using AWS SDK v3; R2 candidate; Resend transactional email adapter.
- Rationale: Replaceable storage and email integrations
- Consequences: R2 provider, region, costs and hosting not final. Resend delivery evidence, webhook verification and durable deduplication required. No provisioning or direct signed URL policy approved.
- Supersession: none.

<a id="adr-014"></a>
## ADR-014 — Durable jobs

- Revision: v0.1; Approval: Approved; Accountable: Product owner; Updated: 2026-12-01 IST.
- Problem: TECH-09 selection in DOC-013 v0.2.
- Options: MySQL job/outbox; short indexed claims, SKIP LOCKED candidate, lease/fencing and retry; no Redis/BullMQ; alternatives: External broker.
- Decision: MySQL job/outbox; short indexed claims, SKIP LOCKED candidate, lease/fencing and retry; no Redis/BullMQ.
- Rationale: Atomic domain and job records, aligns with ADR-002
- Consequences: At-least-once processing; claim strategy and fencing/recovery tests pending.
- Supersession: none.

<a id="adr-015"></a>
## ADR-015 — Testing and engineering

- Revision: v0.1; Approval: Approved; Accountable: Product owner; Updated: 2026-12-01 IST.
- Problem: TECH-10 selection in DOC-013 v0.2.
- Options: Vitest, React Testing Library, Playwright + axe, real MySQL integration tests, ESLint/Prettier, GitHub Actions, Docker Compose; alternatives: Jest; Cypress; additional orchestration.
- Decision: Vitest, React Testing Library, Playwright + axe, real MySQL integration tests, ESLint/Prettier, GitHub Actions, Docker Compose.
- Rationale: Small cohesive testing and local-development toolchain
- Consequences: Manual accessibility and PDF checks remain required; CI and release strategy pending.
- Supersession: none.

<a id="adr-016"></a>
## ADR-016 — AI suggestions

- Revision: v0.1; Approval: Approved; Accountable: Product owner; Updated: 2026-12-01 IST.
- Problem: TECH-11 selection in DOC-013 v0.2.
- Options: Provider-independent adapter; deterministic text/layout extraction where suitable; external provider evaluation before G3; alternatives: Direct vendor coupling.
- Decision: Provider-independent adapter; deterministic text/layout extraction where suitable; external provider evaluation before G3.
- Rationale: Preserve opt-in feature while limiting privacy/cost exposure
- Consequences: No provider, API key or external data transmission approved; evaluate synthetic fixtures, consent, accuracy, failure, cost.
- Supersession: none.

<!-- mudra-graph
[
  {
    "id": "ADR-006",
    "type": "decision",
    "title": "Language, runtime and workspace",
    "anchor": "adr-006",
    "edges": [
      {
        "to": "DOC-013",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-007",
    "type": "decision",
    "title": "Frontend state and routing",
    "anchor": "adr-007",
    "edges": [
      {
        "to": "DOC-013",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-008",
    "type": "decision",
    "title": "Design system",
    "anchor": "adr-008",
    "edges": [
      {
        "to": "DOC-013",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-009",
    "type": "decision",
    "title": "Backend API",
    "anchor": "adr-009",
    "edges": [
      {
        "to": "DOC-013",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-010",
    "type": "decision",
    "title": "Database access",
    "anchor": "adr-010",
    "edges": [
      {
        "to": "DOC-013",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-011",
    "type": "decision",
    "title": "PDF editing",
    "anchor": "adr-011",
    "edges": [
      {
        "to": "DOC-013",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-012",
    "type": "decision",
    "title": "Conditional PDF finalization",
    "anchor": "adr-012",
    "edges": [
      {
        "to": "DOC-023",
        "type": "relates_to"
      },
      {
        "to": "REQ-004",
        "type": "relates_to"
      },
      {
        "to": "DOC-013",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-013",
    "type": "decision",
    "title": "External services",
    "anchor": "adr-013",
    "edges": [
      {
        "to": "DOC-013",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-014",
    "type": "decision",
    "title": "Durable jobs",
    "anchor": "adr-014",
    "edges": [
      {
        "to": "DOC-013",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-015",
    "type": "decision",
    "title": "Testing and engineering",
    "anchor": "adr-015",
    "edges": [
      {
        "to": "DOC-013",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-016",
    "type": "decision",
    "title": "AI suggestions",
    "anchor": "adr-016",
    "edges": [
      {
        "to": "DOC-013",
        "type": "relates_to"
      }
    ]
  }
]
-->

### PDF-VAL-01 v0.1 — ADR-012 / TECH-07 amendment

Owner explicitly approved PDF-VAL-01 v0.1 on 2026-12-16 IST (11:40:11 UTC), exactly at `9a4f58266fb488eedf70f24f5e9a2d9f2e1025b2`. QPDF 12.4.3 is the conditional independent structural validation candidate; retain separate encryption/content and geometry gates, immutable original bytes, pinned provenance, security review, isolated non-root/no-network execution, shared admission and measured resource acceptance. No production installation or exact operational budget approval. P0 authority/migration prerequisites unchanged.
TECH-08 reference in proposal corrected to TECH-07, no decision change. [Evidence](../../04-planning/WP_0403_PDF_PARSER_PROBE.md).

## STOR-SDK-01 v0.1 — approved conditional implementation

Owner explicitly approved STOR-SDK-01 v0.1 on 2026-12-16 IST (14:43:22 UTC, conversation), exactly at `35e13e4076975452726bb91a65a73d089220b12f`. Authorizes pinned `@aws-sdk/client-s3` 3.1191.0 in the server workspace and development adapter verification only. Conditional create-once, known-length streams, independent stored-byte SHA-256, safe uncertainty/cancellation and all existing provider, security, shared authority and release conditions remain binding. No R2 provisioning, production activation, exact operational budget, public API/schema change or paid resource approved.

### MULTIPART-01 v0.1 — ADR-009 amendment approved

Owner approved exact revision `621c7011c23ee987fc40f3ab90845d00428e6185` on 2026-12-17 IST: pinned @fastify/busboy 3.2.7 for controlled streaming multipart implementation, independent of Express framework. [Exact scope and acceptance](../../04-planning/WP_0403_PDF_INGRESS.md#multipart-01-v01--exact-owner-approval). No public upload activation or additional production resource approval.
