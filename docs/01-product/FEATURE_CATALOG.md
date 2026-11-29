# Mudra — Feature Catalog

- ID: DOC-007
- Work package: WP-0102
- Revision: v0.4
- Approval: Proposed; owner review pending
- Execution: In review
- Accountable role: Product owner
- Updated: 2026-11-30 (IST)
- Canonical location: docs/01-product/FEATURE_CATALOG.md
- Governing vision: [DOC-006 v0.3](PRODUCT_VISION.md), approved.

## Scope and reading rules
Module 01 (FEAT-001 and FEAT-002) is approved by the product owner on 2026-11-29 UTC / 2026-11-30 IST, based on v0.2 functional requirements plus the explicit Better Auth decision recorded in v0.3. Module 02 owner selections are recorded in v0.4 and await explicit module approval. Modules 03–05 and the consolidated catalog remain proposed. Detailed security rules and configuration still require later review.

The approved vision fixes the audience, owner-only model, self/request signing, signer/viewer access, document status/logs, and default/custom themes. Details marked proposed or TBD are not approved. All catalog priorities are provisional. The catalog groups related records in one file rather than creating unnecessary files. Dependencies below describe conceptual relationships, not implementation scheduling; exact scheduling follows architecture. Final acceptance criteria follow WP-0103 and WP-0104.

<a id="feat-001"></a>
## FEAT-001 — Account access

- Priority: P1 (proposed)
- Approval: Approved — Module 01, product owner, 2026-11-30 IST
- Scope and behavior: Approved functional requirements: email/password and Google sign-in; registration, login, logout, session handling; verified email required before initiating documents; forgot/reset password for password accounts; view profile, edit name, change password where supported; dashboard shows owned and received documents.
- Approved implementation direction: self-hosted Better Auth within Node.js, MySQL persistence and custom React authentication UI; isolate framework-specific integration in the authentication module. No manual-from-scratch account authentication or external managed identity provider required. Resend is proposed for email delivery, not approved. Better Auth open-source framework has no mandatory software subscription; hosting, database, domain and email costs remain subject to deployment choices. Official references: https://better-auth.com/pricing and https://better-auth.com/docs/basic-usage.
- Preliminary engineering estimates (not commitments; foundation available, custom UI and security checks included, document invitations/authorization excluded): managed 8–16 hours; self-hosted framework 16–32 hours; manual 40–72 hours.
- Selected approach estimate: 16–32 focused working hours (2–4 eight-hour days), conditional on foundation readiness; excludes document invitation/authorization implementation. Not a delivery commitment.
- Open: framework version, schema/session/identity linking architecture, email delivery approval, account deletion and exact profile/recovery UX.
- Related features: None identified yet
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-002"></a>
## FEAT-002 — Recipient access

- Priority: P1 (proposed)
- Approval: Approved — Module 01, product owner, 2026-11-30 IST
- Scope and behavior: Approved functional requirements: assigned signers and viewers can use an account or secure invitation link without mandatory registration or additional email OTP. Registered recipients can access assigned received documents; account-to-recipient matching must use verified identity. Guest access is restricted to the assigned document and role; no owner dashboard, unrelated documents, settings or owner logs. Server enforces role, document state, validity, expiry and revocation. Possession of a link does not prove the intended recipient signed; document this limitation and use synthetic demo documents.
- Open: invitation token/session design, expiry duration, revocation and completion behavior, account linking and exact permission rules (Business Rules/System Design).
- Related features: None identified yet
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-003"></a>
## FEAT-003 — PDF upload and draft

- Priority: P1 (proposed)
- Approval: Proposed specification
- Scope and behavior: Owner-selected requirements pending Module 02 approval: multiple PDF files per request; browse and drag-and-drop upload; reorder and remove uploaded files; PDF preview; upload progress, cancellation and retry; automatic save plus explicit manual save as draft. Combined PDF size limit: 25 MB per request. Present files in their chosen order as a continuous multi-page preparation experience (proposed interpretation; physical merge strategy deferred).
- Open: exact byte definition of MB, page/file count limits, encrypted/corrupt PDF handling, upload/storage implementation, autosave timing and conflict/retry behavior. PDF only; no third-party storage integrations proposed.
- Review checks: combined size enforced on client and server; successful reordering/preview; cancellation and retry; draft restoration with persisted file order and fields.
- Related features: FEAT-001
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-004"></a>
## FEAT-004 — Recipient configuration

