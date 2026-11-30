# Mudra — Product Requirements and Acceptance Criteria

- ID: DOC-009
- Work package: WP-0104
- Revision: v0.1
- Approval: Proposed — owner review pending
- Execution: In review
- Accountable role: Product owner
- Updated: 2026-12-01 (IST)
- Canonical location: docs/01-product/PRD.md
- Governing baseline: [DOC-006 Product Vision](PRODUCT_VISION.md), [DOC-007 Feature Catalog v0.11](FEATURE_CATALOG.md), [DOC-008 Business Rules v0.10](BUSINESS_RULES.md), all approved.

## Purpose and scope
This PRD is the acceptance and priority layer over the approved baseline, not a replacement for its detailed rules. All 15 features and 26 requirements remain in scope. Criteria below are proposed observable verification scenarios, not executed tests. Where a value is deferred, the relevant design/architecture decision must be approved before implementation and tests finalized. No new feature or dependency approved here.

## Priority policy (proposed)
P0 = release-blocking authorization, privacy, data integrity, accessibility validation or lifecycle invariant; P1 = essential approved functionality; P2 = approved enhancement. AI-assisted placement is P2 and may be implemented after manual workflow, but remains approved release scope unless owner explicitly approves a scope amendment. P0 labels apply to critical invariants within the requirement; all approved acceptance criteria remain required for release regardless of priority. Feature priorities in DOC-007 are proposals; this PRD proposes requirement-level priorities, not a silent change to feature priorities.

## Acceptance criteria by requirement

