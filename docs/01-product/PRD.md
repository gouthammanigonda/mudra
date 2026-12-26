# Mudra — Product Requirements and Acceptance Criteria

> **Canonical visual references (owner direction, 2026-12-01 IST):** [Design system HTML](../../design-reference/design-system.html) · [All 26 screens — revision 02](../../design-reference/index.html). These two Git-tracked HTML files are the sole current visual source of truth. Approved requirements, business rules, permissions and screen/flow specifications still govern behavior; prototypes do not override them. Historical design-tool artifacts and source-archive copies are not alternative authorities.

- ID: DOC-009
- Work package: WP-0104
- Revision: v0.3
- Approval: Approved — product owner, exact revision v0.2, 2026-12-01 IST (2026-11-30 UTC; conversation), including all 26 acceptance scenarios, session-only undo/redo, priorities, release scenarios, verification strategy and boundaries.
- Execution: Done
- Accountable role: Product owner
- Updated: 2026-12-06 (IST)
- Canonical location: docs/01-product/PRD.md
- Governing baseline: [DOC-006 Product Vision](PRODUCT_VISION.md), [DOC-007 Feature Catalog v0.12](FEATURE_CATALOG.md), [DOC-008 Business Rules v0.12](BUSINESS_RULES.md), all approved.

## Purpose and scope
This PRD is the acceptance and priority layer over the approved baseline, not a replacement for its detailed rules. All 15 features and 26 requirements remain in scope. Criteria below are approved observable verification scenarios, not executed tests. Where a value is deferred, the relevant design/architecture decision must be approved before implementation and tests finalized. No new feature or dependency approved here.

## Priority policy (approved)
P0 = release-blocking authorization, privacy, data integrity, accessibility validation or lifecycle invariant; P1 = essential approved functionality; P2 = approved enhancement. AI-assisted placement is P2 and may be implemented after manual workflow, but remains approved release scope unless owner explicitly approves a scope amendment. P0 labels apply to critical invariants within the requirement; all approved acceptance criteria remain required for release regardless of priority. Feature priorities in DOC-007 are proposals; this PRD approves requirement-level priorities, not a silent change to feature priorities.

## Acceptance criteria by requirement

