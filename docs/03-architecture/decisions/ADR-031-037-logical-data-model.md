# Logical data model decisions

[Design system](../../../design-reference/design-system.html) · [Screens](../../../design-reference/index.html)

Owner approved DB-01–07 without changes, exact [DOC-016 v0.1](../database/LOGICAL_MODEL.md) at `b7ad2c77b596f66689037e74ff6a551ff28685db`, 2026-12-01 IST. Physical contracts remain proposed.

<a id="adr-031"></a>
## ADR-031 — Stable document/file/page/recipient/field identities

Revision v0.1; Approved; product owner; 2026-12-01 IST. Decision: DB-01, Stable document/file/page/recipient/field identities. Rationale and consequences: see approved DOC-016 section 4; exact physical implementation requires further review.

<a id="adr-032"></a>
## ADR-032 — Separate registered identity and recipient grants/sessions

Revision v0.1; Approved; product owner; 2026-12-01 IST. Decision: DB-02, Separate registered identity and recipient grants/sessions. Rationale and consequences: see approved DOC-016 section 4; exact physical implementation requires further review.

<a id="adr-033"></a>
## ADR-033 — Frozen activated configuration and separate immutable submissions

Revision v0.1; Approved; product owner; 2026-12-01 IST. Decision: DB-03, Frozen activated configuration and separate immutable submissions. Rationale and consequences: see approved DOC-016 section 4; exact physical implementation requires further review.

<a id="adr-034"></a>
## ADR-034 — Private object references, independent duplicates and staged final artifacts

Revision v0.1; Approved; product owner; 2026-12-01 IST. Decision: DB-04, Private object references, independent duplicates and staged final artifacts. Rationale and consequences: see approved DOC-016 section 4; exact physical implementation requires further review.

<a id="adr-035"></a>
## ADR-035 — Durable jobs, dedupe, notifications and safe activity

Revision v0.1; Approved; product owner; 2026-12-01 IST. Decision: DB-05, Durable jobs, dedupe, notifications and safe activity. Rationale and consequences: see approved DOC-016 section 4; exact physical implementation requires further review.

<a id="adr-036"></a>
## ADR-036 — Relational core, bounded JSON, opaque UUID direction and UTC

Revision v0.1; Approved; product owner; 2026-12-01 IST. Decision: DB-06, Relational core, bounded JSON, opaque UUID direction and UTC. Rationale and consequences: see approved DOC-016 section 4; exact physical implementation requires further review.

<a id="adr-037"></a>
## ADR-037 — Account themes and revision-scoped AI suggestions

Revision v0.1; Approved; product owner; 2026-12-01 IST. Decision: DB-07, Account themes and revision-scoped AI suggestions. Rationale and consequences: see approved DOC-016 section 4; exact physical implementation requires further review.

<!-- mudra-graph
[
  {
    "id": "ADR-031",
    "type": "decision",
    "title": "Stable document/file/page/recipient/field identities",
    "anchor": "adr-031",
    "edges": [
      {
        "to": "DOC-016",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-032",
    "type": "decision",
    "title": "Separate registered identity and recipient grants/sessions",
    "anchor": "adr-032",
    "edges": [
      {
        "to": "DOC-016",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-033",
    "type": "decision",
    "title": "Frozen activated configuration and separate immutable submissions",
    "anchor": "adr-033",
    "edges": [
      {
        "to": "DOC-016",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-034",
    "type": "decision",
    "title": "Private object references, independent duplicates and staged final artifacts",
    "anchor": "adr-034",
    "edges": [
      {
        "to": "DOC-016",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-035",
    "type": "decision",
    "title": "Durable jobs, dedupe, notifications and safe activity",
    "anchor": "adr-035",
    "edges": [
      {
        "to": "DOC-016",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-036",
    "type": "decision",
    "title": "Relational core, bounded JSON, opaque UUID direction and UTC",
    "anchor": "adr-036",
    "edges": [
      {
        "to": "DOC-016",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-037",
    "type": "decision",
    "title": "Account themes and revision-scoped AI suggestions",
    "anchor": "adr-037",
    "edges": [
      {
        "to": "DOC-016",
        "type": "relates_to"
      }
    ]
  }
]
-->
