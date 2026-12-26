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

## UPLOAD-SCHEMA v0.2 — approved amendment to PHY-03/06/07

Owner explicitly approved UPLOAD-SCHEMA v0.2 UP-S01–06 at `4661a1ae401b31749b1e540fac18fc1d543fd98e` on 2026-12-16 IST (2026-12-15 20:06:46 UTC, conversation). Retain approved DEL v0.2; nullable live owner only for activated retained documents, non-null reservation owner, immutable pinned policy, five-table initial slice, explicit RESTRICT and coordinated migration order. No public activation or deletion release waiver. The approved amendment is in DOC-017. See [exact DOC-017 amendment](../database/PHYSICAL_SCHEMA.md#wp-0403-upload-persistence-reconciliation--upload-schema-v02-approved-2026-12-16-ist). Existing immutable IDs and UTC conventions unchanged. Real MySQL compatibility and coordinated full-provider upgrade remain required; no automatic SET NULL or cascade.

## DB-PROP-001 v0.1 — conditional preparation approval (`DB-01`–`DB-05`, 2026-12-22 IST)

Owner conditionally approved `DB-01` through `DB-05` under [DB-PROP-001 v0.1](../../04-planning/DATABASE_DECISION_PROPOSAL.md) against `origin/develop` `92253cd76dd752a62b7e62fd442d3cee3d47db62` on 2026-12-22 IST for **isolated development preparation and disposable CI verification only**:

- `DB-01`/`DB-02`: isolated candidate `0021_custom_theme` and `0022_theme_preference` matching exact PR `#111` DDL.
- `DB-03`: isolated candidate `0023_background_job` ordered strictly after `0021`–`0022`.
- `DB-04`: `STORED` generated `intent_id` (`CHAR(36) ascii_bin`) + `INDEX job_type_intent_idx (type, intent_id, id)` on `job`.
- `DB-05`: `chk_job_intent_uuid` case-sensitive canonical lowercase RFC 4122 UUIDv4 `CHECK` constraint (non-null for `ORIGINAL_SETTLEMENT`) + matching Zod validation at recovery/readiness/trial boundaries.

The registered 20-key development prefix (`0001`–`0020`) in `combined-migration-candidate.ts` remains unchanged until permanent registration is separately approved. Hosted migration (`BFR-01-REC Option 1`), live OCI operations, and production deployment remain separately gated.

### Permanent development registration approval (`2026-12-22 IST`, `d93f92cb`)

Following PR `#203` merge (`d93f92cb745511082e319bd08d105d05039601d0`), owner authorized **permanent development registration only** of `0021_custom_theme` → `0022_theme_preference` → `0023_background_job` in the disposable CI-only `combined-migration-candidate.ts` provider under all six conditions recorded in [DATABASE_DECISION_PROPOSAL.md §6](../../04-planning/DATABASE_DECISION_PROPOSAL.md#6-permanent-development-registration-approval-record-2026-12-22-ist) (implemented in PR `#204`). Key physical-schema locks: exact PR `#111` theme DDL, `job.type` pinned to `ascii_bin`, SQL-mode-independent original-JSON `chk_job_intent_uuid` (`JSON_TYPE`/`CHAR_LENGTH`/`OCTET_LENGTH`/`REGEXP_LIKE(..., 'c')`), `_ascii'ORIGINAL_SETTLEMENT'` introducer for dump/restore `schemaSha256` parity, 23-key `migration-readback.mjs` classification, and `0/6/9/20/22 → 23` upgrade + old-20-provider rejection + unrecorded-DDL denial checks. **No hosted approval, global isolation change, live OCI op, worker activation, or release waiver is implied.**
