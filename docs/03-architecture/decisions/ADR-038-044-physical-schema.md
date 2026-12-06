# Physical schema decisions

[Design system](../../../design-reference/design-system.html) · [Screens](../../../design-reference/index.html)

Owner approved PHY-01–07, exact [DOC-017 v0.1](../database/PHYSICAL_SCHEMA.md) at `e2fedb514c523c1ab95169f4b00f5d03678b8d3a`, 2026-12-01 IST. Timestamp question clarified: DATETIME(3) UTC stores event timestamps; no switch to TIMESTAMP or epoch storage requested. This is interpretation of the question, not additional approval. All original conditional boundaries remain.

<a id="adr-038"></a>
## ADR-038 — PHY-01

Revision v0.1; Approved; owner; 2026-12-01 IST. Decision: UUID CHAR(36), UTC DATETIME(3), explicit collations and safe numeric types. Rationale and consequences: DOC-017; generated auth schema, migration tests and conditional feasibility still required.

<a id="adr-039"></a>
## ADR-039 — PHY-02

Revision v0.1; Approved; owner; 2026-12-01 IST. Decision: Better Auth-managed identity and reviewed generated migrations. Rationale and consequences: DOC-017; generated auth schema, migration tests and conditional feasibility still required.

<a id="adr-040"></a>
## ADR-040 — PHY-03

Revision v0.1; Approved; owner; 2026-12-01 IST. Decision: 25 proposed application tables, composite FKs and bounded JSON. Rationale and consequences: DOC-017; generated auth schema, migration tests and conditional feasibility still required.

<a id="adr-041"></a>
## ADR-041 — PHY-04

Revision v0.1; Approved; owner; 2026-12-01 IST. Decision: Immutable configuration/submissions/artifacts; decimal geometry candidate. Rationale and consequences: DOC-017; generated auth schema, migration tests and conditional feasibility still required.

<a id="adr-042"></a>
## ADR-042 — PHY-05

Revision v0.1; Approved; owner; 2026-12-01 IST. Decision: Durable jobs, grants, notifications, activity and idempotency. Rationale and consequences: DOC-017; generated auth schema, migration tests and conditional feasibility still required.

<a id="adr-043"></a>
## ADR-043 — PHY-06

Revision v0.1; Approved; owner; 2026-12-01 IST. Decision: Measured indexes, RESTRICT and reference-safe cleanup. Rationale and consequences: DOC-017; generated auth schema, migration tests and conditional feasibility still required.

<a id="adr-044"></a>
## ADR-044 — PHY-07

Revision v0.1; Approved; owner; 2026-12-01 IST. Decision: Controlled migrations and real MySQL integration testing. Rationale and consequences: DOC-017; generated auth schema, migration tests and conditional feasibility still required.

<!-- mudra-graph
[
  {
    "id": "ADR-038",
    "type": "decision",
    "title": "UUID CHAR(36), UTC DATETIME(3), explicit collations and safe numeric types",
    "anchor": "adr-038",
    "edges": [
      {
        "to": "DOC-017",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-039",
    "type": "decision",
    "title": "Better Auth-managed identity and reviewed generated migrations",
    "anchor": "adr-039",
    "edges": [
      {
        "to": "DOC-017",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-040",
    "type": "decision",
    "title": "25 proposed application tables, composite FKs and bounded JSON",
    "anchor": "adr-040",
    "edges": [
      {
        "to": "DOC-017",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-041",
    "type": "decision",
    "title": "Immutable configuration/submissions/artifacts; decimal geometry candidate",
    "anchor": "adr-041",
    "edges": [
      {
        "to": "DOC-017",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-042",
    "type": "decision",
    "title": "Durable jobs, grants, notifications, activity and idempotency",
    "anchor": "adr-042",
    "edges": [
      {
        "to": "DOC-017",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-043",
    "type": "decision",
    "title": "Measured indexes, RESTRICT and reference-safe cleanup",
    "anchor": "adr-043",
    "edges": [
      {
        "to": "DOC-017",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-044",
    "type": "decision",
    "title": "Controlled migrations and real MySQL integration testing",
    "anchor": "adr-044",
    "edges": [
      {
        "to": "DOC-017",
        "type": "relates_to"
      }
    ]
  }
]
-->
