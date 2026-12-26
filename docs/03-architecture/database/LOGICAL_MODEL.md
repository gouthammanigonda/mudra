# Mudra — Logical Database Model

> Canonical visual references: [Design system HTML](../../../design-reference/design-system.html) · [All 26 screens — revision 02](../../../design-reference/index.html).

- ID: DOC-016
- Revision: v0.2
- Work package: WP-0302 Batch 01
- Approval: v0.1 owner-approved; v0.2 security additions under delegated technical authority, 2026-12-06 IST
- Execution: Done (logical model only)
- Accountable: Product owner
- Updated: 2026-12-01 IST
- Governing: [Business rules](../../01-product/BUSINESS_RULES.md), [PRD](../../01-product/PRD.md), [HLD](../HLD.md), [Frontend architecture](../FRONTEND_ARCHITECTURE.md), [Backend architecture](../BACKEND_ARCHITECTURE.md), [Backend ADRs](../decisions/ADR-024-030-backend-architecture.md).

## 1. Scope and sequence

Logical entities and relationships only. Names are candidates, not physical schema or API contracts. MySQL 8.4/InnoDB + Kysely approved; Better Auth owns its identity schema. No migrations or application code executed. Batches 02 physical schema, 03 consistency contracts, 04 REST contracts, 05 consolidated validation proposed. Security/storage WP-0303, testing/deployment WP-0304, G3 WP-0305. Conditional PDF engine and AI provider feasibility still required before G3.

## 2. Entity inventory

The following 28 application entities are proposed, in addition to library-managed Better Auth tables. Logical entities need not map one-to-one to physical tables.

| Logical entity | Purpose / ownership |
|---|---|
| document | Owner account, title/message, lifecycle, archive flag, revision, deadlines and purge fence. One document per workflow. |
| storage_object | Private binary metadata, object identifier, size, checksum, staging/verified/deletion state. Bytes outside MySQL. |
| upload_reservation | Concurrent upload capacity reservation and expiry; stage before accepting. |
| document_file | Ordered original PDF reference, independent identity per draft/duplicate. |
| document_page | Stable page ID, file/page index, canonical page geometry metadata; reorder does not change identity. |
| recipient | Document-scoped normalized email, name, signer/viewer role and progress. Owner may also be signer. Account matching only by verified identity. |
| field | Stable assigned signer and page references; one of eight types, rectangle, required flag and bounded properties. |
| radio_group | Document/recipient-scoped group for mutually exclusive radio fields. |
| request_snapshot | Immutable activation manifest of exact revision, ordered originals, recipient configuration and fields. References frozen inputs, not a second editable copy. |
| recipient_grant | Scoped invitation/final access purpose, token digest, expiry/revocation/generation; no raw bearer in generic records. |
| recipient_session | Separate derived guest access scope, linked to grant generation and revocable. Exact mechanism WP-0303. |
| signing_draft | Recipient-scoped editable values revision, last saved time; no undo history. |
| field_value | Current recipient field value, typed value or mark reference; one per assigned field. |
| signing_mark | Request/recipient/type-scoped confirmed typed/drawn/uploaded mark, private asset reference where applicable; no global signature profile. |
| submission | Immutable accepted signer snapshot, one per recipient, configuration revision, time and dedupe identity; freezes accepted values/marks. |
| final_artifact | At most one published final PDF per request; private verified object, integrity metadata. |
| finalization_attempt | Attempt number/generation, safe outcome, staged artifact reference and timing. |
| notification | Logical invitation/cancellation/completion delivery per recipient/address, provider evidence separate from lifecycle. |
| notification_secret | Restricted short-lived encrypted delivery material bound to notification and grant. |
| rate_limit_counter | Durable privacy-aware abuse counters; not owner rolling operation quotas. |
| identity_token_gate | One current library token digest per account and purpose, issued/expiry/consumed clocks; latest-only and single-use. |
| notification_event | Deduplicated provider event and safe status metadata. |
| job | Durable work/outbox, type, logical dedupe identity, lease/fence, attempts and schedule; no raw secrets or signing values. |
| activity_event | Owner-only safe activity, actor/time/order/operation identity. |
| idempotency_record | Scoped operation key, request fingerprint and safe result reference; no raw signed values or tokens. |
| ai_suggestion_run | Explicit opt-in, source revision, consent metadata, candidate result/status; no values or automatic recipient assignment. |
| custom_theme | User-owned base preset, name, versioned allowlisted editable values. |
| theme_preference | One per account; selected built-in, System or own custom ID and revision. |

