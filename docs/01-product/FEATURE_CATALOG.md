# Mudra — Feature Catalog

> **Canonical visual references (owner direction, 2026-12-01 IST):** [Design system HTML](../../design-reference/design-system.html) · [All 26 screens — revision 02](../../design-reference/index.html). These two Git-tracked HTML files are the sole current visual source of truth. Approved requirements, business rules, permissions and screen/flow specifications still govern behavior; prototypes do not override them. Historical design-tool artifacts and source-archive copies are not alternative authorities.

- ID: DOC-007
- Work package: WP-0102
- Revision: v0.12
- Approval: Approved — product owner, v0.11 scope plus approved session-only undo/redo amendment in v0.12, 2026-12-01 IST (2026-11-30 UTC; conversation)
- Execution: Done
- Accountable role: Product owner
- Updated: 2026-12-01 (IST; approval metadata only)
- Canonical location: docs/01-product/FEATURE_CATALOG.md
- Governing vision: [DOC-006 v0.3](PRODUCT_VISION.md), approved.

## Scope and reading rules
Module 01 (FEAT-001 and FEAT-002) is approved by the product owner on 2026-11-29 UTC / 2026-11-30 IST, based on v0.2 functional requirements plus the explicit Better Auth decision recorded in v0.3. Module 02 (FEAT-003–007) is approved by the product owner on 2026-11-30 IST (2026-11-29 UTC), based on v0.4 selected requirements and the explicit Option A owner-signing decision recorded in v0.5. Proposed details and open rules remain subject to later review. Module 03 (FEAT-008/009), including the explicit signing submission and recipient privacy interpretations, and the optional AI-assisted field placement amendment to Module 02 (FEAT-005) are approved by the product owner on 2026-11-30 IST (2026-11-30 UTC), based on v0.6. The AI provider, cost and technical architecture are deferred to System Design. Module 04 (FEAT-010–012) selected requirements are approved by the product owner on 2026-11-30 IST (2026-11-30 UTC), based on v0.8. Proposed supporting rules and open details remain subject to later review. Module 05 (FEAT-013–015), including Ant Design with a Mudra-specific design system layer, is approved by the product owner on 2026-12-01 IST (2026-11-30 UTC), based on v0.10. Storybook remains proposed for System Design. All five modules are approved at the selected-requirements level; the consolidated catalog v0.11 is approved by the product owner on 2026-12-01 IST (2026-11-30 UTC). Detailed security rules and configuration still require later review.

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
- Approval: Approved — Module 02, product owner, 2026-11-30 IST; proposed details remain open
- Scope and behavior: Approved owner-selected requirements: multiple PDF files per request; browse and drag-and-drop upload; reorder and remove uploaded files; PDF preview; upload progress, cancellation and retry; automatic save plus explicit manual save as draft. Combined PDF size limit: 25 MB per request. Present files in their chosen order as a continuous multi-page preparation experience (proposed interpretation; physical merge strategy deferred).
- Open: exact byte definition of MB, page/file count limits, encrypted/corrupt PDF handling, upload/storage implementation, autosave timing and conflict/retry behavior. PDF only; no third-party storage integrations proposed.
- Review checks: combined size enforced on client and server; successful reordering/preview; cancellation and retry; draft restoration with persisted file order and fields.
- Related features: FEAT-001
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-004"></a>
## FEAT-004 — Recipient configuration

