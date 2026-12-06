# Security reconciliation decisions

Delegated technical decisions by engineering lead under owner instruction of 2026-12-06 IST: complete technical design until G3 without intermediate approval. Not individually reviewed by owner. Basis: [DOC-025 v0.1](../security/SECURITY_CONSOLIDATION.md) at `2aa3de1a63dc5423d96b48f0b618e9843a5da011`. No product scope change, paid resources or production implementation. G3 remains owner-only.

<a id="adr-089"></a>
## ADR-089 — REC-01

Accepted under delegated authority, 2026-12-06 IST. Restricted encrypted delivery secrets and guest activity. Alternatives, rationale, constraints and verification: DOC-025 REC-01. Conditional feasibility remains open.

<a id="adr-090"></a>
## ADR-090 — REC-02

Accepted under delegated authority, 2026-12-06 IST. Persistent MySQL abuse counters and independently recoverable purge ledger. Alternatives, rationale, constraints and verification: DOC-025 REC-02. Conditional feasibility remains open.

<a id="adr-091"></a>
## ADR-091 — REC-03

Accepted under delegated authority, 2026-12-06 IST. Guest logout, explicit recipient context and CSRF. Alternatives, rationale, constraints and verification: DOC-025 REC-03. Conditional feasibility remains open.

<a id="adr-092"></a>
## ADR-092 — REC-04

Accepted under delegated authority, 2026-12-06 IST. Owner-only details, protected delivery and synthetic-data encryption boundary. Alternatives, rationale, constraints and verification: DOC-025 REC-04. Conditional feasibility remains open.

<a id="adr-093"></a>
## ADR-093 — REC-05

Accepted under delegated authority, 2026-12-06 IST. Security direction closeout and verification obligations. Alternatives, rationale, constraints and verification: DOC-025 REC-05. Conditional feasibility remains open.

<!-- mudra-graph
[
  {
    "id": "ADR-089",
    "type": "decision",
    "title": "Restricted encrypted delivery secrets and guest activity",
    "anchor": "adr-089",
    "edges": [
      {
        "to": "DOC-025",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-090",
    "type": "decision",
    "title": "Persistent MySQL abuse counters and independently recoverable purge ledger",
    "anchor": "adr-090",
    "edges": [
      {
        "to": "DOC-025",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-091",
    "type": "decision",
    "title": "Guest logout, explicit recipient context and CSRF",
    "anchor": "adr-091",
    "edges": [
      {
        "to": "DOC-025",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-092",
    "type": "decision",
    "title": "Owner-only details, protected delivery and synthetic-data encryption boundary",
    "anchor": "adr-092",
    "edges": [
      {
        "to": "DOC-025",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-093",
    "type": "decision",
    "title": "Security direction closeout and verification obligations",
    "anchor": "adr-093",
    "edges": [
      {
        "to": "DOC-025",
        "type": "relates_to"
      }
    ]
  }
]
-->