| Requirement | Approved priority | Observable acceptance scenarios (all canonical rules apply) |
|---|---|---|
| [REQ-001](BUSINESS_RULES.md#req-001) | P1 | Register with email/password and sign in with Google; verify email before initiating a document; test verification at 24h and reset at 30m, invalid/expired credentials and unverified identity matching; profile and recovery follow supported account type. |
| [REQ-002](BUSINESS_RULES.md#req-002) | P0 | Using owner, signer, viewer, unrelated account and guest fixtures, attempt each document/file/field/action; deny unauthorized access server-side, including changed IDs; other signer values never appear in responses before finalization; owner-as-signer sees own values only in signing context. |
| [REQ-003](BUSINESS_RULES.md#req-003) | P0 | Test link at just before and at 7-day expiry, request at 14 days, resend revocation including derived sessions, final read-only link and reissue; verify no signing after deadline, no cross-recipient access and verified account access independent of expired guest link within allowed state. |
| [REQ-004](BUSINESS_RULES.md#req-004) | P1 | Accept valid PDFs totaling at most 25,000,000 bytes, 10 files and 50 pages; reject one-over boundaries, corrupt/encrypted/non-PDF/unsafe input; preserve successful uploads on failure, support progress/cancel/retry/reorder and duplicate warning. |
| [REQ-005](BUSINESS_RULES.md#req-005) | P1 | Save after first valid upload; after 2s idle autosave latest meaningful edits and restore confirmed field configuration on reopen with empty undo/redo history; simulate save failure and stale revision; reorder preserves page references; removal automatically removes associated fields without additional confirmation; sent configuration immutable. |
| [REQ-006](BUSINESS_RULES.md#req-006) | P1 | Configure up to 10 unique recipients, including owner; reject duplicate normalized emails, viewer assignments and missing required signing mark; remove recipient and assigned fields automatically; signer-to-viewer conversion automatically removes assigned fields; owner control adds once. |
| [REQ-007](BUSINESS_RULES.md#req-007) | P1 | Exercise all eight field types, move/resize four corners, cross-page moves, bounds, zoom, multi-select, copy/paste/duplicate/delete, shortcuts, text fitting, required defaults, radio groups, nonblocking overlap warning (partial/full, same/different signer), edge-touch without warning; save, resume, review and send permitted; all fields independently selectable by keyboard; verify maximum 50 operations per editor session, one gesture/batch per operation, undo/redo autosaves current configuration, explicit save/autosave preserves session history, new edit clears redo, refresh/tab closure/leaving editor resets both stacks, resume saved fields as baseline with empty history, edit restored fields and undo only new operations, prevent invalid references; history is not persisted in backend or browser storage. |
| [REQ-008](BUSINESS_RULES.md#req-008) | P2 | With explicit opt-in and external-processing disclosure/consent, detect supported field candidates; reject invalid/duplicate/overlap/stale results; accept individually/batch and undo batch; no automatic recipient assignment or signing; cancellation/failure/empty results leave manual workflow usable. |
| [REQ-009](BUSINESS_RULES.md#req-009) | P1 | Reject blank/over-120 title, over-1000 message, incomplete uploads/saves and invalid recipients/fields; server revalidates frozen revision; overlap alone never blocks activation, including self-only; invalid bounds, roles and required marks still block; repeated activation yields one request; self-only routes to signing without invitation. |
| [REQ-010](BUSINESS_RULES.md#req-010) | P1 | Navigate own fields by page and position, first incomplete required field, next/previous/direct focus, scroll and zoom; count required radio group once; optional blank allowed, invalid filled optional blocks; 100% never auto-submits; demonstrate mobile signing. |
| [REQ-011](BUSINESS_RULES.md#req-011) | P1 | Validate all eight value types client/server, including whitespace, name 120, email 254, valid DD/MM/YYYY date, text default 500, required checkbox/radio, confirmed marks; changing PDF email never changes identity; no silent truncation or unreadable output. |
| [REQ-012](BUSINESS_RULES.md#req-012) | P1 | Create typed/drawn/uploaded signature and initials, three font styles, black/blue ink, PNG/JPEG up to 2 MB; reject invalid/blank image; preview/apply, reuse within same request after refresh; bulk applies only empty same-type own fields after count/confirmation; preserve previous marks. |
| [REQ-013](BUSINESS_RULES.md#req-013) | P0 | Autosave own values after 2s; retry and resume confirmed state with replacement link; reject stale writes; explicit reviewed Finish Signing locks values once; simulate duplicate submit, lost response and concurrent tab; exactly one submission event, no duplicate finalization. |
| [REQ-014](BUSINESS_RULES.md#req-014) | P1 | Self-only uses normal Step 3 preparation then Step 4 reusable signing, locks after review, no invite; mixed request sends standard invitation to owner and external recipients, parallel signing, viewer-only external recipients still invited; owner submission required when assigned. |
| [REQ-015](BUSINESS_RULES.md#req-015) | P0 | Viewer sees original before completion and final after, no editing or pre-completion download endpoint; signer sees own values and placeholders only; submitted signer read-only while authorized; cancelled/expired access revoked, final access follows retention; viewers never block completion. |
| [REQ-016](BUSINESS_RULES.md#req-016) | P0 | Exercise all approved lifecycle transitions and reject invalid transitions; single signer skips partial; race cancellation/last submission and deadline, only valid committed transition wins; finalization may finish after request deadline; terminal states cannot reopen. |
| [REQ-017](BUSINESS_RULES.md#req-017) | P1 | Verify independent recipient/delivery statuses, no regression on resend, progress excludes viewers; email failure does not revert activation; enforce 60s and 5 per rolling 24h, signed signer replacement read-only, final reissue separate; no false delivery claim. |
| [REQ-018](BUSINESS_RULES.md#req-018) | P1 | Check owner action matrix across all states; duplicate independent draft with fresh identities, original files/recipients/fields only; source purge does not break duplicate; cancel with optional 500-character reason and external notice; archive/restore completed/cancelled without altering recipient access. |
| [REQ-019](BUSINESS_RULES.md#req-019) | P0 | After all signers submit, produce single merged PDF in original order, preserve originals, render all submitted marks in deterministic layer order independent of signing completion order, flatten fields, validate page count/readability/rendering and SHA-256; publish only verified stored output; simulate 3 failed attempts and owner retry with limits, no duplicate output/events; completion emails deduplicated and failure does not revert completion. |
| [REQ-020](BUSINESS_RULES.md#req-020) | P1 | Verify authorized All/Owned/Received lists, dedup, search, sort, date/status filters, archived visibility, four cards and 5 recent, pagination 10/25/50; cancelled/expired received metadata only; simulate 30-day inactive draft and 90-day terminal/failure retention, notice and purge/link boundaries, retry/purge race. |
| [REQ-021](BUSINESS_RULES.md#req-021) | P0 | Verify owner-only newest-first activity timeline and safe actor/time metadata; first view per recipient/version, one submit event, delivery evidence, final download served, archive/restore and reissue; no raw values/tokens/secrets; dedup retries and remove logs with retention. |
| [REQ-022](BUSINESS_RULES.md#req-022) | P1 | Switch five immutable presets and System mode; Light for guests/new accounts/public auth, personal registered appearance across screens; logout restores Light and clears account cache; no owner theme leakage. |
| [REQ-023](BUSINESS_RULES.md#req-023) | P0 | Validate allowlisted tokens and actual derived contrast pairs client/server (4.5:1 normal text, 3:1 applicable large text/UI); keyboard/focus and non-color feedback; invalid save/apply blocked; PDF appearance, field geometry and ink unchanged; numeric ranges and exact pair matrix finalized in UI/UX. |
| [REQ-024](BUSINESS_RULES.md#req-024) | P1 | Create/edit/rename/duplicate/delete/reset custom themes, max three even concurrently, unique trimmed 1–40 names; preview isolated; Save vs Save & Apply, active changes atomic; deleting active falls back to base; reset preserves saved themes. |
| [REQ-025](BUSINESS_RULES.md#req-025) | P1 | Export valid config and round-trip supported tokens; import <=100,000 bytes, reject malformed/unsafe/unknown/future schema, unique name, preview before explicit save; inaccessible preview warns and cannot save/apply; tested migration only, no secrets or silent overwrite. |
| [REQ-026](BUSINESS_RULES.md#req-026) | P1 | Synchronize across two devices on load/reconnect/focus; server authoritative, cache account-scoped; reject stale revision and preserve edits, failure restores confirmed active theme; invalid/missing cache fallback; logout clears cache; no full reload or cross-account flash. |

## End-to-end release scenarios (approved)
1. Self-only: authenticated verified owner uploads multiple synthetic PDFs, prepares fields, reviews, enters Step 4 signing, finishes, receives one verified merged PDF and completion email.
2. Mixed recipients: owner also signer, external guest signer and viewer, standard parallel invitations, autosave/resume, private values, last submission triggers finalization; final access and owner-only timeline.
3. Failure and recovery: invalid uploads, stale draft revision and session-history reset, expired/revoked links, unauthorized reads/writes, delivery failure/resend, duplicate submission, cancellation/deadline race, finalization failure/retry and retention cleanup.
4. Theme showcase: five presets/System, custom theme CRUD/preview/import/export, invalid contrast and concurrency protection, cross-device preference, unchanged PDF and mobile recipient experience.

## Verification and release boundaries
Unit checks for validation/state transitions/coordinate math/token derivation; integration checks for authorization, persistence, atomic operations, expiry, delivery and PDF output; end-to-end checks for above flows; manual visual, keyboard, mobile and PDF quality checks. Exact test IDs, fixtures, tools and performance targets belong to subsequent design/quality work. Use synthetic public demo data only. No commercial parity, payments, workspaces, certified legal compliance, cryptographic signing, sequential signing, post-send edits or full mobile preparation. No application implementation before G2 and G3. No release with unresolved security/data-loss blockers or failed approved criteria unless owner explicitly revises scope through change control.

## G1 readiness checklist
- Product Vision, Feature Catalog, Business Rules approved.
- PRD priorities, acceptance scenarios and release boundaries approved in exact revision v0.2.
- Traceability and documentation checks passed; unresolved design/system decisions are explicitly deferred in DOC-008 and the gate readiness record in [Project Status](../04-planning/PROJECT_STATUS.md).
- G1 remains pending until explicit owner gate approval; UI/UX starts only after G1.


## CR-001 — Owner-approved overlap amendment (2026-12-06 IST)
CR-001 acceptance: test partial/full overlaps, same/different recipients, adjacency, autosave/reload, warning in review, successful otherwise-valid activation and self-only signing, independent focus/navigation, repeatable final layering, and unchanged AI rejection. Verify actual rendering and distinguish intentional overlap from missing/clipped content. No requirement priority or scope removed. Approval recorded in DOC-008.

<!-- mudra-graph
[
  {
    "id": "DOC-009",
    "type": "document",
    "title": "Product Requirements and Acceptance Criteria",
    "edges": [
      {
        "to": "DOC-008",
        "type": "depends_on"
      },
      {
        "to": "DOC-007",
        "type": "depends_on"
      },
      {
        "to": "DOC-006",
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

## DEL v0.1 — acceptance amendment

Owner approved the account-deletion and account-bound recipient authorization direction in conversation, 2026-12-16 IST (2026-12-15 19:25:13 UTC). This approves product direction, not an exact technical contract revision, implementation acceptance or deployment.

P0 acceptance extension to REQ-001/002/003/015–021: password-only, Google-only and linked accounts can delete after fresh proof, including eligible unverified identities with valid proof; no document-status blocker. Verify all sessions and old recovery links fail, same email can register a new account without inheriting historical owner/recipient permissions, unrelated documents and submitted marks remain unchanged, valid independent guest access continues within lifecycle bounds, owned drafts and temporary uploads are safely cleaned, and worker finalization/expiry/purge continues after owner deletion. Verify rollback, repeated requests, login/activation/deletion races, backup-restore deletion replay, scoped cache clearing, accessible confirmation and accurate privacy copy. Identity preview tests precede its incremental release; document-specific acceptance is mandatory before public document activation. No test is claimed executed.

## WP-0404-DRAFT v0.2

WP-0404-DRAFT v0.2 — owner-approved business amendment, 2026-12-27 IST. Remove PDFs and their associated fields atomically without additional confirmation; remove recipients and their assigned fields automatically. Allow incomplete radio groups in drafts; enforce at least two options before sending. Preserve LAST-PDF-01 and canonical HTML designs. No entry, migration registration, resource-limit or release approval inferred.

### WP-0404-DRAFT v0.2 — isolated implementation approval

Owner explicitly approved WP-0404-DRAFT v0.2 against `ee5ae39165ddcdb2659953a3183f207413c33a65` on 2026-12-27 IST: isolated backend implementation; DRAFT-01–03 retrieval, persistence and revision handling; provisional limits of 1,048,576 UTF-8 bytes, 500 fields, 250 radio groups and 10 recipients subject to performance validation; automatic removal of assigned fields on signer-to-viewer conversion; disposable testing of 0024–0026 only. Preserve LAST-PDF-01, canonical HTML, WP-0403 acceptance and F-03, account fences and all release gates. Permanent allocation/registration, hosted migration and public activation remain unapproved.