- Priority: P1 (proposed)
- Approval: Approved — Module 02, product owner, 2026-11-30 IST; proposed details remain open
- Scope and behavior: Approved owner-selected requirements: one HelloSign-inspired recipient configuration screen with add-recipient controls, multiple signers, multiple viewers, and a top-right “I am the signer” option. Each recipient is configured with name, email and role (proposed details carried forward). Parallel signing only; no sequential signing. Do not display separate “Just me”, “Me and others”, or “Others only” selection cards or modes.
- Self-signing remains in scope (approved vision and FEAT-006). Approved Option A: “I am the signer” adds/selects the authenticated owner as a signer while allowing additional signers and viewers in the same unified flow. No exclusive self-sign mode or separate mode-selection step. Owner-only signing can finalize directly.
- Open: exact toggle/button interaction and removal behavior, recipient limits, duplicate email handling, removal/reassignment of fields after recipient changes; viewer access timing is specified in approved FEAT-009.
- Review checks: add multiple signers/viewers on one screen, expose the owner-signing control at top right, owner can be added alongside external signers and viewers; no three-mode selector, no sequential ordering controls, viewers cannot receive editable fields.
- Related features: FEAT-003
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-005"></a>
## FEAT-005 — PDF editor

- Priority: P1 (proposed)
- Approval: Approved — Module 02, product owner, 2026-11-30 IST; proposed details remain open
- Scope and behavior: Approved owner-selected requirements. Field types: Signature, Initials, Name, Date, Email, Text, Checkbox, Radio button. Editor interactions: drag and drop from palette, move fields, four-corner resizing, move fields across pages, page boundary restrictions, undo/redo, copy/paste, multi-select, duplicate, delete, keyboard shortcuts, zoom controls, recipient-based colors, field properties panel and automatic text fitting.
- Excluded/deferred: group/ungroup, field alignment tools and snapping to other fields.
- Approved scope amendment (product owner, 2026-11-30 IST; v0.6): optional AI-assisted initial field detection and placement in the PDF editor. On explicit owner action, analyze PDF pages to identify fillable locations and suggest relevant supported field types (signature, initials, name, date, email, text, checkbox, radio). Place editable field overlays rather than filling values or signing; owner reviews, corrects, assigns recipients and removes suggestions before sending. Manual editor remains available without AI. Safeguards for the approved amendment: page-boundary validation, avoid duplicate placements/overwriting existing fields, undo the generated batch, clear failure/empty states and manual fallback; no silent recipient assignment. No automatic analysis on upload. External processing of document contents requires explicit disclosure and consent; use synthetic demo documents. Open: text/geometry extraction, scanned PDF support, model/provider, cost limits, data retention, accuracy evaluation, confidence thresholds, and exact suggestion UX. No AI dependency selected; provider, cost and technical architecture deferred to System Design.
- Proposed interaction invariants for review: positions remain stable through zoom, resize of viewport and reload; fields remain inside their owning page; recipient assignment persists across edits; one completed gesture is one undoable operation; copying/duplicating creates distinct field identities; viewer cannot own editable fields. Multi-select does not imply persistent grouping. Automatic text fitting must not silently truncate entered values.
- Approved amendment (2026-12-01 IST): FEAT-005 editor undo/redo is in-memory only, maximum 50 operations per editor session; save/autosave preserve history during the session, refresh/tab closure/leaving editor resets both stacks. Resume restores saved fields and properties, not old history. See [REQ-005 and REQ-007](BUSINESS_RULES.md#req-007). No persisted undo/redo history. All other selected features unchanged.
- Open: exact field properties, required/default values, keyboard mappings, in-memory history representation, cross-page movement rules, overlap and minimum field sizes, zoom gestures, text-fitting behavior, radio grouping semantics (distinct from editor group/ungroup), and renderer/coordinate strategy.
- Review checks: exercise all selected field types and interactions, including boundaries, zoom invariance, multi-page placement and undo/redo; excluded editor controls absent.
- Related features: FEAT-003, FEAT-004
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-006"></a>
## FEAT-006 — Self-signing

- Priority: P1 (proposed)
- Approval: Approved — Module 02, product owner, 2026-11-30 IST; proposed details remain open
- Scope and behavior: Approved owner-selected requirements: support self-signing via the “I am the signer” control in FEAT-004; prepare and fill own fields, review and directly finalize a self-only document without emailing a signing invitation to oneself. No separate “Just me” mode-selection screen. The shared preparation/signing components are a proposed reuse strategy, not an approved technical design.
- Open: timing of owner signing when external recipients are also configured (parallel workflow), signature creation methods follow approved FEAT-008; self-signing editor transitions and output finalization rules.
- Review checks: authenticated owner can prepare, sign, review and finalize a self-only document; no mandatory self-invitation.
- Related features: FEAT-005
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-007"></a>
## FEAT-007 — Send request

- Priority: P1 (proposed)
- Approval: Approved — Module 02, product owner, 2026-11-30 IST; proposed details remain open
- Scope and behavior: Approved owner-selected requirements: separate review step, custom document title, custom recipient message and email invitation delivery. Owner sends prepared request to assigned signers and viewers; parallel signing only. Self-only signing uses direct finalization (FEAT-006).
- Proposed pre-send validation: successful PDF upload and saved changes, valid recipient details, at least one signer for requested signing, all fields assigned to eligible signers, no editable viewer fields, and duplicate submission protection. Email provider Resend remains proposed, not approved.
- Open: delivery/retry/failure behavior, message constraints, exact field/recipient validation and lifecycle transitions.
- Review checks: review prepared document and recipients, edit title/message, send valid request, reject invalid configuration, avoid duplicate requests, and show meaningful delivery status.
- Related features: FEAT-005, FEAT-002
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-008"></a>
## FEAT-008 — Recipient signing

- Priority: P1 (proposed)
- Approval: Approved — Module 03, product owner, 2026-11-30 IST; exact v0.6 selections and interpretations
- Scope and behavior: Approved owner-selected requirements: highlight assigned fields; required-field progress indicator; next/previous field navigation; automatically scroll to active field; zoom and page navigation; automatic save and resume signing progress; review before submission; signing completion screen; prevent editing after successful submission.
- Signature creation: typed signature with multiple font styles; drawn signature with mouse and touchscreen support; upload signature image; ink color selection; clear and redraw; preview before applying; reuse signature within the same signing session.
- Excluded/deferred: electronic signing consent as a separate feature; permanently save signature to account profile.
- Other recipients' fields: show read-only placeholders; do not expose unsubmitted values. Approved privacy interpretation: placeholders remain until finalization, with no exposure of other signers' submitted values during signing; detailed visibility rules remain open.
- Supporting requirements: server-side recipient authorization and field validation; isolate autosaved values to the assigned signer; lock submitted values. Approved submission interpretation: no separate consent checkbox/modal, but retain explicit review and Finish Signing action indicating intent to submit; record successful submission. No claim of legal compliance or verified identity.
- Open: signature image limits, fonts/ink choices, initials and field-specific behavior, autosave conflicts/retry, session signature lifetime, concurrent completion and submission idempotency, post-submission access, owner signing timing and any release consent requirements.
- Review checks: selected field interactions across pages, required-field validation, resume own saved values only, signature creation/preview/reuse, privacy of other recipients' drafts and locking after successful submission.
- Related features: FEAT-007
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-009"></a>
## FEAT-009 — Read-only viewing

- Priority: P1 (proposed)
- Approval: Approved — Module 03, product owner, 2026-11-30 IST; exact v0.6 selections and interpretations
- Scope and behavior: Approved owner-selected requirements: read-only PDF viewer, page navigation and zoom, fit-to-page controls, record document viewed event, download finalized PDF. Access both stages: original sent PDF before completion and finalized PDF after successful finalization, subject to valid authorization. No access to unsubmitted signer values. No download action before completion; this is not a guarantee against copying or screenshots.
- Excluded/deferred: download document before completion. Viewer cannot edit or sign, manage recipients or see owner logs. Viewing does not block signing completion.
- Open: viewed-event deduplication, invitation lifetime and finalized access, notification timing and exact document version representation.
- Review checks: authorized viewer can view original and finalized versions at appropriate stages; finalized download works; pre-completion download endpoint/action denied; no editing or signing permissions.
- Related features: FEAT-007
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-010"></a>
## FEAT-010 — Document finalization

- Priority: P1 (proposed)
- Approval: Approved — Module 04, product owner, 2026-11-30 IST; v0.8 selected requirements
- Scope and behavior: Approved owner-selected requirements: preserve original PDFs; automatically generate the final PDF on the backend once all required signers have successfully submitted; embed all submitted field values and flatten Mudra fields into PDF content; verify output integrity; safely retry failed finalization; send completion email notification. Output is a single merged finalized PDF in configured file/page order, independently usable in a normal PDF reader. No manual owner finalization action is required; self-only Finish Signing also triggers backend finalization.
- Excluded/deferred: cryptographic digital signing; no claim that flattened content is tamper-proof or legally certified.
- Proposed supporting rules: keep submitted values locked and originals unchanged; mark Completed only after final output is successfully generated, verified and stored; on failure preserve submissions, retry without asking recipients to sign again, and prevent duplicate final outputs/notifications. Authorized download only after finalization.
- Open: PDF library, exact integrity mechanism (hashing is a candidate, not selected), storage, retries/concurrency, completion notification audience and delivery failure handling, output quality/validation and final access policy.
- Review checks: multi-PDF output order, field placement and quality, original preservation, automatic completion after last required signer (not viewer), self-only completion, failure recovery and final output access.
- Related features: FEAT-003
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-011"></a>
## FEAT-011 — Owner document management

- Priority: P1 (proposed)
- Approval: Approved — Module 04, product owner, 2026-11-30 IST; v0.8 selected requirements
- Scope and behavior: Approved owner-selected requirements: dashboard summary cards and recent documents; All / Owned / Received document lists; search by document title, filter by status and date range, sort by name and date, pagination. Owner-only management of owned documents; received documents retain role-specific access under FEAT-002/008/009.
- Document details: PDF preview, document information, individual recipient statuses, signing progress indicator, original file information and document activity timeline (owner-only).
- Owner preview before completion: show original PDF and field placeholders only until successful finalization, including when individual recipients have submitted; do not expose their submitted or unsubmitted field values in owner management preview. Owner can see recipient statuses/progress; when owner is also a signer, their own assigned values remain accessible in their signing experience per FEAT-006/008. After finalization, show the final PDF subject to authorization.
- Document actions included: resume draft, rename draft, delete draft, duplicate as new draft, manually resend invitation, cancel active signature request, archive completed or cancelled documents, restore archived documents, download finalized PDF.
- Lifecycle included: Draft, Awaiting signatures, Partially signed, Finalizing, Completed, Cancelled, Expired, Finalization failure and recovery. Proposed distinction: document lifecycle, recipient progress, delivery status and archival visibility are independent; archive does not change the signing lifecycle. Viewer activity does not block completion. Finalizing and failure are system processing states; exact UI labels and state transitions remain open.
- Excluded/deferred: filter by recipient, grid/list view switching, bulk document actions, folders/categories, favorites, automatic signature reminders, edit document or recipients after sending, recipient decline/rejection workflow.
- Proposed action boundaries for review: resume/rename/delete drafts only; duplicate as new draft with original files and field configuration, never copy signatures, history or invitation credentials; copying recipient configuration remains open; resend only eligible pending recipients with abuse protection; cancellation stops further signing and preserves history; archive completed/cancelled items without deleting history or revoking recipient access, and restore owner-list visibility; final download only when completed. No permanent deletion of sent documents through the normal UI proposed.
- Open: exact status/action matrix, expiration duration and link expiry distinction, cancellation/expiration races with submission/finalization, resend behavior, duplication recipient options, archive/restore filter design, dashboard count definitions, signer post-submission access, retention/deletion policy and owner-as-signer timing.
- Review checks: permission-aware listing and actions, dashboard/filter/sort/pagination, progress and details, owner preview hides all other signer values until finalization, invalid state changes rejected, archived document restoration, finalized download.
- Related features: FEAT-001, FEAT-003
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-012"></a>
## FEAT-012 — Document activity logs

- Priority: P1 (proposed)
- Approval: Approved — Module 04, product owner, 2026-11-30 IST; v0.8 selected requirements
- Scope and behavior: Approved owner-selected requirements: document-specific activity timeline visible only to document owners. Record document creation/update events, invitation send/delivery events, invitation resend events, document viewed event, signing started event, signature submission event, cancellation/expiration events, finalization success/failure events, and final PDF download event.
- Excluded/deferred: downloadable activity log report.
- Proposed supporting rules: timestamp meaningful business events with document, actor/role and safe metadata; distinguish attempted sends, provider acceptance and confirmed delivery where available; do not claim delivery without reliable evidence. No keystroke/mouse-movement logging or every autosave event; no raw signatures, unsubmitted values, passwords, invitation credentials or unnecessary personal information in logs.
- Open: exact event taxonomy, ordering/deduplication, viewed/download event semantics, update granularity, retention, archive/restore event coverage and append-only/audit implementation.
- Review checks: meaningful lifecycle events recorded and displayed chronologically with actor attribution, owner-only access, no sensitive content or misleading delivery claims.
- Related features: FEAT-011
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-013"></a>
## FEAT-013 — Shared design system

- Priority: P1 (proposed)
- Approval: Approved — Module 05, product owner, 2026-12-01 IST (2026-11-30 UTC); v0.10 selected requirements
- Scope and behavior: Approved owner-selected requirements: centralized design tokens with primitive, semantic and component token hierarchy; reusable UI components; component variants, sizes and states; shared typography components; consistent loading, empty and error states; developer component showcase; component documentation; dark-mode compatible components; accessibility and keyboard navigation.
- Approved UI library direction: Ant Design with a Mudra-specific design system layer. Storybook is a proposed developer showcase tool, to be finalized during System Design; no Storybook dependency approved or installed.
- Responsive scope: responsive authentication and document management; mobile-friendly signing and viewing; desktop-first PDF preparation editor. Full mobile PDF preparation editor is excluded/deferred. Preserve original PDF appearance across themes.
- Accessibility scope: theme contrast validation and prevention of applying inaccessible color combinations; keyboard navigation and accessible component states. Proposed verification target: relevant WCAG AA criteria, with exact checks and exceptions to be specified during design and Business Rules; no compliance certification claim.
- Proposed supporting rules: shared components consume centralized tokens rather than arbitrary screen-specific styling; semantic status meaning, recipient assignment colors, signature ink and PDF coordinates remain independent of arbitrary theme changes; preserve document content and usable layouts.
- Open: exact token taxonomy/naming, component inventory/APIs/variants, fonts, breakpoints, accessibility criteria, Ant Design version and adapter strategy, Storybook decision and test tooling.
- Review checks: shared tokens propagate consistently across representative screens and component states; keyboard navigation, accessible feedback, responsive signing/viewing, and stable PDF rendering across themes.
- Related features: None identified yet
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-014"></a>
## FEAT-014 — Default themes

- Priority: P1 (proposed)
- Approval: Approved — Module 05, product owner, 2026-12-01 IST (2026-11-30 UTC); v0.10 selected requirements
- Scope and behavior: Approved owner-selected requirements: exactly five built-in theme presets including Light and Dark; three additional presets to be designed during UI/UX Design. Follow operating system appearance, instant theme switching, persist selected theme, reset to default theme.
- Recipient theme scope: personal theme for registered users (owner, signer or viewer); Mudra default theme for guest signers/viewers. Do not impose the owner's personal theme on recipients. Preserve original PDF appearance across themes.
- Proposed supporting rules: built-in presets remain immutable; customization starts from a copy, not an overwrite of the preset. System appearance is a preference mode rather than a sixth built-in theme; proposed mapping to Light/Dark. Public authentication screen preference and guest default selection remain open.
- Open: exact five preset names/palettes, default preset, system appearance resolution, public authentication theme behavior, initial-loading fallback and cache synchronization rules.
- Review checks: switch among five built-in presets, follow system appearance, restore selected preference across sessions, reset to default, and enforce personal/guest scope.
- Related features: FEAT-013
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

<a id="feat-015"></a>
## FEAT-015 — Custom theme

- Priority: P1 (proposed)
- Approval: Approved — Module 05, product owner, 2026-12-01 IST (2026-11-30 UTC); v0.10 selected requirements
- Scope and behavior: Approved owner-selected requirements: controlled customization of primary/secondary/accent colors; background/surface colors; text/border colors; success/warning/error/info colors; font family, font size and supported weights; border radius; spacing/component density; shadow presets. Validate contrast and prevent applying inaccessible color combinations.
- Theme Studio and management: live component preview, sample dashboard and form preview, create custom theme from preset, save and apply custom theme, edit and rename, duplicate, delete, reset unsaved changes, reset to base preset, and multiple saved custom themes. Limit: three saved custom themes per registered user; built-in presets are separate from this limit.
- Import/export and persistence: export theme as JSON, import theme from JSON, validate imported theme schema, preview imported theme before saving, theme configuration versioning, backend persistence, browser caching and cross-device theme synchronization.
- Excluded/deferred: individual component token overrides, custom font upload, arbitrary CSS customization, undo/redo theme changes, public theme marketplace, direct theme sharing links.
- Proposed supporting rules: validate allowlisted token keys/types/ranges and contrast on both applicable save/apply/import paths; reject arbitrary executable content; isolate theme preferences to their account. Preview remains separate from active theme until apply. Create/duplicate/import must respect the three-theme limit, including server-side enforcement; proposed behavior is to reject saving a fourth theme until a slot is available. Deleting an active custom theme requires a safe fallback (exact rule TBD). Reset unsaved changes restores last saved values; reset to base preset restores preset values within the custom draft. These operational details remain proposed.
- Open: exact editable token values/ranges, supported fonts/weights/shadows, contrast pair matrix, theme name rules, JSON schema/version migration, save/apply/reset semantics, active-theme deletion fallback, import conflict behavior, cross-device synchronization/conflict resolution and cache invalidation; exact storage architecture deferred to System Design.
- Review checks: create/edit/rename/duplicate/delete up to three custom themes, preview and apply safely, reset behavior, JSON round-trip and malformed/inaccessible import rejection, account isolation, persistence/cross-device recovery, no arbitrary overrides and stable PDF content.
- Related features: FEAT-014
- Verification intent: demonstrate the described behavior and relevant failure/permission states after detailed criteria are approved.

## Cross-cutting boundaries
Owner-only document management; no platform admin, team workspaces, billing, subscriptions, or additional product modules. Server-side per-document authorization, safe file handling, recipient access security, error/loading/empty states, accessibility and verification are required supporting concerns. No real customer documents in public demo. No commercial legal certification claims.

## Consolidated scope review (v0.11)
| Module | Feature IDs | Selected scope |
|---|---|---|
| 01 — Authentication | FEAT-001–002 | Email/password and Google, Better Auth, verified email before initiation, account recovery/profile, registered and restricted guest access |
| 02 — Document initiation and PDF editor | FEAT-003–007 | Multiple PDFs, 25 MB combined, drafts, unified recipient configuration including owner-as-signer, parallel signing, eight field types, advanced manual editing, opt-in AI placement, review/send and self-sign |
| 03 — Recipient experience | FEAT-008–009 | Guided signing, autosave/resume, typed/drawn/uploaded signatures, explicit submission, private field values, original/final viewer access and final-only download |
| 04 — Document management | FEAT-010–012 | Automatic backend finalization to one merged PDF, preserved originals, owner preview placeholders until finalization, dashboard/list/detail/actions/statuses, activity logs and completion email |
| 05 — Design system and theming | FEAT-013–015 | Ant Design with Mudra layer, token hierarchy, developer showcase, five built-in themes, three custom themes per user, controlled customization, JSON import/export, persistence, accessibility and responsive scope |

Cross-module invariants: document ownership and recipient roles are document-specific; no platform admin; viewers never sign or block completion; no post-send editing; owner and other signers cannot see other recipients' values before finalization; owner-as-signer retains access to own assigned values in signing experience. Manual PDF editing remains functional without AI. Theme changes do not alter original PDF content. These summarize approved selected scope; exact operational rules remain open where marked in feature records.

Review boundaries: no commercial SaaS expansion, no cryptographic digital signing or legal certification claims, no full mobile preparation editor, no unrestricted CSS or persistent signature profile. Complete exclusions are recorded in the individual feature records.

Outstanding decisions by next work stage:
- WP-0103 Business Rules: role/state permissions, identity and invitation lifecycle, expiry and cancellation, owner-as-signer timing, field validation, submission/privacy, finalization and action rules, activity events, theme limits/validation/reset and retention rules.
- WP-0104 Requirements Approval: measurable acceptance criteria, traceability, priorities, unresolved blockers and G1 evidence.
- Phase 02 UI/UX Design: flows, screen inventory, responsive behavior, token values, five preset palettes, component states and approved prototype.
- Phase 03 System Design: architecture, schemas/APIs, auth configuration, Resend evaluation, PDF/storage/finalization, AI provider/cost/privacy/accuracy, Ant Design integration, Storybook evaluation, theme persistence/cache, security and testing.
- No application implementation is authorized before G2 and G3.

## Owner review topics
1. Account and recipient access: Module 01 approved; Better Auth selected. Detailed configuration and Resend evaluation remain for System Design.
2. Document initiation: owner selections captured in FEAT-003/004/006/007; unified recipient screen, parallel signing, 25 MB combined PDFs, draft and review/send requirements. Module 02 approved; Option A allows owner plus external recipients.
3. PDF editor: Module 02 and optional AI-assisted field detection/placement amendment approved in FEAT-005; provider, cost and technical architecture deferred to System Design. Detailed behavior remains for Business Rules and design.
4. Signing/viewing: Module 03 approved, including explicit submission without separate consent UI and privacy of other signers' values until finalization.
5. Document management: owner selections recorded in FEAT-010–012; automatic backend finalization, single merged final PDF, original-plus-placeholders owner preview until finalization, listing/actions/lifecycle/log scope. Module 04 approved.
6. Theme engine: owner selections recorded in FEAT-013–015; Ant Design with Mudra design system layer, Storybook proposed, five built-in themes, three custom themes per user, controlled tokens, Theme Studio, JSON import/export, persistence and personal/guest scope. Module 05 approved.

All five modules' selected requirements, including the Module 02 AI amendment and Ant Design direction, are approved. Consolidated scope approval of v0.11 and session-only undo/redo amendment in v0.12 are recorded; WP-0102 is complete. Approval of the consolidated catalog does not approve proposed supporting rules, provisional priorities, open technical details or implementation. Resolve detailed behavior in WP-0103 and acceptance criteria in WP-0104; detailed API, database, remaining library choices and screen designs remain deferred.

<!-- mudra-graph
[
  {
    "id": "DOC-007",
    "type": "document",
    "title": "Feature Catalog",
    "edges": [
      {
        "to": "FEAT-001",
        "type": "contains"
      },
      {
        "to": "FEAT-002",
        "type": "contains"
      },
      {
        "to": "FEAT-003",
        "type": "contains"
      },
      {
        "to": "FEAT-004",
        "type": "contains"
      },
      {
        "to": "FEAT-005",
        "type": "contains"
      },
      {
        "to": "FEAT-006",
        "type": "contains"
      },
      {
        "to": "FEAT-007",
        "type": "contains"
      },
      {
        "to": "FEAT-008",
        "type": "contains"
      },
      {
        "to": "FEAT-009",
        "type": "contains"
      },
      {
        "to": "FEAT-010",
        "type": "contains"
      },
      {
        "to": "FEAT-011",
        "type": "contains"
      },
      {
        "to": "FEAT-012",
        "type": "contains"
      },
      {
        "to": "FEAT-013",
        "type": "contains"
      },
      {
        "to": "FEAT-014",
        "type": "contains"
      },
      {
        "to": "FEAT-015",
        "type": "contains"
      }
    ]
  },
  {
    "id": "FEAT-001",
    "type": "feature",
    "title": "Account access",
    "anchor": "feat-001",
    "edges": []
  },
  {
    "id": "FEAT-002",
    "type": "feature",
    "title": "Recipient access",
    "anchor": "feat-002",
    "edges": []
  },
  {
    "id": "FEAT-003",
    "type": "feature",
    "title": "PDF upload and draft",
    "anchor": "feat-003",
    "edges": [
      {
        "to": "FEAT-001",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "FEAT-004",
    "type": "feature",
    "title": "Recipient configuration",
    "anchor": "feat-004",
    "edges": [
      {
        "to": "FEAT-003",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "FEAT-005",
    "type": "feature",
    "title": "PDF editor",
    "anchor": "feat-005",
    "edges": [
      {
        "to": "FEAT-003",
        "type": "relates_to"
      },
      {
        "to": "FEAT-004",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "FEAT-006",
    "type": "feature",
    "title": "Self-signing",
    "anchor": "feat-006",
    "edges": [
      {
        "to": "FEAT-005",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "FEAT-007",
    "type": "feature",
    "title": "Send request",
    "anchor": "feat-007",
    "edges": [
      {
        "to": "FEAT-005",
        "type": "relates_to"
      },
      {
        "to": "FEAT-002",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "FEAT-008",
    "type": "feature",
    "title": "Recipient signing",
    "anchor": "feat-008",
    "edges": [
      {
        "to": "FEAT-007",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "FEAT-009",
    "type": "feature",
    "title": "Read-only viewing",
    "anchor": "feat-009",
    "edges": [
      {
        "to": "FEAT-007",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "FEAT-010",
    "type": "feature",
    "title": "Document finalization",
    "anchor": "feat-010",
    "edges": [
      {
        "to": "FEAT-003",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "FEAT-011",
    "type": "feature",
    "title": "Owner document management",
    "anchor": "feat-011",
    "edges": [
      {
        "to": "FEAT-001",
        "type": "relates_to"
      },
      {
        "to": "FEAT-003",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "FEAT-012",
    "type": "feature",
    "title": "Document activity logs",
    "anchor": "feat-012",
    "edges": [
      {
        "to": "FEAT-011",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "FEAT-013",
    "type": "feature",
    "title": "Shared design system",
    "anchor": "feat-013",
    "edges": []
  },
  {
    "id": "FEAT-014",
    "type": "feature",
    "title": "Default themes",
    "anchor": "feat-014",
    "edges": [
      {
        "to": "FEAT-013",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "FEAT-015",
    "type": "feature",
    "title": "Custom theme",
    "anchor": "feat-015",
    "edges": [
      {
        "to": "FEAT-014",
        "type": "relates_to"
      }
    ]
  }
]
-->

## Account deletion — approved scope direction (DEL v0.1)

Owner approved the account-deletion and account-bound recipient authorization direction in conversation, 2026-12-16 IST (2026-12-15 19:25:13 UTC). This approves product direction, not an exact technical contract revision, implementation acceptance or deployment. FEAT-001/002: permanent self-service account deletion with fresh identity proof and a minimal Profile confirmation; no document-status blockers, recovery period, ownership transfer, separate signing site or historical dashboard reassociation. Existing sent documents, recipient obligations and submitted signatures remain under their original lifecycle and retention. This supersedes earlier scope deferral for future implementation; the live manual support route remains until a separately approved release.
