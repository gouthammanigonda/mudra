# Mudra — Consolidated Database and API Validation

> Canonical visuals: [Design system](../../../design-reference/design-system.html) · [26 screens](../../../design-reference/index.html).
- ID: DOC-020
- Revision: v0.1
- Work package: WP-0302 Batch 05
- Approval: Approved — exact v0.1, owner, 2026-12-02 IST
- Execution: Done; contract direction only
- Updated: 2026-12-01 IST
- Governing: [Logical model](LOGICAL_MODEL.md), [Physical schema](PHYSICAL_SCHEMA.md), [Consistency](CONSISTENCY_CONTRACTS.md), [API contracts](../API_CONTRACTS.md), [Business rules](../../01-product/BUSINESS_RULES.md), [PRD](../../01-product/PRD.md).
- Machine-readable artifact: [OpenAPI 3.1 JSON](../openapi.json).

## 1. Evidence and limits
All four prior batches approved. 25 application table specifications; 44 API operations mapped exactly from DOC-019; 49 named schemas; 660 local schema references resolved; JSON parse, unique operation IDs, required path parameters and security scheme references checked in authoring script. No independent OpenAPI standards validator, generated Better Auth DDL, executable MySQL schema, Zod equivalence, runtime or PDF tests executed. OpenAPI is a machine-readable proposal with provisional cookie/webhook names, not a production client-generation baseline. Common error responses conservative superset, not proof each error applies. Exact per-operation errors and conditional payload bounds pending. No code/dependencies installed.

## 2. Proposed reconciliation decisions
VAL-01: First upload: add owner-scoped staging reservation with nullable document_id and owner_id matching auth user; reservation exists before draft; accepted upload atomically creates document, file/pages and idempotency result, consumes reservation. No visible empty draft; no hidden provisional document state. Subsequent reservations document-scoped. Need check nullable ownership, staging cleanup and multipart hash replay before DDL. Preserve existing 25 logical tables, refine upload_reservation not new feature. Duplicate warning requires explicit confirmation before acceptance; same-key retry of successful accepted upload returns existing result, changed bytes or intent conflict; warning without commit does not consume success key.
VAL-02: File removal requires explicit confirmation and removes attached fields coherently per REQ-005, not reassignment to different page. Recipient removal supports explicit remove/reassign per REQ-006/007, server checks same document signer. Date-only YYYY-MM-DD; query date filters require IANA timezone when from/to supplied, inclusive local calendar range converted to UTC half-open interval; invalid timezone/date rejected. Status and sort stable. Theme name-only rename may preserve active preference without Apply; active token change requires Apply.
VAL-03: Add operational schema refinements before migration: document.last_meaningful_at separate from updated_at; document.finalization_generation monotonic; cancellation reason nullable <=500; activity index (document_id,event_type,recipient_id,occurred_at,id); durable purge state and job fencing, no unapproved retention extension. Exact storage/security schema in WP-0303, including encrypted delivery material, rate-limit and orphan ledger; no DDL now.
VAL-04: Protected marks need read route for own applied image preview after resume; propose GET /recipient/documents/{id}/marks/{markId}/content, authorized own request/mark, no other signer or global library; not in approved 44 inventory and not added to JSON until approved. Recipient render endpoint response media type provisional; PDF.js page extraction vs document streaming evaluated in WP-0303/feasibility, no DRM claim. Owner previews never show submitted values before finalization. Link exchange, account matching, final read-only scopes, response caching and webhook verification pending. Mark payload limits, field properties, orientation and text fitting still need fixture/security agreement. No raw bearer returned or logged.
VAL-05: OpenAPI v0.1 records typed DTOs and 44 operations as review artifact. Use strict allowlist schemas; server invariants conditional on role, state, cross-field constraints, unsigned 64-bit bounds, coordinate ranges, count limits. Candidate field count/body size ceilings, exact mark length/image bounds, token enum spelling and canonical schema version still require reconciliation. JSON schemas reflect proposals, not exhaustive runtime validation. Do not generate final SDK before security and schema reconciliation. Provisional auth cookie and webhook names MUST NOT be implemented literally. Better Auth routes excluded by design; generated pinned library spec pending.
VAL-06: Close WP-0302 for documented contract direction only after approval; carry unresolved items into WP-0303/0304 and G3. Require independent OpenAPI validation, complete role/state/error and Zod equivalence review, actual migration and concurrency tests in implementation, PDF engine and AI feasibility before G3. No test waiver, no runtime success claim.

