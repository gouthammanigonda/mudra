# Mudra — REST API Contracts

> Canonical visual references: [Design system](../../design-reference/design-system.html) · [All 26 screens](../../design-reference/index.html).
- ID: DOC-019
- Revision: v0.3
- Work package: WP-0302 Batch 04
- Approval: prior owner-approved baseline; v0.3 delegated security reconciliation, 2026-12-06 IST
- Execution: Done (inventory direction; reconciliation pending)
- Accountable: Product owner
- Updated: 2026-12-01 IST
- Governing: [PRD](../01-product/PRD.md), [Business rules](../01-product/BUSINESS_RULES.md), [Frontend](FRONTEND_ARCHITECTURE.md), [Backend](BACKEND_ARCHITECTURE.md), [Physical schema](database/PHYSICAL_SCHEMA.md), [Consistency](database/CONSISTENCY_CONTRACTS.md), [ADR-045–051](decisions/ADR-045-051-consistency-contracts.md).

## 1. API conventions (API-01)

Same-origin /api/v1 for Mudra REST, JSON UTF-8, camelCase, UUID strings, revision decimal strings, UTC ISO 8601 milliseconds, date-only YYYY-MM-DD. Better Auth mounted separately at /api/auth/* per pinned integration; its actual endpoints and payloads remain library-owned, to verify in WP-0303 rather than invent contracts. API schemas Zod strict object validation, OpenAPI 3.1 target, shared safe DTOs; never expose DB rows. Success envelope {data: T}; list {data: T[],meta:{page,pageSize,total}}; errors {error:{code,message,requestId,issues?:[{path,code,message}],currentRevision?:string}} with safe allowlisted details. Binary responses excluded from envelope; 204 no body. 200 read/update/action, 201 creation, 202 accepted asynchronous work not completion. 400 malformed, 401 no valid context, 403 permitted-to-know but forbidden action, 404 concealed unauthorized/unavailable resource, 409 conflict, 413 byte limits, 415 unsupported media, 422 semantic validation, 429 rate limit with Retry-After, 503 temporary dependency. No stack traces, tokens or values in errors/logs. Authorization before counts, filters and reads; current permission on every operation and idempotent replay. Cookie/CSRF, link exchange, streaming/cache policy and exact Better Auth integration WP-0303. Request body limits and rate limits server-side. No direct generic status or role update.

## 2. Operation inventory

Rows specify method/path, caller, request -> successful response, and main requirement. Paths below relative to /api/v1. O verified owner (account-only where appropriate); A registered account, verification per rule; R resolved assigned signer; V resolved viewer; G valid invitation/final grant context; S verified provider/system. Owner and recipient contexts separate. K requires Idempotency-Key; rev means expectedRevision decimal string; read DTOs are allowlisted. All mutation semantics from DOC-018. No endpoint can override approved eligibility.

| Operation | Actor | Request -> success | REQ |
|---|---|---|---|
| GET /me | A | none -> account profile, verification state, safe settings | 001 |
| PATCH /me | A | name -> updated profile | 001 |
| GET /dashboard | verified A | none -> four counts + recent five visible rows | 020 |
| GET /documents | verified A | scope all/owned/received, search,status,archive,from,to,sort,page,pageSize -> authorized deduped rows + total | 020 |
| GET /documents/:id | O | none -> owner detail, lifecycle, recipient progress/delivery, permitted actions, no submitted values before completion | 002,018 |
| POST /documents/uploads | O/K | multipart first PDF + client operation key -> draft created only on accepted upload, file/page metadata, revision (201); stage/reservation reconciled on failure | 004,005 |
| POST /documents/:id/uploads | O/K | multipart PDF, rev -> accepted file/pages + revision (201); reservation and validation outside lock, conflict recheck | 004,005 |
| DELETE /documents/:id/files/:fileId | O | LAST-PDF-01 v0.1 (REQ-005) rejects removal of the last accepted PDF with 409 INVALID_STATE and no revision change, regardless of attached fields. Otherwise rev -> new revision; remove attached fields atomically without additional confirmation | 005,007 |
| PUT /documents/:id/files/order | O | rev, ordered file IDs -> revision, updatedAt, fileIds (BE-A1-HTTP v0.1) | 005 |
| GET /documents/:id/draft | O | none -> editable config, files/pages, recipients, fields, confirmed revision/resume step | 005 |
| PUT /documents/:id/draft | O | rev, title/message, resumeStep, recipients, radioGroups, fields -> confirmed revision + config | 005–007 |
| POST /documents/:id/ai-runs | O/K | rev, selectedFileIds, explicit consent/version if external -> runId/status (202) | 008 |
| GET /documents/:id/ai-runs/:runId | O | none -> status, source revision, valid candidates or safe error | 008 |
| POST /documents/:id/ai-runs/:runId/cancel | O/K | none -> cancellation status | 008 |
| POST /documents/:id/activate | O/K | rev -> immutable snapshot ID, status, next workflow (recipient invitation or self signing), deadline (200) | 009,014,016 |
| POST /documents/:id/duplicate | O/K | none -> independent draft ID (201) | 018 |
| DELETE /documents/:id | O/K | rev, explicit confirmation -> purge accepted (202), immediate access fence | 018,020 |
| POST /documents/:id/cancel | O/K | optional reason <=500 -> Cancelled | 016,018 |
| POST /documents/:id/archive | O/K | none -> archive flag | 018 |
| POST /documents/:id/restore | O/K | none -> archive flag false | 018 |
| POST /documents/:id/recipients/:recipientId/resend | O/K | none -> queued notification, safe grant expiry (202) | 003,017 |
| POST /documents/:id/recipients/:recipientId/final-access | O/K | none -> queued final-link reissue (202) | 003,015 |
| POST /documents/:id/retry-finalization | O/K | none -> Finalizing (202) | 019 |
| GET /documents/:id/activity | O | page,pageSize -> safe event list newest first | 021 |
| GET /documents/:id/files/:fileId/content | O | none -> authorized original PDF stream, owner only; PDF-READ-01 whole-file-first direction approved, range candidate controlled only, exact wire reconciliation pending | 002,004 |
| GET /documents/:id/final | O | none -> authorized completed PDF stream/download | 015,019 |
| POST /recipient/access/exchange | G | opaque invitation/final token in body -> scoped context via secure session, safe route descriptor; never echo token | 003 |
| POST /recipient/access/logout | G | revoke current guest session, expire cookie, idempotent 204; strict origin and CSRF, account unaffected | 002–003 |
| GET /recipient/documents/:id/context | R/V/G or verified assigned A | none -> safe role/state projection and assigned recipient ID; owner management separate | 002,015 |
| GET /recipient/documents/:id/pages/:pageId/content | R/V/G | none -> authorized original rendering resource, no unfinished download action; format/stream mechanism pending security/PDF feasibility | 010,015 |
| GET /recipient/documents/:id/signing | R | none -> own values, assigned fields, other placeholders, revision, progress and permitted actions | 010–014 |
| POST /recipient/documents/:id/viewed | R/V/K | authorized displayed version -> deduped acknowledgement | 017,021 |
| POST /recipient/documents/:id/start | R/K | none -> monotonic started progress | 017 |
| PUT /recipient/documents/:id/values | R | rev, own field values and mark references -> saved revision, progress | 011–013 |
| POST /recipient/documents/:id/marks | R/K | explicit confirmed apply intent, method/type + typed data or PNG/JPEG/drawn asset -> scoped markId; staged unreferenced marks cleaned, no library | 012 |
| GET /recipient/documents/:id/marks/:markId/content | R | none -> own applied image mark bytes, protected no-store | 012,013 |
| POST /recipient/documents/:id/submit | R/K | snapshotId, signing rev -> accepted immutable submission ID, recipient status, document status | 013,016 |
| GET /recipient/documents/:id/final | R/V/G | none -> authorized completed final PDF | 015 |
| GET /themes | A | none -> saved own themes, active preference, preset/schema version | 022–026 |
| POST /themes | A/K | name,basePreset,schemaVersion,tokens,apply, expectedPreferenceRevision if apply -> saved theme and preference (201) | 023–025 |
| PUT /themes/:id | A | rev,name,tokens,apply,expectedPreferenceRevision when active/apply -> saved theme + preference | 024,026 |
| DELETE /themes/:id | A/K | rev, expectedPreferenceRevision -> deletion and base fallback when active | 024 |
| PUT /themes/preference | A | expectedRevision, mode, presetId or customThemeId -> confirmed preference | 022,026 |
| POST /webhooks/email | S | verified provider raw payload -> durable deduped event acknowledgement | 017,019 |
| GET /health/live | infrastructure | none -> minimal liveness | operations |
| GET /health/ready | infrastructure | none -> minimal readiness, no sensitive details | operations |

Inventory is proposed, not OpenAPI-complete or implemented. Auth sign-in/register/Google/verify/recovery/password-change/logout use Better Auth's verified APIs; theme JSON import/export local parsing/file generation with server revalidation through create/update, size 100,000 bytes before parse. Duplicate custom theme via POST with copied allowlisted config/new name. AI accept/discard uses draft save and source revision, one history operation. No separate automatic reminder API. Health endpoints visibility restricted by deployment design.

## 3. Payload contracts (API-02–06)

Identifiers opaque UUID except auth library identity. Revision and geometry serialized as decimal strings. DTOs explicitly projected; nullable fields intentional. Validation errors never include another recipient's values. List pageSize 10/25/50; stable sorting by requested title/date plus ID, default updated desc; inclusive creation-date range interpreted with explicit user timezone/boundaries, exact query schema in consolidated validation. Archive owner-specific; Received cancelled/expired title/status only. Dashboard counts authorization and archive rules before aggregation.

Draft replacement is a bounded complete configuration snapshot excluding original file bytes/order (separate operations). Required fields: expectedRevision, title nullable in draft, message nullable, resumeStep 1–4, recipients[], radioGroups[], fields[]. Each recipient {id,name,email,role,slot}; field {id,pageId,recipientId,radioGroupId?,type,rect:{x,y,width,height},required,label?,properties}; group {id,recipientId,label?,required}. Stable client-generated UUIDs allowed only newly created scoped IDs, cannot claim existing other-document IDs; server validates scope and immutable identity. Deleting recipients/files automatically removes associated fields atomically without additional confirmation. Signer-to-viewer conversion also automatically removes assigned fields. Explicit reassignment remains available before removal or conversion. Incomplete radio groups are permitted in drafts; enforce two options before sending. Draft validation allows incomplete preparation but blocks invalid geometry/role at activation; overlap alone is nonblocking; distinguish warning vs blocking errors per approved rules. Field type-specific payload discriminated union, date-only, text limit, radio group selection, required checkbox true, mark references. Exact length/field-count/request-body bounds and text fitting remain to reconcile before G3. No history persisted.

Example activation:
```json
{"expectedRevision":"12"}
```
Response:
```json
{"data":{"documentId":"<uuid>","snapshotId":"<uuid>","status":"AWAITING","expiresAt":"2026-12-15T10:30:00.000Z","nextAction":"RECIPIENT_INVITATIONS"}}
```
SELF_SIGNING alternative for self-only; response never contains recipient bearer token.

Signing save uses full own value set with expectedRevision, discriminated entries {fieldId,type,value} or {fieldId,type,markId}; radio options represented by selected option(s) validated group-wide; optional blank explicit. Mark application must be explicit, scoped and revision-aware; mark upload is staged and not a saved field value until confirmed value save; unreferenced marks cleaned. Bulk apply only empty same-type own fields by default. Submit references confirmed saved revision and snapshot, no implicit unsaved values. Equivalent already-accepted submission reconciles authorized safe result. Signer sees own values only; viewer no overlays or values; before completion original rendering is authorized but not DRM. Final link separately read-only, 7 days, no raw link returned to owner UI unless separately approved.

Themes: tokens allowlisted 20 editable keys, deterministic server validation; five built-ins code-defined, System not a preset. Create/save/apply atomic when requested; active token edit requires apply; active name-only rename may save without apply; no arbitrary CSS. Theme preference {mode:SYSTEM|PRESET|CUSTOM,presetId?,customThemeId?,revision}; exact exclusive shape. Custom max three, names unique, stale rejection. UI-024 showcase synthetic only, no extra data endpoint.

## 4. Failure and idempotency (API-07)

Use CON-04 scope/fingerprint and same-key replay; no blind retries of mutations. Optimistic conflict 409 REVISION_CONFLICT, IDEMPOTENCY_CONFLICT, INVALID_STATE, ALREADY_SUBMITTED_CONFLICT; 422 VALIDATION_FAILED with safe paths; 429 COOLDOWN/RATE_LIMIT with Retry-After; 404 RESOURCE_UNAVAILABLE conceal inaccessible IDs. 413 UPLOAD_TOO_LARGE; 415 UNSUPPORTED_MEDIA; 422 INVALID_PDF/UNSAFE_PDF; 503 TEMPORARY_UNAVAILABLE. 202 means queued/accepted only, status via existing authorized detail/context/run reads. Upload progress client-side via XHR candidate, abort disconnect triggers staged cleanup not guaranteed cancellation after commit; reconcile idempotent key. Multipart fingerprint and first-draft creation reservation need explicit staging design before implementation (DOC-017 upload reservation assumes document exists; use provisional internal record hidden until first valid acceptance or separate staging schema, proposal not approved). No document exposed before first valid upload. Poll status with bounded backoff, no websocket requirement. No raw secrets in URLs/cache/logs; initial email URL token handling and secure session cookie design WP-0303.

## 5. Approval and remaining artifacts

API-01 conventions/envelopes/errors/versioning and library-owned auth; API-02 owner dashboard/document/list/detail and preparation/upload/configuration; API-03 activation/owner actions/activity/AI; API-04 recipient access/signing/marks/view/final; API-05 theme CRUD/preference/import-export; API-06 notification webhook and operational endpoints; API-07 concurrency/idempotency/error/reconciliation rules.

Batch 05 must reconcile exact request/response schemas, operation IDs, status enums, nullable/required values, error matrix, role/state matrix, field properties and value limits, pagination/date boundaries, initial upload staging discrepancy, physical schema refinements and requirement coverage; produce machine-readable OpenAPI and validate syntax/coverage, with auth/security-dependent operations explicitly pending WP-0303. This draft is not executable OpenAPI and no server/API tests have run. G3 remains pending; no implementation/dependencies/provisioning.


Owner approved API-01–07 without changes at `b6d3d75be1da982e7f868bc31817281ec633ecdf`. [ADR-052–058](decisions/ADR-052-058-api-contracts.md); [DOC-020 validation](database/CONSOLIDATED_VALIDATION.md); [OpenAPI proposal](openapi.json).


## Approved reconciliation — 2026-12-02 IST

45 operations including own-mark content. First upload owner-scoped reservation, nullable document_id until acceptance; no visible empty draft. Historical file/recipient confirmation rules superseded by WP-0404-DRAFT v0.2. Date filters require IANA timezone when supplied, local inclusive dates -> UTC half-open range. Active theme rename only may save without Apply. OpenAPI v0.2 proposal reflects these changes; security schemes, exact payload bounds and independent validation still pending. [ADR-059–064](decisions/ADR-059-064-consolidated-contracts.md).


## Security reconciliation v0.3
46 operations; [DOC-025](security/SECURITY_CONSOLIDATION.md) governs explicit X-Mudra-Access-Context account/guest for recipient document operations, strict allowed Origin and session-bound X-Mudra-CSRF on browser writes, exchange bootstrap custom header and JSON, idempotent guest logout (absent/expired session still origin/custom-header guarded; valid session requires bound token). Owner management detail owner-only; no implicit context fallback. Cookie names, CSRF token issuance and protected PDF range transport remain conditional on pinned feasibility; no unconditional 206 contract until verified. Protected responses no-store. Error wrapper requires error object with code/message/requestId. OpenAPI remains design proposal; no SDK generation or runtime claim.


## CR-001 — Owner-approved overlap amendment (2026-12-06 IST)
No wire shape, route, schema or error-code change. Server activation validates exact saved revision; positive-area overlap alone must not yield validation error or block activation. Owner UI derives advisory warnings from saved field geometry; no extra acknowledgement payload. AI suggestion overlap rejection remains. All other checks unchanged.

## Runtime configuration contract supplement — DOC-029 v0.1
Owner explicitly approved DOC-029 v0.1 CFG-R01–05 and CR-003 v0.1 Option A on 2026-12-11 IST (06:31:05 UTC, conversation), against exact proposal commit `b2753ee00a0fbfc7d0606d0903632e008a6f0d46`. Authorizes isolated local backend prototype with disposable MySQL and synthetic identities only. Executable changes must remain outside main and staging until WP-0402 acceptance and WP-0403 entry. AUTH-T20 hosted proxy/log evidence, F-01/F-02 and applicable F-03 remain binding. No public mount, paid provisioning, numeric product-limit changes or deployment approval.
[Three-operation configuration contract](runtime-configuration.openapi.yaml) and [authorization and admission semantics](RUNTIME_CONFIGURATION.md). Existing domain and identity inventories unchanged; implementation is isolated, not publicly mounted.

<!-- mudra-graph
[
  {
    "id": "DOC-019",
    "type": "document",
    "title": "REST API contracts",
    "edges": [
      {
        "to": "DOC-018",
        "type": "depends_on"
      },
      {
        "to": "DOC-017",
        "type": "depends_on"
      },
      {
        "to": "DOC-015",
        "type": "depends_on"
      },
      {
        "to": "DOC-014",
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


## CR-002 — owner-approved recovery gate amendment
CR-002 v0.1 RCV-01–03 approved by product owner (2026-12-07 IST, 2026-12-06 21:32:51 UTC, explicit go-ahead following review), proposal commit 485e60403e60aca77370abf281d77422d57d6ae0; implementation and F-01/F-02 acceptance remain pending.
See [approved CR-002](../04-planning/PROJECT_STATUS.md#cr-002) for exact contract. The baseline now includes 28 application tables plus four library tables; 46 Mudra REST operations unchanged. Library-owned hashing, token validation and sessions remain; controlled latest-only digest gate, atomic single-use claim, fail-closed ambiguous results, fixed same-origin confirmation and no raw-token logging. No new public payload contract or UI change approved. Historical counts and approvals remain historical. Verify issuance/consumption ordering, expiry, replay, account isolation, delivery, revocation and raw-route bypass before enabling recovery.

## Approved recovery HTTP contract v0.1 — 2026-12-07 IST
Recovery HTTP contract v0.1 HTTP-REC-01–04 explicitly approved by product owner 2026-12-07 IST (2026-12-06 23:11:48 UTC), against proposal commit `f193340cf48f8f0c681f237698dc068122998d7e`. [Exact approved contract](../04-planning/PROJECT_STATUS.md#recovery-http-contract-v01--f-02-review-approved). Four controlled /api/auth recovery/verification operations separate from unchanged 46 /api/v1 operations; token-only fragment, explicit POST confirmation, authenticated verification resend with session-bound CSRF, public bootstrap header and generic responses. No raw library bypass. No schema, scope, visual or paid provider change. Implementation and acceptance pending; F-01/F-02 remain binding.
Separate machine-readable [recovery HTTP contract](auth-recovery.openapi.json); domain OpenAPI inventory unchanged. This supersedes prior statements that no recovery wire contract is approved, not the prohibition on raw library forwarding or activation before acceptance.

## Approved core authentication HTTP contract v0.1 — 2026-12-07 IST
Core authentication HTTP contract v0.1 CORE-01–03 explicitly approved by product owner 2026-12-07 IST (2026-12-07 17:03:27 UTC), against proposal commit `50e7f00034914775a86caa219616723dcdf58da6`. [Exact approved contract](../04-planning/PROJECT_STATUS.md#core-authentication-http-contract-v01--f-02-review-approved). Four controlled core operations, standard safe envelopes, session-bound CSRF bootstrap on existing session read and independent logout; Option A immediate registration/session with narrowly accepted residual duplicate-signup enumeration risk and provisional durable quotas. This exception is limited to signup; generic password recovery and login protections remain mandatory. Four recovery operations and 46 domain operations unchanged. Implementation/acceptance pending; F-01/F-02 remain binding.
Separate [core authentication OpenAPI](auth-core.openapi.json); no new routes. This supersedes earlier provisional flat core DTOs only.

## Approved registered session activity — 2026-12-08 IST

Owner explicitly approved DOC-021 v0.2 SA-01–03 on 2026-12-08 IST (07:55:16 UTC, conversation). SA-01: explicit allowlist of qualifying session activities. SA-02: only admitted, authenticated verification resend extends inactivity in the current identity routes. SA-03: passive requests, rejected requests and background work never extend inactivity. No change to seven-day absolute or 24-hour inactivity limits, independent sessions, payloads, schema or UI. See DOC-021 v0.2 / ADR-067. Only authenticated admitted verification resend touches the clock; existing HTTP envelopes/statuses and OpenAPI operations unchanged. Implementation candidate and F-01/F-02 verification pending.

## Approved sensitive-operation contract v0.1 — RA-01–04

Owner explicitly approved sensitive-operation contract v0.1 RA-01–04 exactly as proposed at `0434546832077d89a132dccd9013ceb0f091b998`, 2026-12-08 IST (08:56:34 UTC, conversation). Current-password proof for this operation, strict verified credential-account POST, rotation/revocation, shared per-user credential guard, safe errors and provisional durable limits. No Google linking approval, new UI, schema, dependency or paid resource. Implementation/acceptance pending; F-01/F-02 remain binding. [Exact approved contract](../04-planning/PROJECT_STATUS.md#reauth-http-v01).

## Approved RT-01 reset-link invalidation v0.1

Owner explicitly approved RT-01 reset-link invalidation v0.1 exactly as proposed at `5a7ddd47a143a4b7ce96515da320ee4c35e4526b`, 2026-12-08 IST (14:52:39 UTC, conversation). Successful authenticated password change atomically consumes outstanding RESET_PASSWORD gate on same pinned credential transaction. Failed change or rollback preserves gate; unrelated accounts, verification purpose and guest grants unaffected; fresh reset remains possible. No schema/UI change; F-01/F-02 acceptance pending. [Exact approved amendment](../04-planning/PROJECT_STATUS.md#identity-reset-link-amendment).

## Approved Google authentication contract v0.1 — GA-01–05

Owner explicitly approved Google authentication contract v0.1 GA-01–05 exactly as proposed at `f4f5e12e76c5983360074a786ea0821225c7cfdc`, 2026-12-08 IST (18:17:37 UTC, conversation). Guarded server authorization-code flow, independent verified claims, authoritative mailbox classification and restricted verification, controlled Google start/callback, minimal provider data, no implicit linking; explicit linking remains disabled until separately reviewed. Sequential execution through WP-0403 within approved scope, mandatory verification at each checkpoint; no public mount before acceptance, paid provisioning, new UI/schema/dependency or waiver of F-01/F-02/F-03. Implementation and verification pending. [Exact approved contract](../04-planning/PROJECT_STATUS.md#google-auth-contract-v01).

The [Google authentication OpenAPI v0.1](auth-google.openapi.json) describes the two owner-approved GA-03 routes. They are separate from the domain, core and recovery operations. The callback accepts bounded Google response metadata and discards it before exchange. The [explicit Google linking contract v0.1](../04-planning/PROJECT_STATUS.md#wp-0402-google-link-contract-v01) is separately approved. Its protected start and shared callback are documented in [Google OpenAPI](auth-google.openapi.json).


## Approved Profile API v0.1 — PROFILE-01/02

The owner approved the exact [profile contract v0.1](../04-planning/PROJECT_STATUS.md#wp-0402-profile-and-linking-review) on 2026-12-09 IST. Read the active account profile with `GET /api/v1/me`. Change only the display name with `PATCH /api/v1/me`, using the exact Origin and session-bound proof from the existing session bootstrap. Both operations support verified and unverified accounts and leave session activity unchanged. The write quota is 30 authenticated attempts per direct peer per 15-minute window. The [domain OpenAPI](openapi.json) records the payload, headers, roles and errors. The separate F-01/F-02 public activation checkpoint remains mandatory.

Owner approval — 2026-12-10 IST (2026-12-09 20:10:14 UTC). The product owner explicitly approved F-02 resolution v0.1 at `219803d8a9ef333512a8b2756a1bff28c1b00203`: F02-A02-P1 Option A, conditional on pinned Better Auth compatibility verification, and F02-A03-P1 safe unexpected logout error mapping. Preserve 12–128 Unicode code points for new credentials and 1–128 for current proof; no application normalization/trimming, no custom hash, no schema/dependency or raw route change. The conditional candidate uses shared Zod schemas and a library-internal 256 UTF-16 unit ceiling; not accepted until real pinned library/MySQL end-to-end and standard CI pass. Unexpected upstream logout errors after valid admission map to 503 TEMPORARY_UNAVAILABLE, except recognized 429; no cookie or claim of revocation. Public auth mount and F-01/F-02 acceptance remain gated. [Approved decision and evidence](../04-planning/PROJECT_STATUS.md#f02-resolution-v01).

## Planned runtime configuration APIs — CFG-03/04 (2026-12-11 IST)
Owner-approved direction only: [CFG-01–10](DEPLOYMENT_STRATEGY.md#runtime-product-limits). Candidate GET limits, restricted PATCH limits and restricted GET history. Superseded by approved DOC-029 v0.1 above; existing 46-operation domain and identity inventories unchanged. Configuration supplement is separately versioned and not mounted.

## DEL v0.1 — proposed API delta (not mounted)

Owner approved the account-deletion and account-bound recipient authorization direction in conversation, 2026-12-16 IST (2026-12-15 19:25:13 UTC). This approves product direction, not an exact technical contract revision, implementation acceptance or deployment. Candidate: authenticated same-origin POST reauthentication initiation and DELETE /api/v1/me for deletion of the session's own account, with session-bound CSRF, strict bounded inputs, safe errors, rate limits and recent purpose-bound single-use proof. Google continuation must bind the original session/account and expected provider identity; callback cannot create/link/switch accounts as a side effect. No deletion on GET; no caller-selected user ID. Define exact success/pending/uncertain outcomes, retries and public allowlist/log labels before implementation. Document APIs must check stored account association, not email equality alone. OpenAPI operation inventory and deployed route allowlist remain unchanged pending exact contract approval.

## DEL v0.2 — identity endpoint candidate

Owner approved the DEL-C01–06 direction as presented at PR #92 commit 902e27128ec7a08a8910bc7fe2b8d0f14a153cd1 on 2026-12-16 IST (2026-12-15 19:31:20 UTC, conversation). This is not approval of the newly specified v0.2 contract or the Google confirmation adjustment below.

See [DEL-P01–06](security/IDENTITY_AND_SESSIONS.md#del-v02--exact-identity-release-candidate-proposed). POST /api/v1/me/deletion/confirmation issues session-bound Google-only email code (202); DELETE /api/v1/me accepts strict password or emailCode proof plus confirmation DELETE, returns 204 only on verified completion, or 202 pending after durable irrevocable intent. All actual OpenAPI, route allowlist, rate/error schema and implementation changes remain gated by v0.2 approval and feasibility.

## DEL v0.2 — exact approval

Owner explicitly approved DEL v0.2, DEL-P01–06 at `7dd09817f21e615cb82eb7d9b593af81bda2a054` on 2026-12-16 IST (2026-12-15 19:42:03 UTC, conversation). Prior proposal status superseded by exact direction approval; implementation and release acceptance remain separate. DEL-P02 strict request schemas added as isolated primitives; no endpoint or OpenAPI operation activated. Response contracts, admission and rate limits require integration tests.

## Approved retention configuration wire supplement — RET-05

Owner explicitly approved DOC-029 v0.2 RET-01–06 exactly at `b1e7b22bcaf2a663b12d74273368b61277c5d066` (PR #100), 2026-12-16 IST (2026-12-15 21:18:57 UTC, conversation). Implementation and verification authorized within owning work packages and existing release gates. No change to effective defaults or numeric policy; no production migration, public activation or gate waiver.

Public GET limits remains five-key projection; restricted PATCH and history extend to the ten-key policy and version-aware history. Existing auth/CSRF/proof and durable admission controls remain. The current executable v1 OpenAPI is unchanged in isolated batch 01; update it with compatible route/service implementation. [Exact contract](RUNTIME_CONFIGURATION.md#retention-configuration-amendment--doc-029-v02-proposed-scope-approved).


## Local API reference — Scalar

Owner directed API documentation work and approved the easier free self-hosted renderer (Scalar selected), 2026-12-16 IST (00:25:20–00:25:59 UTC, conversation). This is developer tooling only, not a new public API or release approval. Keep existing OpenAPI documents canonical and do not duplicate their schemas. The local server is independent of Express and Vite, binds IPv4 loopback only, checks the Host header, serves only allowlisted files and GET routes, has no proxy or application credentials, and is not part of a production image or route mount. The renderer is version-pinned to @scalar/api-reference 1.88.0; npm retrieves the published package at explicit launch, without lifecycle scripts, and extracts its standalone browser entry to a temporary directory. No application dependency or lockfile changes. No CDN script at page load. Actual package retrieval, browser/CSP compatibility and fresh CI remain verification requirements; registry access failed in the chat environment.

Run from the repository root on Node 24:

```bash
bash scripts/api-docs/start.sh
```

Open http://127.0.0.1:4174/api-docs. Stop with Ctrl+C. For offline reuse of a separately verified bundle, run `node scripts/api-docs/server.mjs /absolute/path/to/scalar.js`. Never pass a bundle from an untrusted source. The launcher fetches the exact version through npm's registry integrity checks; a repository-pinned tarball integrity and independent advisory assessment are not yet recorded. No user should enter real credentials or signing data; examples must be synthetic. The UI is read-only: hide request execution, disable persistence and telemetry, restrict network connections to the local origin with CSP and provide no target API forwarding. Public access requires a separate security/release decision.

| Reference | Operations | Source | Availability |
|---|---:|---|---|
| Domain | 46 | [OpenAPI](openapi.json) | Profile/health implemented at their appropriate compositions; remaining operations are design contracts unless separately verified. Health remains private. |
| Core auth | 5 | [OpenAPI](auth-core.openapi.json) | Identity router supports these paths conditionally; refer to accepted REL-AUTH-01 scope, not current develop as deployed. |
| Recovery / verification | 4 | [OpenAPI](auth-recovery.openapi.json) | Controlled identity composition; acceptance recorded. |
| Google | 3 | [OpenAPI](auth-google.openapi.json) | Controlled Google composition; start, shared callback and explicit link start. |
| Configuration | 3 | [OpenAPI](runtime-configuration.openapi.yaml) | Approved v0.2 specification on develop; staged controlled v2 composition; public activation not inferred. |

Baseline inspected: main `5526fe0429cf6bda7dd21c65b2c14819b99d2297`, develop `9bcf6bfd43d7c8e698640f83dbf931cb50311eaa`. 61 documented operations are not 61 implemented APIs. Source readback: [application composition](../../apps/server/src/app/createApp.ts), [identity router](../../apps/server/src/domains/identity/http-router.ts), [configuration read router](../../apps/server/src/domains/runtime-config/read-router.ts), [configuration admin router](../../apps/server/src/domains/runtime-config/admin-router.ts). Standalone development entrypoint currently mounts health only; identity/configuration are injected in controlled compositions. The public auth preview is an independently recorded release, not a claim that every current source route is publicly mounted. Account deletion and document admission remain in their respective staged workstreams; do not invent or expose missing wire contracts.

Verification: `node --test scripts/api-docs/server.test.mjs` checks all five unchanged spec bytes, method/host/file allowlists, local security headers and synthetic renderer. `bash scripts/api-docs/start.sh --smoke` uses the existing pinned Playwright Chromium installation to render each reference and refuse unexpected outbound/API requests. CI retains independent standards validation of all five specifications and runs the browser rehearsal when reference inputs change. Full semantic operation/status/payload drift detection remains a follow-up: require backend changes to update the relevant approved specification and tests, and reconcile implementation status using actual route and release evidence. No application API changes, production mount or new dependency in the workspace.


### Local API reference verification — 2026-12-16 IST

Exact candidate `c990798f20224f10e70005424d9b4618d6751a54` passed [engineering foundation CI #696](https://github.com/gouthammanigonda/mudra/actions/runs/49683892950), including pinned full preflight/build, two local documentation boundary tests, actual Scalar 1.88.0 Chromium rendering of the five references (`API_DOCS_SCALAR_BROWSER_PASS`), independent validation of all five OpenAPI documents, and existing workspace dependency audit gate. The earlier registry access limitation is superseded for CI only. The standalone renderer is outside the workspace lockfile audit; independent package advisory assessment and exact tarball integrity pin remain outstanding. Semantic route/payload reconciliation and synthetic examples remain follow-up. No production mount or live API tests performed.


### Reference examples and renderer integrity — 2026-12-16 IST

[CI #707](https://github.com/gouthammanigonda/mudra/actions/runs/49687332799) at `335570a1b0c6523b9c0ce4994c568793b624bd3f` passed foundation, actual Scalar browser rendering, five-spec validation and independent npm resolved-tree audit (zero known vulnerabilities reported at execution). This audit is not a bundled-component SBOM. The launcher now pins the exact observed tarball SHA-512, checked before extraction on every launch. Added 30 synthetic request/response examples covering current identity/profile/health and controlled configuration JSON payloads; Google callback remains a redirect contract, not a JSON example. Compared all four JSON documents after removing only added media-type examples against the develop baseline; identical parsed content. Configuration YAML readback differs only by four example lines. No schema, route, authorization or numeric change. Latest combined CI remains required. Future backend feature PRs must maintain approved specifications and status evidence; comprehensive semantic drift checks belong with each feature's contract acceptance. No live requests or production mount.

## DEL-P02 controlled HTTP candidate — 2026-12-16 IST

The two previously approved deletion operations are now represented in canonical OpenAPI: `POST /api/v1/me/deletion/confirmation` and `DELETE /api/v1/me`. This brings the domain specification to 48 operations and the five-reference inventory to 63 (supersedes the earlier 46/61 snapshot on this feature branch only). The approved DEL v0.2 input, same-origin/session CSRF, durable quota, pending/unknown/complete distinctions and account-cookie-only clearing are retained. The shared identity router accepts deletion methods only with explicit controlled composition; current entrypoints supply no deletion recovery dependency. New delivery uses the existing bounded Resend transport without new dependency or provider provisioning. The external ledger and permanent cleanup are still gated, so this is not a deployed or accepted API. New unit and real Express/disposable-MySQL rehearsal cases use isolated external-provider fixtures; actual external delivery, recovery durability, normal session-entrypoint fencing and cleanup remain unverified. Exact-head CI pending.

### PDF-VAL-01 — existing upload error contract

Owner explicitly approved PDF-VAL-01 v0.1 on 2026-12-16 IST (11:40:11 UTC), exactly at `9a4f58266fb488eedf70f24f5e9a2d9f2e1025b2`. QPDF 12.4.3 is the conditional independent structural validation candidate; retain separate encryption/content and geometry gates, immutable original bytes, pinned provenance, security review, isolated non-root/no-network execution, shared admission and measured resource acceptance. No production installation or exact operational budget approval. P0 authority/migration prerequisites unchanged.
No new wire codes. Verified encryption or invalid structure uses INVALID_PDF; verified unsafe content uses UNSAFE_PDF; ambiguous process/dependency/resource errors use TEMPORARY_UNAVAILABLE where appropriate. Never expose raw diagnostics or paths. Structure success is not upload acceptance. Real HTTP tests and Scalar examples pending.

### Upload retry reconciliation — UP-IDEM v0.1 approved

Owner approved UP-I01–04 at `c812f21e546eef8cd730455c460bccca1967e1f6` on 2026-12-17 IST. The two existing upload operations retain the existing Idempotency-Key and error envelope. [DOC-018](database/CONSISTENCY_CONTRACTS.md#up-idem-v01--exact-owner-approval) governs keyed actual-content fingerprint, atomic safe result, current authorization and 24-hour retry/expiry. The earlier pending multipart replay design is resolved by this direction, not runtime evidence. No wire shape change or endpoint activation.

### Theme contract reconciliation (proposed, 2026-12-17 IST)

[THEME-HTTP v0.1](../04-planning/THEME_API_PARALLEL_SLICE.md#theme-http-v01--exact-contract-reconciliation-proposed-not-approved) records the font-family wire/internal mapping discrepancy, schema version, preference initialization/revisions, naming, security and replay choices for separate review. Existing five OpenAPI operations and DOC-019 v0.3 remain unchanged pending exact owner approval.

### THEME-HTTP approval — 2026-12-17 IST

Owner explicitly approved THEME-HTTP v0.1, THEME-HTTP-01–06, on 2026-12-17 IST at exact `3c8dab522ce05754ba9a66e4ecd5c173a80f2196` ([approval](https://github.com/gouthammanigonda/mudra/pull/111#issuecomment-7783848092)). The approved choices authorize eligible implementation; exact migration registration, shared idempotency provider/retention, deletion cleanup, integration and public release remain gated.

## BE-A1-HTTP v0.1 — approved reorder response

Owner approved the narrow reorder response in conversation on 2026-12-18 IST (PR #161, review head `fb1ad668670a345a92d5e31d71f9bc278b7330dc`). For `PUT /api/v1/documents/:id/files/order` only, HTTP 200 returns `{data:{revision,updatedAt,fileIds}}`, where `revision` is the confirmed unsigned decimal string, `updatedAt` is the confirmed UTC millisecond instant, and `fileIds` is the complete ordered array of stable file IDs. The strict request `{expectedRevision,fileIds}` and shared `RevisionResult` remain unchanged for all other operations. Existing CON-01/02/06/07, REQ-005, owner/session/CSRF, draft retention, no-op, and stale conflict behavior remain binding. Controlled composition only; no public activation, schema change, or release approval implied.

## WP-0404-DRAFT v0.2

WP-0404-DRAFT v0.2 — owner-approved business amendment, 2026-12-27 IST. Remove PDFs and their associated fields atomically without additional confirmation; remove recipients and their assigned fields automatically. Allow incomplete radio groups in drafts; enforce at least two options before sending. Preserve LAST-PDF-01 and canonical HTML designs. No entry, migration registration, resource-limit or release approval inferred.

### WP-0404-DRAFT v0.2 — isolated implementation approval

Owner explicitly approved WP-0404-DRAFT v0.2 against `ee5ae39165ddcdb2659953a3183f207413c33a65` on 2026-12-27 IST: isolated backend implementation; DRAFT-01–03 retrieval, persistence and revision handling; provisional limits of 1,048,576 UTF-8 bytes, 500 fields, 250 radio groups and 10 recipients subject to performance validation; automatic removal of assigned fields on signer-to-viewer conversion; disposable testing of 0024–0026 only. Preserve LAST-PDF-01, canonical HTML, WP-0403 acceptance and F-03, account fences and all release gates. Permanent allocation/registration, hosted migration and public activation remain unapproved.
