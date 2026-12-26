# API contract decisions

[Design system](../../../design-reference/design-system.html) · [Screens](../../../design-reference/index.html)

Owner approved API-01–07 without changes, exact [DOC-019 v0.1](../API_CONTRACTS.md) at `b6d3d75be1da982e7f868bc31817281ec633ecdf`, 2026-12-01 IST. Consolidated refinements remain proposed.

<a id="adr-052"></a>
## ADR-052 — API-01

Revision v0.1; Approved; owner; 2026-12-01 IST. Decision: Versioned REST, envelopes, errors and library-owned auth. Rationale and consequences: DOC-019; exact security integration and runtime verification remain pending.

<a id="adr-053"></a>
## ADR-053 — API-02

Revision v0.1; Approved; owner; 2026-12-01 IST. Decision: Dashboard, documents, uploads and revision-aware configuration. Rationale and consequences: DOC-019; exact security integration and runtime verification remain pending.

<a id="adr-054"></a>
## ADR-054 — API-03

Revision v0.1; Approved; owner; 2026-12-01 IST. Decision: Activation, owner actions, activity and AI. Rationale and consequences: DOC-019; exact security integration and runtime verification remain pending.

<a id="adr-055"></a>
## ADR-055 — API-04

Revision v0.1; Approved; owner; 2026-12-01 IST. Decision: Recipient access, marks, signing, viewing and final access. Rationale and consequences: DOC-019; exact security integration and runtime verification remain pending.

<a id="adr-056"></a>
## ADR-056 — API-05

Revision v0.1; Approved; owner; 2026-12-01 IST. Decision: Theme CRUD, preferences and validated import/export. Rationale and consequences: DOC-019; exact security integration and runtime verification remain pending.

<a id="adr-057"></a>
## ADR-057 — API-06

Revision v0.1; Approved; owner; 2026-12-01 IST. Decision: Verified email webhook and health endpoints. Rationale and consequences: DOC-019; exact security integration and runtime verification remain pending.

<a id="adr-058"></a>
## ADR-058 — API-07

Revision v0.1; Approved; owner; 2026-12-01 IST. Decision: Concurrency, idempotency and reconciliation. Rationale and consequences: DOC-019; exact security integration and runtime verification remain pending.

<!-- mudra-graph
[
  {
    "id": "ADR-052",
    "type": "decision",
    "title": "Versioned REST, envelopes, errors and library-owned auth",
    "anchor": "adr-052",
    "edges": [
      {
        "to": "DOC-019",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-053",
    "type": "decision",
    "title": "Dashboard, documents, uploads and revision-aware configuration",
    "anchor": "adr-053",
    "edges": [
      {
        "to": "DOC-019",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-054",
    "type": "decision",
    "title": "Activation, owner actions, activity and AI",
    "anchor": "adr-054",
    "edges": [
      {
        "to": "DOC-019",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-055",
    "type": "decision",
    "title": "Recipient access, marks, signing, viewing and final access",
    "anchor": "adr-055",
    "edges": [
      {
        "to": "DOC-019",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-056",
    "type": "decision",
    "title": "Theme CRUD, preferences and validated import/export",
    "anchor": "adr-056",
    "edges": [
      {
        "to": "DOC-019",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-057",
    "type": "decision",
    "title": "Verified email webhook and health endpoints",
    "anchor": "adr-057",
    "edges": [
      {
        "to": "DOC-019",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-058",
    "type": "decision",
    "title": "Concurrency, idempotency and reconciliation",
    "anchor": "adr-058",
    "edges": [
      {
        "to": "DOC-019",
        "type": "relates_to"
      }
    ]
  }
]
-->

### Theme implementation sequencing (ADR-056/058 follow-up, 2026-12-17 IST)

[THEME-PAR v0.1](../../04-planning/THEME_API_PARALLEL_SLICE.md) is owner-approved for isolated early implementation. Existing ADR decisions remain unchanged; THEME-HTTP v0.1 was subsequently approved; schema/migration registration remains separate.

### THEME-HTTP approval — 2026-12-17 IST

Owner explicitly approved THEME-HTTP v0.1, THEME-HTTP-01–06, on 2026-12-17 IST at exact `3c8dab522ce05754ba9a66e4ecd5c173a80f2196` ([approval](https://github.com/gouthammanigonda/mudra/pull/111#issuecomment-7783848092)). The approved choices authorize eligible implementation; exact migration registration, shared idempotency provider/retention, deletion cleanup, integration and public release remain gated.

### THEME-DB approval and isolated persistence — 2026-12-17 IST

Owner approved THEME-DB v0.1 at exact `8baccc6e13e850b249323b5d9d1835a49a7b0e2f`, THEME-DB-01–04, 2026-12-17 IST ([approval](https://github.com/gouthammanigonda/mudra/pull/111#issuecomment-7784588610)). All four standard workflows passed on the approved revision. No permanent registration, shared replay provider or recovery release approval inferred.

Added unregistered two-table DDL, guarded account-scoped collection read, preference change and theme update services, and a disposable MySQL fixture for passive defaults, cross-account FK, exclusive mode, stale concurrent rename and fence denial. No route, create/delete command, permanent key or default CLI change. Shared UP-IDEM v0.1 approval is reconciled from develop `7369b63303bf390f06b86c353bd3b0ba2c1c013d`; coordinate the common provider and actor-scope cleanup, not a second ledger. Remaining fixtures include both fence commit orders, Unicode boundary/collation, cap race, rollback, cleanup/recovery and coordinated migration upgrade/repeat. Local pinned environment unavailable; draft-only pinned formatter/full preflight and ordinary CI required.

### BE-A1-HTTP v0.1 reconciliation — 2026-12-18 IST

Owner-approved exact reorder response supplement to existing API conventions and revision decisions: [DOC-019](../API_CONTRACTS.md#be-a1-http-v01--approved-reorder-response). The shared `RevisionResult` and all other operations remain unchanged. No new architectural decision, schema, deployment or gate waiver.