Better Auth library-managed users/accounts/sessions/verification records: exact generated tables and adapter compatibility reviewed against pinned version in Batch 02; no duplicate password or account session schema. Guest identity is not a fake registered account. No platform admin, organization, templates, reminders or billing tables.

## 3. Core relationships

```mermaid
erDiagram
    USER ||--o{ DOCUMENT : owns
    DOCUMENT ||--o{ DOCUMENT_FILE : contains
    DOCUMENT_FILE ||--|{ DOCUMENT_PAGE : contains
    STORAGE_OBJECT ||--o{ DOCUMENT_FILE : referenced_by
    DOCUMENT ||--o{ RECIPIENT : assigns
    DOCUMENT ||--o{ FIELD : configures
    DOCUMENT_PAGE ||--o{ FIELD : locates
    RECIPIENT ||--o{ FIELD : assigned
    RECIPIENT ||--o{ RADIO_GROUP : owns
    RADIO_GROUP o|--o{ FIELD : groups
    DOCUMENT ||--o| REQUEST_SNAPSHOT : freezes
    RECIPIENT ||--o{ RECIPIENT_GRANT : receives
    RECIPIENT_GRANT ||--o{ RECIPIENT_SESSION : derives
    RECIPIENT ||--o| SIGNING_DRAFT : edits
    SIGNING_DRAFT ||--o{ FIELD_VALUE : contains
    FIELD ||--o| FIELD_VALUE : answered
    RECIPIENT ||--o{ SIGNING_MARK : creates
    RECIPIENT ||--o| SUBMISSION : submits
    REQUEST_SNAPSHOT ||--o{ SUBMISSION : binds
    REQUEST_SNAPSHOT ||--o| FINAL_ARTIFACT : publishes
    DOCUMENT ||--o{ ACTIVITY_EVENT : records
    USER ||--o{ CUSTOM_THEME : saves
    USER ||--o| THEME_PREFERENCE : selects
```

Cardinalities reflect logical lifecycle (draft can be incomplete); accepted file has at least one page. Submission snapshot must include or reference immutable accepted value versions, not mutable draft records. All field/page/recipient/group references must belong to same document; composite keys/FKs and service validation proposed. Viewer cannot own fields, values or submissions. Recipient is not necessarily a registered user; use verified email relationship, not unconditional user FK or email auto-link.

## 4. Design choices and invariants

- DB-01: separate document, files, pages, recipients and fields. One document aggregate with independent stable IDs; originals and pages reordered through metadata; field geometry shared canonical PDF coordinates, exact coordinate frame and precision later.
- DB-02: separate registered identity from document recipient and guest grant/session. Per-document unique normalized recipient email; 10 total recipients; role and state checked server-side. Multiple historical grants allowed, at most one effective grant per recipient/purpose; final access separate. Token digest, encrypted delivery material if necessary, exact rotation/session policy WP-0303.
- DB-03: mutable draft -> immutable activated configuration; recipient values separate from field definitions; submitted snapshot immutable and one per signer. No history persistence, no other signer values returned before completion; viewer no values. 2-second autosave with optimistic revision checks. Snapshot may reference frozen rows rather than duplicate whole document; physical design later.
- DB-04: private object references, not PDF BLOBs; original immutable after activation; duplicate creates new logical file/page/recipient/field IDs, retains independent storage references, copies no values/grants/activity. Ref accounting and purge fencing prevent deleting shared assets or publishing after purge. Unique published final artifact; stage attempts separately; SHA-256 is integrity not cryptographic signing.
- DB-05: durable jobs/outbox and dedupe records; activation, last submission, final publish and their jobs/events committed atomically. Short locks, lease generations, retry counters and scheduling; provider events distinguish accepted vs delivered. Safe activity only, no raw tokens, signature images or values in logs. Durable sensitive email payload handling deferred.
- DB-06: use normalized relational core, bounded validated JSON only for variable field properties/typed value payloads, immutable snapshot manifests, AI candidates and custom token values where appropriate. No giant document JSON or EAV model. Foreign keys and explicit ownership, uniqueness and constraints; app rules for cross-row invariants. Proposed opaque UUID IDs for application entities and UTC timestamps; Better Auth IDs remain library-compatible. Exact representation, collation, indexes, enum/check strategy and migration DDL later.
- DB-07: themes remain account-owned and independent of document/PDF data. Five built-ins code-defined, System Light/Dark; max three saved custom themes, name uniqueness, versioned allowlist; preference can reference only own custom; deleting active reverts atomically. No guest persistence. AI run revision-scoped, opt-in and no persisted raw external provider document copy; provider/cost/security later.