- Priority: P1 (proposed)
- Approval: Proposed specification
- Scope and behavior: Owner-selected requirements pending Module 02 approval: one HelloSign-inspired recipient configuration screen with add-recipient controls, multiple signers, multiple viewers, and a top-right “I am the signer” option. Each recipient is configured with name, email and role (proposed details carried forward). Parallel signing only; no sequential signing. Do not display separate “Just me”, “Me and others”, or “Others only” selection cards or modes.
- Self-signing remains in scope (approved vision and FEAT-006). Proposed interpretation for review: “I am the signer” adds/selects the authenticated owner as a signer in the unified flow, without introducing a separate mode-selection step; owner-only signing can finalize directly. Whether the control permits additional signers/viewers, or switches to an exclusive self-sign flow, is not yet specified. Do not silently assume either behavior.
- Open: exact toggle/button behavior, owner plus external recipient combinations, recipient limits, duplicate email handling, removal/reassignment of fields after recipient changes, and viewer access timing.
- Review checks: add multiple signers/viewers on one screen, expose the owner-signing control at top right, no three-mode selector, no sequential ordering controls, viewers cannot receive editable fields.
- Related features: FEAT-003
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-005"></a>
## FEAT-005 — PDF editor

- Priority: P1 (proposed)
- Approval: Proposed specification
- Scope and behavior: Owner-selected requirements pending Module 02 approval. Field types: Signature, Initials, Name, Date, Email, Text, Checkbox, Radio button. Editor interactions: drag and drop from palette, move fields, four-corner resizing, move fields across pages, page boundary restrictions, undo/redo, copy/paste, multi-select, duplicate, delete, keyboard shortcuts, zoom controls, recipient-based colors, field properties panel and automatic text fitting.
- Excluded/deferred: group/ungroup, field alignment tools and snapping to other fields.
- Proposed interaction invariants for review: positions remain stable through zoom, resize of viewport and reload; fields remain inside their owning page; recipient assignment persists across edits; one completed gesture is one undoable operation; copying/duplicating creates distinct field identities; viewer cannot own editable fields. Multi-select does not imply persistent grouping. Automatic text fitting must not silently truncate entered values.
- Open: exact field properties, required/default values, keyboard mappings, undo history limits and persistence, cross-page movement rules, overlap and minimum field sizes, zoom gestures, text-fitting behavior, radio grouping semantics (distinct from editor group/ungroup), and renderer/coordinate strategy.
- Review checks: exercise all selected field types and interactions, including boundaries, zoom invariance, multi-page placement and undo/redo; excluded editor controls absent.
- Related features: FEAT-003, FEAT-004
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-006"></a>
## FEAT-006 — Self-signing

- Priority: P1 (proposed)
- Approval: Proposed specification
- Scope and behavior: Owner-selected requirements pending Module 02 approval: support self-signing via the “I am the signer” control in FEAT-004; prepare and fill own fields, review and directly finalize a self-only document without emailing a signing invitation to oneself. No separate “Just me” mode-selection screen. The shared preparation/signing components are a proposed reuse strategy, not an approved technical design.
- Open: exact behavior when external recipients are also configured, signature creation methods (Module 03), self-signing editor transitions and output finalization rules.
- Review checks: authenticated owner can prepare, sign, review and finalize a self-only document; no mandatory self-invitation.
- Related features: FEAT-005
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-007"></a>
## FEAT-007 — Send request

- Priority: P1 (proposed)
- Approval: Proposed specification
- Scope and behavior: Owner-selected requirements pending Module 02 approval: separate review step, custom document title, custom recipient message and email invitation delivery. Owner sends prepared request to assigned signers and viewers; parallel signing only. Self-only signing uses direct finalization (FEAT-006).
- Proposed pre-send validation: successful PDF upload and saved changes, valid recipient details, at least one signer for requested signing, all fields assigned to eligible signers, no editable viewer fields, and duplicate submission protection. Email provider Resend remains proposed, not approved.
- Open: delivery/retry/failure behavior, message constraints, exact field/recipient validation and lifecycle transitions.
- Review checks: review prepared document and recipients, edit title/message, send valid request, reject invalid configuration, avoid duplicate requests, and show meaningful delivery status.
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
1. Account and recipient access: Module 01 approved; Better Auth selected. Detailed configuration and Resend evaluation remain for System Design.
2. Document initiation: owner selections captured in FEAT-003/004/006/007; unified recipient screen, parallel signing, 25 MB combined PDFs, draft and review/send requirements. Module 02 approval pending. Exact owner-signing control semantics remain open.
3. PDF editor: eight field types and selected interaction scope captured in FEAT-005; detailed behavior remains for Business Rules and design. Module 02 approval pending.
4. Signing/viewing: typed/drawn/uploaded signatures, viewer timing, completion and download rules.
5. Document management: statuses, list filters, allowed actions and log events.
6. Theme engine: default presets, editable values, preview, save/reset, import/export, theme scope and persistence.

Except the approved Module 01 requirements and framework selection, no additional product feature is approved by this catalog. Resolve detailed behavior and exclusions with the owner, then record the approved revision before proceeding to WP-0103. Detailed API, database, remaining library choices and screen designs are deferred.
