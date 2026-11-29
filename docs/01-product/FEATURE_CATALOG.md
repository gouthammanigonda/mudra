# Mudra — Feature Catalog

- ID: DOC-007
- Work package: WP-0102
- Revision: v0.1
- Approval: Proposed; owner review pending
- Execution: In review
- Accountable role: Product owner
- Updated: 2026-11-29 (UTC)
- Canonical location: docs/01-product/FEATURE_CATALOG.md
- Governing vision: [DOC-006 v0.3](PRODUCT_VISION.md), approved.

## Scope and reading rules
The approved vision fixes the audience, owner-only model, self/request signing, signer/viewer access, document status/logs, and default/custom themes. Details marked proposed or TBD are not approved. All catalog priorities are provisional. The catalog groups related records in one file rather than creating unnecessary files. Dependencies below describe conceptual relationships, not implementation scheduling; exact scheduling follows architecture. Final acceptance criteria follow WP-0103 and WP-0104.

<a id="feat-001"></a>
## FEAT-001 — Account access

- Priority: P1 (proposed)
- Approval: Proposed specification
- Scope and behavior: Registered users can access their account and initiate documents. Proposed: sign-up, login, logout and session handling; recovery method TBD.
- Related features: None identified yet
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-002"></a>
## FEAT-002 — Recipient access

- Priority: P1 (proposed)
- Approval: Proposed specification
- Scope and behavior: Assigned signers and viewers can use account access or a restricted invitation link. Identity matching, expiry and revocation TBD.
- Related features: None identified yet
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-003"></a>
## FEAT-003 — PDF upload and draft

- Priority: P1 (proposed)
- Approval: Proposed specification
- Scope and behavior: Owner uploads a PDF and prepares a draft. Proposed: file validation, progress, retry, preview and draft persistence; file count and limits TBD.
- Related features: FEAT-001
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-004"></a>
## FEAT-004 — Recipient configuration

- Priority: P1 (proposed)
- Approval: Proposed specification
- Scope and behavior: Owner assigns signer/viewer recipients for requested signing; self-signing supported. Proposed: name/email and role selection; multiplicity, ordering and mixed self/other flow TBD.
- Related features: FEAT-003
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-005"></a>
## FEAT-005 — PDF editor

- Priority: P1 (proposed)
- Approval: Proposed specification
- Scope and behavior: Owner prepares assigned fields on PDF pages. Proposed: drag/drop, selection, movement, resize, boundary checks, zoom, page navigation and undo/redo; field types and exact interaction scope TBD.
- Related features: FEAT-003, FEAT-004
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-006"></a>
## FEAT-006 — Self-signing

- Priority: P1 (proposed)
- Approval: Proposed specification
- Scope and behavior: Owner fills/signs own prepared document without requiring another signer. Proposed: typed/drawn signature choices; exact signature methods and finalization TBD.
- Related features: FEAT-005
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-007"></a>
## FEAT-007 — Send request

- Priority: P1 (proposed)
- Approval: Proposed specification
- Scope and behavior: Owner sends prepared request; assigned signer receives link and viewer receives read-only access. Proposed: email delivery and send validation; delivery/retry rules TBD.
- Related features: FEAT-005, FEAT-002
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-008"></a>
## FEAT-008 — Recipient signing

- Priority: P1 (proposed)
- Approval: Proposed specification
- Scope and behavior: Signer views document, fills assigned fields and signs. Proposed: required-field validation, consent, progress and submission feedback; exact completion and access rules TBD.
- Related features: FEAT-007
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-009"></a>
## FEAT-009 — Read-only viewing

- Priority: P1 (proposed)
- Approval: Proposed specification
- Scope and behavior: Viewer can view assigned document without changing fields or signing. Timing, available document version and download permissions TBD.
- Related features: FEAT-007
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-010"></a>
## FEAT-010 — Document finalization

- Priority: P1 (proposed)
- Approval: Proposed specification
- Scope and behavior: Proposed necessary supporting capability: generate/preserve completed PDF and make it available to authorized users after signing. Exact output and integrity checks TBD.
- Related features: FEAT-003
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-011"></a>
## FEAT-011 — Owner document management

- Priority: P1 (proposed)
- Approval: Proposed specification
- Scope and behavior: Owner can inspect own documents, statuses and details. Proposed: list, search/filter, draft resume and permitted actions; action/status matrix TBD.
- Related features: FEAT-001, FEAT-003
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-012"></a>
## FEAT-012 — Document activity logs

- Priority: P1 (proposed)
- Approval: Proposed specification
- Scope and behavior: Owner can view activity for own documents only. Proposed: timestamped lifecycle events and actor labels; exact events and privacy rules TBD.
- Related features: FEAT-011
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-013"></a>
## FEAT-013 — Shared design system

- Priority: P1 (proposed)
- Approval: Proposed specification
- Scope and behavior: Proposed frontend foundation: reusable accessible components, semantic design tokens, responsive layouts and documented component states.
- Related features: None identified yet
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-014"></a>
## FEAT-014 — Default themes

- Priority: P1 (proposed)
- Approval: Proposed specification
- Scope and behavior: Provide default theme presets. Proposed: light, dark and possibly one additional preset; number, palette and coverage TBD.
- Related features: FEAT-013
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-015"></a>
## FEAT-015 — Custom theme

- Priority: P1 (proposed)
- Approval: Proposed specification
- Scope and behavior: Provide customizable theme. Proposed: live preview, editable color/typography/radius tokens, save/apply/reset; persistence, validation and import/export TBD.
- Related features: FEAT-014
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

## Cross-cutting boundaries
Owner-only document management; no platform admin, team workspaces, billing, subscriptions, or additional product modules. Server-side per-document authorization, safe file handling, recipient access security, error/loading/empty states, accessibility and verification are required supporting concerns. No real customer documents in public demo. No commercial legal certification claims.

## Owner review topics
1. Account access: preferred login/sign-up experience; password recovery if applicable.
2. Document initiation: single/multiple PDFs, self-only vs self plus other signers, recipient counts/order, draft behavior.
3. PDF editor: field types; drag/drop, resize, undo/redo, copy/paste, grouping, zoom and page navigation; which are essential.
4. Signing/viewing: typed/drawn/uploaded signatures, viewer timing, completion and download rules.
5. Document management: statuses, list filters, allowed actions and log events.
6. Theme engine: default presets, editable values, preview, save/reset, import/export, theme scope and persistence.

No additional product feature is approved by this catalog. Resolve detailed behavior and exclusions with the owner, then record the approved revision before proceeding to WP-0103. Detailed API, database, libraries and screen designs are deferred.