## 5. Requirement coverage

| Requirements | Main entities |
|---|---|
| REQ-001–003 | Better Auth identity + recipient/grant/session |
| REQ-004–005 | document/storage_object/upload_reservation/document_file/document_page/revision |
| REQ-006–007 | recipient/field/radio_group/page |
| REQ-008 | ai_suggestion_run |
| REQ-009 | request_snapshot/document/recipient/field/job |
| REQ-010–014 | signing_draft/field_value/signing_mark/submission |
| REQ-015–018 | grant/session/document/recipient/notification/final_artifact |
| REQ-019 | final_artifact/finalization_attempt/job/submission/storage_object |
| REQ-020–021 | document/recipient/activity_event/job |
| REQ-022–026 | custom_theme/theme_preference; shared design-token package |

Retain all prior approved limits and lifecycle rules: 25,000,000 bytes, 10 files, 50 pages, 10 recipients; 14-day request, 7-day guest/final links, 24h email verification, 30m reset; 30d inactive draft, 90d terminal/failed retention; 60s cooldown and max 5 manual resend/retry per rolling day where applicable; finalization initial plus 2 retries. Exact notice scheduling, rate-limit state, job lease timings and security contracts later. Archive is independent of lifecycle. No new business rules silently approved.

## 6. Review and verification

Approve DB-01–07 logical directions only. Entity count and labels are proposals, not final table count. Next: physical schema with columns, types, FK/unique/check constraints, indexes, access query patterns and Better Auth schema review. Then data consistency, REST/OpenAPI and consolidated validation. No actual MySQL schema, migration, SQL execution or API tests yet. Full requirement checks and security/feasibility remain required before G3.

Owner approved DB-01–07 without changes at `b7ad2c77b596f66689037e74ff6a551ff28685db`. See [ADR-031–037](../decisions/ADR-031-037-logical-data-model.md) and proposed [DOC-017](PHYSICAL_SCHEMA.md).


Security additions: [DOC-025](../security/SECURITY_CONSOLIDATION.md). Guest inactivity tracked by qualifying activity; independently recoverable purge ledger outside DB rollback boundary. No new product feature.

<!-- mudra-graph
[
  {
    "id": "DOC-016",
    "type": "document",
    "title": "Logical database model",
    "edges": [
      {
        "to": "DOC-008",
        "type": "depends_on"
      },
      {
        "to": "DOC-009",
        "type": "depends_on"
      },
      {
        "to": "DOC-013",
        "type": "depends_on"
      },
      {
        "to": "DOC-014",
        "type": "depends_on"
      },
      {
        "to": "DOC-015",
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


## CR-002 — owner-approved recovery gate amendment
CR-002 v0.1 RCV-01–03 approved by product owner (2026-12-07 IST, 2026-12-06 21:32:51 UTC, explicit go-ahead following review), proposal commit 485e60403e60aca77370abf281d77422d57d6ae0; implementation and F-01/F-02 acceptance remain pending.
See [approved CR-002](../../04-planning/PROJECT_STATUS.md#cr-002) for exact contract. The baseline now includes 28 application tables plus four library tables; 46 Mudra REST operations unchanged. Library-owned hashing, token validation and sessions remain; controlled latest-only digest gate, atomic single-use claim, fail-closed ambiguous results, fixed same-origin confirmation and no raw-token logging. No new public payload contract or UI change approved. Historical counts and approvals remain historical. Verify issuance/consumption ordering, expiry, replay, account isolation, delivery, revocation and raw-route bypass before enabling recovery.

## DEL v0.1 — account lifecycle separation candidate

Owner approved the account-deletion and account-bound recipient authorization direction in conversation, 2026-12-16 IST (2026-12-15 19:25:13 UTC). This approves product direction, not an exact technical contract revision, implementation acceptance or deployment. Existing document/recipient identities and immutable document-bound evidence must survive account deletion. Proposed relationship: optional live owner account reference for retained sent documents; optional immutable registered-recipient binding plus detached-state distinction, separate from invitation email and guest grant. Personal reusable marks must not be the only reference to submitted values. Exact association transitions, ownership/actor snapshots, foreign keys and cleanup order are proposed in the [technical candidate](../security/IDENTITY_AND_SESSIONS.md#del-v01--technical-contract-candidate); no schema is approved or migrated here.