| Requirement | Proposed priority | Observable acceptance scenarios (all canonical rules apply) |
|---|---|---|
| [REQ-001](BUSINESS_RULES.md#req-001) | P1 | Register with email/password and sign in with Google; verify email before initiating a document; test verification at 24h and reset at 30m, invalid/expired credentials and unverified identity matching; profile and recovery follow supported account type. |
| [REQ-002](BUSINESS_RULES.md#req-002) | P0 | Using owner, signer, viewer, unrelated account and guest fixtures, attempt each document/file/field/action; deny unauthorized access server-side, including changed IDs; other signer values never appear in responses before finalization; owner-as-signer sees own values only in signing context. |
| [REQ-003](BUSINESS_RULES.md#req-003) | P0 | Test link at just before and at 7-day expiry, request at 14 days, resend revocation including derived sessions, final read-only link and reissue; verify no signing after deadline, no cross-recipient access and verified account access independent of expired guest link within allowed state. |
| [REQ-004](BUSINESS_RULES.md#req-004) | P1 | Accept valid PDFs totaling at most 25,000,000 bytes, 10 files and 50 pages; reject one-over boundaries, corrupt/encrypted/non-PDF/unsafe input; preserve successful uploads on failure, support progress/cancel/retry/reorder and duplicate warning. |
| [REQ-005](BUSINESS_RULES.md#req-005) | P1 | Save after first valid upload; after 2s idle autosave latest meaningful edits and restore confirmed revision/history on reopen; simulate save failure and stale revision; reorder preserves page references; removal confirms and removes fields; sent configuration immutable. |
| [REQ-006](BUSINESS_RULES.md#req-006) | P1 | Configure up to 10 unique recipients, including owner; reject duplicate normalized emails, viewer assignments and missing required signing mark; remove/change signer only after explicit reassign/remove; owner control adds once. |
| [REQ-007](BUSINESS_RULES.md#req-007) | P1 | Exercise all eight field types, move/resize four corners, cross-page moves, bounds, zoom, multi-select, copy/paste/duplicate/delete, shortcuts, text fitting, required defaults, radio groups, overlap warning/send block; restore 50-operation undo/redo timeline and position after reload, clear redo on new edit, prevent invalid references. |
| [REQ-008](BUSINESS_RULES.md#req-008) | P2 | With explicit opt-in and external-processing disclosure/consent, detect supported field candidates; reject invalid/duplicate/overlap/stale results; accept individually/batch and undo batch; no automatic recipient assignment or signing; cancellation/failure/empty results leave manual workflow usable. |
| [REQ-009](BUSINESS_RULES.md#req-009) | P1 | Reject blank/over-120 title, over-1000 message, incomplete uploads/saves and invalid recipients/fields; server revalidates frozen revision; repeated activation yields one request; self-only routes to signing without invitation. |
| [REQ-010](BUSINESS_RULES.md#req-010) | P1 | Navigate own fields by page and position, first incomplete required field, next/previous/direct focus, scroll and zoom; count required radio group once; optional blank allowed, invalid filled optional blocks; 100% never auto-submits; demonstrate mobile signing. |
| [REQ-011](BUSINESS_RULES.md#req-011) | P1 | Validate all eight value types client/server, including whitespace, name 120, email 254, valid DD/MM/YYYY date, text default 500, required checkbox/radio, confirmed marks; changing PDF email never changes identity; no silent truncation or unreadable output. |
| [REQ-012](BUSINESS_RULES.md#req-012) | P1 | Create typed/drawn/uploaded signature and initials, three font styles, black/blue ink, PNG/JPEG up to 2 MB; reject invalid/blank image; preview/apply, reuse within same request after refresh; bulk applies only empty same-type own fields after count/confirmation; preserve previous marks. |
| [REQ-013](BUSINESS_RULES.md#req-013) | P0 | Autosave own values after 2s; retry and resume confirmed state with replacement link; reject stale writes; explicit reviewed Finish Signing locks values once; simulate duplicate submit, lost response and concurrent tab; exactly one submission event, no duplicate finalization. |
| [REQ-014](BUSINESS_RULES.md#req-014) | P1 | Self-only uses normal Step 3 preparation then Step 4 reusable signing, locks after review, no invite; mixed request sends standard invitation to owner and external recipients, parallel signing, viewer-only external recipients still invited; owner submission required when assigned. |
| [REQ-015](BUSINESS_RULES.md#req-015) | P0 | Viewer sees original before completion and final after, no editing or pre-completion download endpoint; signer sees own values and placeholders only; submitted signer read-only while authorized; cancelled/expired access revoked, final access follows retention; viewers never block completion. |
| [REQ-016](BUSINESS_RULES.md#req-016) | P0 | Exercise all approved lifecycle transitions and reject invalid transitions; single signer skips partial; race cancellation/last submission and deadline, only valid committed transition wins; finalization may finish after request deadline; terminal states cannot reopen. |
| [REQ-017](BUSINESS_RULES.md#req-017) | P1 | Verify independent recipient/delivery statuses, no regression on resend, progress excludes viewers; email failure does not revert activation; enforce 60s and 5 per rolling 24h, signed signer replacement read-only, final reissue separate; no false delivery claim. |
| [REQ-018](BUSINESS_RULES.md#req-018) | P1 | Check owner action matrix across all states; duplicate independent draft with fresh identities, original files/recipients/fields only; source purge does not break duplicate; cancel with optional 500-character reason and external notice; archive/restore completed/cancelled without altering recipient access. |
| [REQ-019](BUSINESS_RULES.md#req-019) | P0 | After all signers submit, produce single merged PDF in original order, preserve originals, render submitted marks, flatten fields, validate page count/readability/rendering and SHA-256; publish only verified stored output; simulate 3 failed attempts and owner retry with limits, no duplicate output/events; completion emails deduplicated and failure does not revert completion. |
| [REQ-020](BUSINESS_RULES.md#req-020) | P1 | Verify authorized All/Owned/Received lists, dedup, search, sort, date/status filters, archived visibility, four cards and 5 recent, pagination 10/25/50; cancelled/expired received metadata only; simulate 30-day inactive draft and 90-day terminal/failure retention, notice and purge/link boundaries, retry/purge race. |
| [REQ-021](BUSINESS_RULES.md#req-021) | P0 | Verify owner-only newest-first activity timeline and safe actor/time metadata; first view per recipient/version, one submit event, delivery evidence, final download served, archive/restore and reissue; no raw values/tokens/secrets; dedup retries and remove logs with retention. |
| [REQ-022](BUSINESS_RULES.md#req-022) | P1 | Switch five immutable presets and System mode; Light for guests/new accounts/public auth, personal registered appearance across screens; logout restores Light and clears account cache; no owner theme leakage. |
| [REQ-023](BUSINESS_RULES.md#req-023) | P0 | Validate allowlisted tokens and actual derived contrast pairs client/server (4.5:1 normal text, 3:1 applicable large text/UI); keyboard/focus and non-color feedback; invalid save/apply blocked; PDF appearance, field geometry and ink unchanged; numeric ranges and exact pair matrix finalized in UI/UX. |
| [REQ-024](BUSINESS_RULES.md#req-024) | P1 | Create/edit/rename/duplicate/delete/reset custom themes, max three even concurrently, unique trimmed 1–40 names; preview isolated; Save vs Save & Apply, active changes atomic; deleting active falls back to base; reset preserves saved themes. |
| [REQ-025](BUSINESS_RULES.md#req-025) | P1 | Export valid config and round-trip supported tokens; import <=100,000 bytes, reject malformed/unsafe/unknown/future schema, unique name, preview before explicit save; inaccessible preview warns and cannot save/apply; tested migration only, no secrets or silent overwrite. |
| [REQ-026](BUSINESS_RULES.md#req-026) | P1 | Synchronize across two devices on load/reconnect/focus; server authoritative, cache account-scoped; reject stale revision and preserve edits, failure restores confirmed active theme; invalid/missing cache fallback; logout clears cache; no full reload or cross-account flash. |

## End-to-end release scenarios (proposed)
1. Self-only: authenticated verified owner uploads multiple synthetic PDFs, prepares fields, reviews, enters Step 4 signing, finishes, receives one verified merged PDF and completion email.
2. Mixed recipients: owner also signer, external guest signer and viewer, standard parallel invitations, autosave/resume, private values, last submission triggers finalization; final access and owner-only timeline.
3. Failure and recovery: invalid uploads, stale draft/history, expired/revoked links, unauthorized reads/writes, delivery failure/resend, duplicate submission, cancellation/deadline race, finalization failure/retry and retention cleanup.
4. Theme showcase: five presets/System, custom theme CRUD/preview/import/export, invalid contrast and concurrency protection, cross-device preference, unchanged PDF and mobile recipient experience.

## Verification and release boundaries
Unit checks for validation/state transitions/coordinate math/token derivation; integration checks for authorization, persistence, atomic operations, expiry, delivery and PDF output; end-to-end checks for above flows; manual visual, keyboard, mobile and PDF quality checks. Exact test IDs, fixtures, tools and performance targets belong to subsequent design/quality work. Use synthetic public demo data only. No commercial parity, payments, workspaces, certified legal compliance, cryptographic signing, sequential signing, post-send edits or full mobile preparation. No application implementation before G2 and G3. No release with unresolved security/data-loss blockers or failed approved criteria unless owner explicitly revises scope through change control.

## G1 readiness checklist
- Product Vision, Feature Catalog, Business Rules approved.
- PRD priorities, acceptance scenarios and release boundaries require owner approval.
- Verify traceability and record unresolved design/system decisions, not assume them resolved.
- G1 remains pending until explicit owner gate approval; UI/UX starts only after G1.
