# Data consistency decisions

[Design system](../../../design-reference/design-system.html) · [Screens](../../../design-reference/index.html)

Owner approved CON-01–07 without changes for exact [DOC-018 v0.1](../database/CONSISTENCY_CONTRACTS.md) at `80bed8754e5a69ddb6d9bcf4aa3ad51c8d74dc98`, 2026-12-01 IST. Coordinate explanation requested, not a change. Conditional geometry/worker parameters and security checks remain.

<a id="adr-045"></a>
## ADR-045 — CON-01

Revision v0.1; Approved; owner; 2026-12-01 IST. Decision: UTC event timestamps, ISO 8601, date-only fields and revisions. Rationale and consequences: DOC-018 section 1; implementation and verification remain required.

<a id="adr-046"></a>
## ADR-046 — CON-02

Revision v0.1; Approved; owner; 2026-12-01 IST. Decision: Short transactions, consistent row locks and revision-aware autosave. Rationale and consequences: DOC-018 section 2; implementation and verification remain required.

<a id="adr-047"></a>
## ADR-047 — CON-03

Revision v0.1; Approved; owner; 2026-12-01 IST. Decision: Atomic activation, submission and lifecycle transitions. Rationale and consequences: DOC-018 section 3; implementation and verification remain required.

<a id="adr-048"></a>
## ADR-048 — CON-04

Revision v0.1; Approved; owner; 2026-12-01 IST. Decision: Scoped operation keys, deduplicated events and transactional quotas. Rationale and consequences: DOC-018 section 4; implementation and verification remain required.

<a id="adr-049"></a>
## ADR-049 — CON-05

Revision v0.1; Approved; owner; 2026-12-01 IST. Decision: Durable claims, leases, fencing and provisional timing. Rationale and consequences: DOC-018 section 5; implementation and verification remain required.

<a id="adr-050"></a>
## ADR-050 — CON-06

Revision v0.1; Approved; owner; 2026-12-01 IST. Decision: Native PDF coordinates, affine transforms and canonical serialization conditional on fixtures. Rationale and consequences: DOC-018 section 6; implementation and verification remain required.

<a id="adr-051"></a>
## ADR-051 — CON-07

Revision v0.1; Approved; owner; 2026-12-01 IST. Decision: Staged publication, reference-safe cleanup, purge fencing and seven-day failed-finalization notice. Rationale and consequences: DOC-018 section 7; implementation and verification remain required.


## CR-001 — Owner-approved overlap amendment (2026-12-06 IST)
ADR-047/050/051 clarification: approved CR-001 replaces manual overlap as an activation blocker with advisory detection; native geometry, validation of all other invariants, deterministic immutable final layering and verified publication remain binding. See [CR-001](../../01-product/BUSINESS_RULES.md#cr-001). No new schema or provider decision.

## DB-PROP-001 v0.1 — conditional `DB-06` Phase 1 amendment (2026-12-22 IST)
ADR-046 (`DOC-018` CON-02) update: owner conditionally approved Phase 1 scoped `READ COMMITTED` under [DB-PROP-001 v0.1](../../04-planning/DATABASE_DECISION_PROPOSAL.md) against `92253cd76dd752a62b7e62fd442d3cee3d47db62` on 2026-12-22 IST (reaffirmed under permanent development registration against `d93f92cb745511082e319bd08d105d05039601d0`, PR `#204`). Individually verified explicit-lock account/cleanup/upload/job transactions opt into per-transaction `SET TRANSACTION ISOLATION LEVEL READ COMMITTED` strictly before `beginTransaction()` (matching `google-link.ts:242`). Deterministic both-order same-intent enqueue vs readiness barriers confirm account-lock serialization with independent obligation authority; final account-deletion completion composition remains PR `#92` gated. The global pool isolation default (`REPEATABLE-READ` in `database.ts`) remains unchanged pending a separate WP-0402-audited PR. No hosted approval implied.

<!-- mudra-graph
[
  {
    "id": "ADR-045",
    "type": "decision",
    "title": "UTC event timestamps, ISO 8601, date-only fields and revisions",
    "anchor": "adr-045",
    "edges": [
      {
        "to": "DOC-018",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-046",
    "type": "decision",
    "title": "Short transactions, consistent row locks and revision-aware autosave",
    "anchor": "adr-046",
    "edges": [
      {
        "to": "DOC-018",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-047",
    "type": "decision",
    "title": "Atomic activation, submission and lifecycle transitions",
    "anchor": "adr-047",
    "edges": [
      {
        "to": "DOC-018",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-048",
    "type": "decision",
    "title": "Scoped operation keys, deduplicated events and transactional quotas",
    "anchor": "adr-048",
    "edges": [
      {
        "to": "DOC-018",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-049",
    "type": "decision",
    "title": "Durable claims, leases, fencing and provisional timing",
    "anchor": "adr-049",
    "edges": [
      {
        "to": "DOC-018",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-050",
    "type": "decision",
    "title": "Native PDF coordinates, affine transforms and canonical serialization conditional on fixtures",
    "anchor": "adr-050",
    "edges": [
      {
        "to": "DOC-018",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-051",
    "type": "decision",
    "title": "Staged publication, reference-safe cleanup, purge fencing and seven-day failed-finalization notice",
    "anchor": "adr-051",
    "edges": [
      {
        "to": "DOC-018",
        "type": "relates_to"
      }
    ]
  }
]
-->
