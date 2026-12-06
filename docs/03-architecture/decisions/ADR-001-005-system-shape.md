# Mudra — System shape decisions

> Canonical visual references: [Design system HTML](../../../design-reference/design-system.html) · [All screens revision 02](../../../design-reference/index.html).

WP-0301 Batch 01. Approved by product owner 2026-12-01 IST, exact [DOC-013 v0.1](../HLD.md) at commit `c7f373b31686c1998f47d257e4cbb3921b80c740`, with the five explicit HLD selections. These ADRs record the decisions, not approval of detailed contracts or technologies. G3 pending.

<a id="adr-001"></a>
## ADR-001 — Modular monolith + worker

- Revision: v0.1; Approval: Approved; Accountable role: Product owner; Updated: 2026-12-01 IST.
- Problem: HLD-01 system-shape selection in DOC-013 v0.1.
- Options considered: Modular monolith + worker; Single synchronous process; microservices.
- Decision: Modular monolith + worker.
- Rationale: One domain codebase with independent API and worker runtime roles; simpler deployment than microservices; heavy processing off request path.
- Consequences: Worker claims, retry, leases, idempotency and recovery must be designed.
- Supersession: none.

<a id="adr-002"></a>
## ADR-002 — MySQL-backed durable jobs

- Revision: v0.1; Approval: Approved; Accountable role: Product owner; Updated: 2026-12-01 IST.
- Problem: HLD-02 system-shape selection in DOC-013 v0.1.
- Options considered: MySQL-backed durable jobs; Separate Redis or queue service.
- Decision: MySQL-backed durable jobs.
- Rationale: Transactional domain changes and durable work records in one database; avoids broker infrastructure initially.
- Consequences: At-least-once processing, job lease fencing, contention and cleanup need verification; no exactly-once claim.
- Supersession: none.

<a id="adr-003"></a>
## ADR-003 — Private object storage

- Revision: v0.1; Approval: Approved; Accountable role: Product owner; Updated: 2026-12-01 IST.
- Problem: HLD-03 system-shape selection in DOC-013 v0.1.
- Options considered: Private object storage; Local filesystem; MySQL binary storage.
- Decision: Private object storage.
- Rationale: Keep original/final PDFs and uploaded marks in private object storage; MySQL holds metadata and domain records.
- Consequences: Provider, encryption, access grants, revocation, staged artifact reconciliation and retention need design.
- Supersession: none.

<a id="adr-004"></a>
## ADR-004 — Single repository + same public origin

- Revision: v0.1; Approval: Approved; Accountable role: Product owner; Updated: 2026-12-01 IST.
- Problem: HLD-04 system-shape selection in DOC-013 v0.1.
- Options considered: Single repository + same public origin; Separate public origins; separate repositories.
- Decision: Single repository + same public origin.
- Rationale: One repo with web/API/worker roles; static SPA and proxied API under one HTTPS origin.
- Consequences: Hosting topology and secure cookie/CSRF/OAuth settings remain deferred; worker is not public.
- Supersession: none.

<a id="adr-005"></a>
## ADR-005 — Feature-oriented frontend + domain-oriented backend

- Revision: v0.1; Approval: Approved; Accountable role: Product owner; Updated: 2026-12-01 IST.
- Problem: HLD-05 system-shape selection in DOC-013 v0.1.
- Options considered: Feature-oriented frontend + domain-oriented backend; Traditional layer-based architecture.
- Decision: Feature-oriented frontend + domain-oriented backend.
- Rationale: Feature boundaries in React and domain boundaries in Node.js, with shared design system, explicit adapters and centralized access policies.
- Consequences: Module interfaces, dependency rules and transaction orchestration need detailed design.
- Supersession: none.

<!-- mudra-graph
[
  {
    "id": "ADR-001",
    "type": "decision",
    "title": "Modular monolith + worker",
    "anchor": "adr-001",
    "edges": [
      {
        "to": "DOC-013",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-002",
    "type": "decision",
    "title": "MySQL-backed durable jobs",
    "anchor": "adr-002",
    "edges": [
      {
        "to": "DOC-013",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-003",
    "type": "decision",
    "title": "Private object storage",
    "anchor": "adr-003",
    "edges": [
      {
        "to": "DOC-013",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-004",
    "type": "decision",
    "title": "Single repository + same public origin",
    "anchor": "adr-004",
    "edges": [
      {
        "to": "DOC-013",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-005",
    "type": "decision",
    "title": "Feature-oriented frontend + domain-oriented backend",
    "anchor": "adr-005",
    "edges": [
      {
        "to": "DOC-013",
        "type": "relates_to"
      }
    ]
  }
]
-->