## 3. Requirement coverage and evidence
| REQ | Contract area | Remaining validation |
|---|---|---|
| 001 | Better Auth + me | generated auth schema, account/session policy |
| 002 | owner/recipient projection | cross-role authorization matrix |
| 003 | exchange/resend/final access | token rotation, cookie, expiry and revocation |
| 004 | uploads/reservations | staging and unsafe PDF, aggregate limits |
| 005 | draft/reorder/remove | stale writes, confirmation, session history |
| 006 | recipient configuration | unique verified address, role and removal |
| 007 | fields/geometry | eight types, advisory manual overlap, assignment and fixture bounds |
| 008 | AI runs | provider, consent, candidate validity and stale scan |
| 009 | activate | atomic immutable snapshot and validation |
| 010 | signing workspace | navigation and progress |
| 011 | values | discriminated validation, date/text fitting |
| 012 | marks | confirmed apply, secure preview and resume |
| 013 | values/submit | locked immutable values, duplicate/lost response |
| 014 | activation nextAction | self-only vs mixed signer |
| 015 | recipient context/content/final | viewer/read-only restrictions, protected stream |
| 016 | lifecycle commands | races and deadline guard |
| 017 | viewed/start/resend/webhook | monotonic progress and delivery evidence |
| 018 | duplicate/cancel/archive/delete/retry | eligibility, independent object reference |
| 019 | finalization job/artifact | PDF feasibility, publish fencing and retry |
| 020 | dashboard/list/retention | authorized counts, timezone, purge |
| 021 | activity | safe metadata/deduplication |
| 022 | themes/preference | guest Light, System resolution |
| 023 | theme tokens | full token allowlist/contrast and render |
| 024 | theme CRUD | atomic limits, name-only rename, active deletion |
| 025 | import/export via CRUD | version, 100KB, strict schema |
| 026 | revisions/preference | account cache isolation/sync |

## 4. Role/state guard summary
Owner management: verified owner, Draft-only mutations; activation once; cancellation active only before terminal transition; archive Completed/Cancelled only; duplicate any retained owner document; final download Completed only; retry failure only within retention/quota. Assigned registered or valid guest signer: own fields active, own submitted values read-only while allowed, no edits after submission; viewer original read only; final access read-only completed; revoked/expired/cancelled/purged denied, minimal cancelled/expired received row only verified registered account. Owner-as-signer separate context. Themes registered account only. Provider webhook verified raw signature. Infrastructure health minimal. Actual security matrix and transport decisions WP-0303.

## 5. Verification gates
Contract checks executed: JSON parse, inventory equality, unique IDs, path parameter completeness, local schema and security references. No standards-conformance or schema instance validation claimed. Required before G3: review proposed refinements, actual pinned auth/transport/provider decisions, complete OpenAPI validation and security/error matrix, PDF/AI feasibility. Implementation: real MySQL migration and constraint checks, concurrency and worker crash tests, API integration and authorization tests, visual/keyboard/geometry tests. Owner approval VAL-01–06 closes WP-0302 direction, not production readiness. G3 remains pending.


## Closeout — 2026-12-02 IST

Owner approved VAL-01–06 without changes. Reconciled DOC-017/018/019 v0.2 and OpenAPI v0.2, 45 operations, 40 paths, 673 resolved references. JSON parsing, inventory equality, unique IDs, required path parameters and security references checked. Independent standards validation and full schema equivalence not executed. [ADR-059–064](../decisions/ADR-059-064-consolidated-contracts.md). WP-0302 Done for contract direction; outstanding checks retained in WP-0303/0304/G3.

<!-- mudra-graph
[
  {
    "id": "DOC-020",
    "type": "document",
    "title": "Consolidated database and API validation",
    "edges": [
      {
        "to": "DOC-016",
        "type": "depends_on"
      },
      {
        "to": "DOC-017",
        "type": "depends_on"
      },
      {
        "to": "DOC-018",
        "type": "depends_on"
      },
      {
        "to": "DOC-019",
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
