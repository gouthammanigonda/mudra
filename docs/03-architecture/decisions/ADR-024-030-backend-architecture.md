# Mudra — Backend architecture decisions

Canonical visual references: [Design system](../../../design-reference/design-system.html) · [All screens](../../../design-reference/index.html).

Owner approved all BE-01–07 without changes, exact [DOC-015 v0.1](../BACKEND_ARCHITECTURE.md) at `f584daa27de92746f58dcabc88f762dbe81f224d`, 2026-12-01 IST. G3 remains pending.

<a id="adr-024"></a>
## ADR-024 — Backend modules

- Revision: v0.1; Approval: Approved; Accountable: Product owner; Updated: 2026-12-01 IST.
- Problem: BE-01, DOC-015 v0.1.
- Decision: Domain modules, explicit composition, API and worker entry points.
- Rationale and consequences: Avoid framework-heavy dependency injection and module-private repository imports.
- Supersession: none.

<a id="adr-025"></a>
## ADR-025 — Request authorization

- Revision: v0.1; Approval: Approved; Accountable: Product owner; Updated: 2026-12-01 IST.
- Problem: BE-02, DOC-015 v0.1.
- Decision: Central action policy, role-specific projections, validation and safe logging.
- Rationale and consequences: Authorization rechecked at action time; Better Auth identity does not grant document access.
- Supersession: none.

<a id="adr-026"></a>
## ADR-026 — Transaction boundaries

- Revision: v0.1; Approval: Approved; Accountable: Product owner; Updated: 2026-12-01 IST.
- Problem: BE-03, DOC-015 v0.1.
- Decision: Short transactions, consistent locks, revisions and atomic domain operations.
- Rationale and consequences: External operations outside long transactions; exact SQL and lock order later.
- Supersession: none.

<a id="adr-027"></a>
## ADR-027 — Durable worker

- Revision: v0.1; Approval: Approved; Accountable: Product owner; Updated: 2026-12-01 IST.
- Problem: BE-04, DOC-015 v0.1.
- Decision: MySQL jobs/outbox, leases, fencing, bounded retry and idempotent logical effects.
- Rationale and consequences: At-least-once delivery; timing and schema pending.
- Supersession: none.

<a id="adr-028"></a>
## ADR-028 — PDF finalization

- Revision: v0.1; Approval: Approved; Accountable: Product owner; Updated: 2026-12-01 IST.
- Problem: BE-05, DOC-015 v0.1.
- Decision: Immutable originals, staged output, independent verification and atomic publication.
- Rationale and consequences: pdf-lib/fontkit remains conditional; no final artifact until durable and verified.
- Supersession: none.

<a id="adr-029"></a>
## ADR-029 — Provider adapters and scheduled jobs

- Revision: v0.1; Approval: Approved; Accountable: Product owner; Updated: 2026-12-01 IST.
- Problem: BE-06, DOC-015 v0.1.
- Decision: Notification and AI adapters, delivery evidence, deduplication, expiry and retention cleanup.
- Rationale and consequences: AI provider evaluation, consent and secure link handling remain pending.
- Supersession: none.

<a id="adr-030"></a>
## ADR-030 — Deployment topology

- Revision: v0.1; Approval: Approved; Accountable: Product owner; Updated: 2026-12-01 IST.
- Problem: BE-07, DOC-015 v0.1.
- Decision: Same-origin SPA/API, private worker/storage, controlled migrations and isolated environments.
- Rationale and consequences: Actual hosting, costs, capacity and security settings pending.
- Supersession: none.

<!-- mudra-graph
[
  {
    "id": "ADR-024",
    "type": "decision",
    "title": "Backend modules",
    "anchor": "adr-024",
    "edges": [
      {
        "to": "DOC-015",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-025",
    "type": "decision",
    "title": "Request authorization",
    "anchor": "adr-025",
    "edges": [
      {
        "to": "DOC-015",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-026",
    "type": "decision",
    "title": "Transaction boundaries",
    "anchor": "adr-026",
    "edges": [
      {
        "to": "DOC-015",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-027",
    "type": "decision",
    "title": "Durable worker",
    "anchor": "adr-027",
    "edges": [
      {
        "to": "DOC-015",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-028",
    "type": "decision",
    "title": "PDF finalization",
    "anchor": "adr-028",
    "edges": [
      {
        "to": "DOC-015",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-029",
    "type": "decision",
    "title": "Provider adapters and scheduled jobs",
    "anchor": "adr-029",
    "edges": [
      {
        "to": "DOC-015",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-030",
    "type": "decision",
    "title": "Deployment topology",
    "anchor": "adr-030",
    "edges": [
      {
        "to": "DOC-015",
        "type": "relates_to"
      }
    ]
  }
]
-->
