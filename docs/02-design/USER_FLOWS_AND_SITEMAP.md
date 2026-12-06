# Mudra — User Flows and Sitemap

> **Canonical visual references (owner direction, 2026-12-01 IST):** [Design system HTML](../../design-reference/design-system.html) · [All 26 screens — revision 02](../../design-reference/index.html). These two Git-tracked HTML files are the sole current visual source of truth. Approved requirements, business rules, permissions and screen/flow specifications still govern behavior; prototypes do not override them. Historical design-tool artifacts and source-archive copies are not alternative authorities.

- ID: DOC-010
- Work package: WP-0201
- Revision: v0.2
- Approval: Approved — product owner, exact revision v0.2, 2026-12-01 IST (2026-11-30 UTC; conversation); all 26 screen/surface records, 10 journeys and nine selections; main application navigation expressly deferred to WP-0202.
- Execution: Done
- Accountable role: Product owner
- Updated: 2026-12-01 (IST)
- Canonical location: docs/02-design/USER_FLOWS_AND_SITEMAP.md
- Governing baseline: [Product Vision](../01-product/PRODUCT_VISION.md), [Feature Catalog](../01-product/FEATURE_CATALOG.md), [Business Rules](../01-product/BUSINESS_RULES.md), [PRD](../01-product/PRD.md), approved at G1.

## Scope
Information architecture and user journeys only. Screen IDs include full pages, contextual views and shared states; not every ID is a separate route or page. Route strings are conceptual navigation labels, not API contracts or approved implementation paths; accessRef/token handling and secure URL strategy deferred. No wireframe, visual style, dependency or application code approved here. Canonical business rules govern every interaction.

## Sitemap (approved, subject to explicit deferrals)
```text
Mudra
├── Public account access
│   ├── Sign in / Register / Verify email
│   └── Forgot password / Reset password
├── Registered application shell
│   ├── Dashboard
│   ├── Documents (All / Owned / Received; archive filter)
│   │   └── Owner details (preview, recipients, timeline, actions)
│   ├── New document / Resume draft
│   │   ├── Step 1 Upload PDFs
│   │   ├── Step 2 Recipients
│   │   ├── Step 3 PDF editor + configuration review
│   │   └── Step 4 Send request OR self-only signing
│   └── Account settings
│       ├── Profile
│       └── Appearance / Theme Studio
├── Recipient workspace (invitation or verified Received entry)
│   ├── Access resolution
│   ├── Signing / Signature dialog / Review / Submitted waiting
│   └── Read-only viewer / Final PDF
├── Developer component showcase (tooling/access TBD)
└── Contextual unavailable and shared feedback states
```

## Navigation and access rules (approved, subject to explicit deferrals)
- Registered shell: Dashboard, Documents, document creation and account settings remain required destinations. Main navigation organization, primary action placement, sidebar/topbar and account-menu layout are explicitly deferred to WP-0202 wireframes for owner review; the sitemap is a functional inventory, not a finalized navigation menu. Appearance remains inside Settings. Unverified account cannot initiate; follow REQ-001 restricted account actions. Dashboard/document data only when authorized; guest never enters owner shell.
- Owner details and recipient workspace remain distinct, even for same owner-as-signer. Received entry resolves assigned role/state instead of opening management details. All list deduplicates owner+recipient record; owner management action and own signing action remain distinguishable.
- Preparation uses four numbered steps; review is a contextual checkpoint before activation, not a fifth step. Before activation, back navigation may edit saved configuration. Self-only Step 4 replaces email composition; validate title before entering signing and lock at explicit transition. Owner plus any external recipient uses normal send. Save/exit does not send; leaving editor clears session history only. Resume returns to last valid preparation step, with ability to navigate earlier unlocked steps; exact resume marker persistence deferred.
- Recipient workspace uses minimal document context, page/zoom controls, progress and own fields; guest no settings/dashboard; registered personal theme vs guest Light. Submitted and finalizing states read-only per rules; cancelled/expired/invalid links safe unavailable. Completed final access only; no unfinished PDF download. Guest link possession is not proof of intended signer identity.
- Mobile auth/management/sign/view supported; preparation desktop-first, show guidance to use a larger screen rather than silently breaking controls. Exact breakpoint and keyboard/focus behavior in wireframes/design system. No new full mobile editor scope.

## Screen inventory (approved, subject to explicit deferrals)
<a id="ui-001"></a>
### UI-001 — Sign in
- Context/roles: Public
- Conceptual route or surface: `/login`
- Requirements: [REQ-001](../01-product/BUSINESS_RULES.md#req-001), [REQ-003](../01-product/BUSINESS_RULES.md#req-003)
- Behavior/states: Email/password, Google, recovery and registration links; valid invitation context restored only after verified matching identity.

<a id="ui-002"></a>
### UI-002 — Register
- Context/roles: Public
- Conceptual route or surface: `/register`
- Requirements: [REQ-001](../01-product/BUSINESS_RULES.md#req-001)
- Behavior/states: Name, email, password, Google; verification handoff; no forced guest registration.

<a id="ui-003"></a>
### UI-003 — Verify email
- Context/roles: Account/public verification context
- Conceptual route or surface: `/verify-email`
- Requirements: [REQ-001](../01-product/BUSINESS_RULES.md#req-001)
- Behavior/states: Pending, verification success/expired/invalid, resend and sign-in continuation; no initiation while unverified.

<a id="ui-004"></a>
### UI-004 — Forgot password
- Context/roles: Public
- Conceptual route or surface: `/forgot-password`
- Requirements: [REQ-001](../01-product/BUSINESS_RULES.md#req-001)
- Behavior/states: Email request, safe generic response, retry.

<a id="ui-005"></a>
### UI-005 — Reset password
- Context/roles: Valid recovery context
- Conceptual route or surface: `/reset-password`
- Requirements: [REQ-001](../01-product/BUSINESS_RULES.md#req-001)
- Behavior/states: New password, expired/invalid link, success; password accounts only.

<a id="ui-006"></a>
### UI-006 — Dashboard
- Context/roles: Registered account
- Conceptual route or surface: `/dashboard`
- Requirements: [REQ-001](../01-product/BUSINESS_RULES.md#req-001), [REQ-020](../01-product/BUSINESS_RULES.md#req-020)
- Behavior/states: Four summary cards, five recent documents, new document; unverified initiation blocked; account-owned/received data only.

<a id="ui-007"></a>
### UI-007 — Documents
- Context/roles: Registered account
- Conceptual route or surface: `/documents`
- Requirements: [REQ-002](../01-product/BUSINESS_RULES.md#req-002), [REQ-017](../01-product/BUSINESS_RULES.md#req-017), [REQ-018](../01-product/BUSINESS_RULES.md#req-018), [REQ-020](../01-product/BUSINESS_RULES.md#req-020)
- Behavior/states: All/Owned/Received, search, filters, sort, pagination, owner archive filter, role/state actions; cancelled/expired received metadata only.

<a id="ui-008"></a>
### UI-008 — Document details
- Context/roles: Owner
- Conceptual route or surface: `/documents/:documentId`
- Requirements: [REQ-002](../01-product/BUSINESS_RULES.md#req-002), [REQ-015](../01-product/BUSINESS_RULES.md#req-015), [REQ-016](../01-product/BUSINESS_RULES.md#req-016), [REQ-017](../01-product/BUSINESS_RULES.md#req-017), [REQ-018](../01-product/BUSINESS_RULES.md#req-018), [REQ-019](../01-product/BUSINESS_RULES.md#req-019), [REQ-020](../01-product/BUSINESS_RULES.md#req-020), [REQ-021](../01-product/BUSINESS_RULES.md#req-021)
- Behavior/states: Original + placeholders until completed; final PDF then available; recipient progress/delivery, metadata, activity timeline; status-specific actions and confirmations.

<a id="ui-009"></a>
### UI-009 — Profile and account settings
- Context/roles: Registered account
- Conceptual route or surface: `/settings/profile`
- Requirements: [REQ-001](../01-product/BUSINESS_RULES.md#req-001)
- Behavior/states: View profile, edit name, change password where supported; logout via account menu.

<a id="ui-010"></a>
### UI-010 — Upload PDFs — Step 1
- Context/roles: Verified owner
- Conceptual route or surface: `/prepare/:draftId/upload`
- Requirements: [REQ-004](../01-product/BUSINESS_RULES.md#req-004), [REQ-005](../01-product/BUSINESS_RULES.md#req-005)
- Behavior/states: Browse/drop, progress/cancel/retry, preview/reorder/remove; 25 MB/10 files/50 pages; initial new-document entry before draft ID.

<a id="ui-011"></a>
### UI-011 — Recipients — Step 2
- Context/roles: Verified owner
- Conceptual route or surface: `/prepare/:draftId/recipients`
- Requirements: [REQ-005](../01-product/BUSINESS_RULES.md#req-005), [REQ-006](../01-product/BUSINESS_RULES.md#req-006), [REQ-014](../01-product/BUSINESS_RULES.md#req-014)
- Behavior/states: Unified list, name/email/role, I am the signer top-right, no mode cards; validate assignments and changes.

<a id="ui-012"></a>
### UI-012 — PDF preparation — Step 3
- Context/roles: Verified owner
- Conceptual route or surface: `/prepare/:draftId/editor`
- Requirements: [REQ-005](../01-product/BUSINESS_RULES.md#req-005), [REQ-006](../01-product/BUSINESS_RULES.md#req-006), [REQ-007](../01-product/BUSINESS_RULES.md#req-007), [REQ-008](../01-product/BUSINESS_RULES.md#req-008), [REQ-009](../01-product/BUSINESS_RULES.md#req-009)
- Behavior/states: Field palette, canvas/pages, properties, recipient assignments, zoom, session-only undo/redo, AI suggestions; save status, leave warning, validation/review entry; desktop-first.

<a id="ui-013"></a>
### UI-013 — Configuration review
- Context/roles: Verified owner
- Conceptual route or surface: `Within preparation flow`
- Requirements: [REQ-009](../01-product/BUSINESS_RULES.md#req-009), [REQ-014](../01-product/BUSINESS_RULES.md#req-014)
- Behavior/states: Review files/recipients/fields/title and issues before activation; editable return before lock; proposed review panel/dialog, not independent numbered step.

<a id="ui-014"></a>
### UI-014 — Send request — Step 4
- Context/roles: Verified owner with external recipients
- Conceptual route or surface: `/prepare/:draftId/send`
- Requirements: [REQ-009](../01-product/BUSINESS_RULES.md#req-009), [REQ-014](../01-product/BUSINESS_RULES.md#req-014), [REQ-017](../01-product/BUSINESS_RULES.md#req-017)
- Behavior/states: Title/message, review confirmation, send once, failure keeps draft; delivery errors separate; standard invitation for owner if assigned.

<a id="ui-015"></a>
### UI-015 — Request sent confirmation
- Context/roles: Owner
- Conceptual route or surface: `Within send flow`
- Requirements: [REQ-009](../01-product/BUSINESS_RULES.md#req-009), [REQ-017](../01-product/BUSINESS_RULES.md#req-017), [REQ-020](../01-product/BUSINESS_RULES.md#req-020)
- Behavior/states: Activation success, delivery pending/failed status, go to details/dashboard; no false delivered claim.

<a id="ui-016"></a>
### UI-016 — Recipient access resolution
- Context/roles: Invitation context / verified account
- Conceptual route or surface: `/invite/:token (conceptual)`
- Requirements: [REQ-001](../01-product/BUSINESS_RULES.md#req-001), [REQ-002](../01-product/BUSINESS_RULES.md#req-002), [REQ-003](../01-product/BUSINESS_RULES.md#req-003), [REQ-015](../01-product/BUSINESS_RULES.md#req-015)
- Behavior/states: Resolve valid document/role/state, use guest access without mandatory login; verified matched registered access optional; expired/revoked/invalid states safe, no unrelated data.

<a id="ui-017"></a>
### UI-017 — Signing workspace — recipient or self-only Step 4
- Context/roles: Authorized unsigned signer
- Conceptual route or surface: `/sign/:accessRef`
- Requirements: [REQ-002](../01-product/BUSINESS_RULES.md#req-002), [REQ-003](../01-product/BUSINESS_RULES.md#req-003), [REQ-010](../01-product/BUSINESS_RULES.md#req-010), [REQ-011](../01-product/BUSINESS_RULES.md#req-011), [REQ-012](../01-product/BUSINESS_RULES.md#req-012), [REQ-013](../01-product/BUSINESS_RULES.md#req-013), [REQ-014](../01-product/BUSINESS_RULES.md#req-014)
- Behavior/states: Own values, other placeholders, progress, next/previous, zoom, autosave, review; self-only activated after configuration review; no self-invite; mobile friendly.

<a id="ui-018"></a>
### UI-018 — Signature/initials creation
- Context/roles: Authorized signer
- Conceptual route or surface: `Modal within signing workspace`
- Requirements: [REQ-011](../01-product/BUSINESS_RULES.md#req-011), [REQ-012](../01-product/BUSINESS_RULES.md#req-012)
- Behavior/states: Typed/drawn/uploaded, three styles, two ink colors, preview/confirm, reuse and optional bulk apply safeguards.

<a id="ui-019"></a>
### UI-019 — Signing review
- Context/roles: Authorized unsigned signer
- Conceptual route or surface: `Within signing workspace`
- Requirements: [REQ-010](../01-product/BUSINESS_RULES.md#req-010), [REQ-011](../01-product/BUSINESS_RULES.md#req-011), [REQ-013](../01-product/BUSINESS_RULES.md#req-013)
- Behavior/states: Review own values/issues; navigate to invalid fields; explicit Finish Signing; no separate consent modal; pending/error/reconcile state.

<a id="ui-020"></a>
### UI-020 — Signing completion / waiting
- Context/roles: Authorized submitted signer
- Conceptual route or surface: `Within recipient workspace`
- Requirements: [REQ-013](../01-product/BUSINESS_RULES.md#req-013), [REQ-015](../01-product/BUSINESS_RULES.md#req-015), [REQ-016](../01-product/BUSINESS_RULES.md#req-016), [REQ-019](../01-product/BUSINESS_RULES.md#req-019)
- Behavior/states: Submission confirmed, read own values while valid, waiting/finalizing/failure status; no editing or unfinished download; final access when authorized.

<a id="ui-021"></a>
### UI-021 — Read-only PDF viewer
- Context/roles: Authorized viewer or final recipient
- Conceptual route or surface: `/view/:accessRef`
- Requirements: [REQ-002](../01-product/BUSINESS_RULES.md#req-002), [REQ-003](../01-product/BUSINESS_RULES.md#req-003), [REQ-015](../01-product/BUSINESS_RULES.md#req-015), [REQ-019](../01-product/BUSINESS_RULES.md#req-019)
- Behavior/states: Original for active viewer, final for completed authorized recipient; page/zoom/fit; final download only; no owner logs.

<a id="ui-022"></a>
### UI-022 — Appearance settings
- Context/roles: Registered account
- Conceptual route or surface: `/settings/appearance`
- Requirements: [REQ-022](../01-product/BUSINESS_RULES.md#req-022), [REQ-023](../01-product/BUSINESS_RULES.md#req-023), [REQ-024](../01-product/BUSINESS_RULES.md#req-024), [REQ-026](../01-product/BUSINESS_RULES.md#req-026)
- Behavior/states: Five presets/System, saved themes, apply/reset, create/duplicate/rename/delete/import/export; three custom limit.

<a id="ui-023"></a>
### UI-023 — Theme Studio
- Context/roles: Registered account
- Conceptual route or surface: `/settings/appearance/studio/:themeRef?`
- Requirements: [REQ-023](../01-product/BUSINESS_RULES.md#req-023), [REQ-024](../01-product/BUSINESS_RULES.md#req-024), [REQ-025](../01-product/BUSINESS_RULES.md#req-025), [REQ-026](../01-product/BUSINESS_RULES.md#req-026)
- Behavior/states: Isolated preview, sample dashboard/form, validation, Save/Save & Apply, resets, import preview, conflict/unsaved warning.

<a id="ui-024"></a>
### UI-024 — Developer component showcase
- Context/roles: Developer/demo context
- Conceptual route or surface: `/showcase (proposed)`
- Requirements: [REQ-023](../01-product/BUSINESS_RULES.md#req-023)
- Behavior/states: Reusable component states, variants, sizes, tokens and accessibility examples; no private document data; exact tooling/access during System Design.

<a id="ui-025"></a>
### UI-025 — Access unavailable
- Context/roles: Public/recipient/account context
- Conceptual route or surface: `Contextual error state`
- Requirements: [REQ-001](../01-product/BUSINESS_RULES.md#req-001), [REQ-002](../01-product/BUSINESS_RULES.md#req-002), [REQ-003](../01-product/BUSINESS_RULES.md#req-003), [REQ-015](../01-product/BUSINESS_RULES.md#req-015), [REQ-016](../01-product/BUSINESS_RULES.md#req-016), [REQ-020](../01-product/BUSINESS_RULES.md#req-020)
- Behavior/states: Invalid/expired/revoked/unauthorized/missing/retained-metadata state; avoid leaking document existence; safe return or contact owner for eligible replacement.

<a id="ui-026"></a>
### UI-026 — Global loading/error/empty states
- Context/roles: All applicable contexts
- Conceptual route or surface: `Shared states`
- Requirements: [REQ-005](../01-product/BUSINESS_RULES.md#req-005), [REQ-013](../01-product/BUSINESS_RULES.md#req-013), [REQ-017](../01-product/BUSINESS_RULES.md#req-017), [REQ-019](../01-product/BUSINESS_RULES.md#req-019), [REQ-020](../01-product/BUSINESS_RULES.md#req-020), [REQ-023](../01-product/BUSINESS_RULES.md#req-023), [REQ-026](../01-product/BUSINESS_RULES.md#req-026)
- Behavior/states: Accessible feedback, safe retry, no fake saved/submitted/completed status; responsive and keyboard use.

## User journeys (approved, subject to explicit deferrals)
<a id="flow-001"></a>
### FLOW-001 — Account registration and access
- Screens: [UI-001](#ui-001), [UI-002](#ui-002), [UI-003](#ui-003), [UI-004](#ui-004), [UI-005](#ui-005), [UI-006](#ui-006), [UI-009](#ui-009), [UI-025](#ui-025)
- Requirements: [REQ-001](../01-product/BUSINESS_RULES.md#req-001), [REQ-002](../01-product/BUSINESS_RULES.md#req-002), [REQ-003](../01-product/BUSINESS_RULES.md#req-003)
- Journey: Public sign in/register -> verify email as required -> dashboard; recovery -> reset -> sign in; Google account path; unverified account may use allowed account/recovery/settings only and cannot initiate; verified recipient matching never automatic from unverified identity.

<a id="flow-002"></a>
### FLOW-002 — Owner document preparation
- Screens: [UI-006](#ui-006), [UI-007](#ui-007), [UI-010](#ui-010), [UI-011](#ui-011), [UI-012](#ui-012), [UI-013](#ui-013)
- Requirements: [REQ-004](../01-product/BUSINESS_RULES.md#req-004), [REQ-005](../01-product/BUSINESS_RULES.md#req-005), [REQ-006](../01-product/BUSINESS_RULES.md#req-006), [REQ-007](../01-product/BUSINESS_RULES.md#req-007), [REQ-008](../01-product/BUSINESS_RULES.md#req-008), [REQ-009](../01-product/BUSINESS_RULES.md#req-009)
- Journey: New document -> upload -> recipients -> editor -> review. Back before activation preserves saved config; save and exit -> dashboard/documents -> resume appropriate preparation step (last valid step, as selected). New editor session empty history; existing fields restored. AI detection opt-in, preview, accept/discard, manual fallback.

<a id="flow-003"></a>
### FLOW-003 — External request and owner parallel signing
- Screens: [UI-013](#ui-013), [UI-014](#ui-014), [UI-015](#ui-015), [UI-008](#ui-008), [UI-016](#ui-016), [UI-017](#ui-017)
- Requirements: [REQ-002](../01-product/BUSINESS_RULES.md#req-002), [REQ-003](../01-product/BUSINESS_RULES.md#req-003), [REQ-009](../01-product/BUSINESS_RULES.md#req-009), [REQ-014](../01-product/BUSINESS_RULES.md#req-014), [REQ-016](../01-product/BUSINESS_RULES.md#req-016), [REQ-017](../01-product/BUSINESS_RULES.md#req-017)
- Journey: Review -> Step 4 title/message -> send -> request sent -> owner details. All recipients get appropriate standard invitations; owner included as signer gets same signing path. Delivery failure does not revert activation. Owner may enter own recipient workspace, not see other values in management view.

<a id="flow-004"></a>
### FLOW-004 — Self-only signing
- Screens: [UI-013](#ui-013), [UI-017](#ui-017), [UI-018](#ui-018), [UI-019](#ui-019), [UI-020](#ui-020), [UI-021](#ui-021), [UI-008](#ui-008)
- Requirements: [REQ-009](../01-product/BUSINESS_RULES.md#req-009), [REQ-010](../01-product/BUSINESS_RULES.md#req-010), [REQ-011](../01-product/BUSINESS_RULES.md#req-011), [REQ-012](../01-product/BUSINESS_RULES.md#req-012), [REQ-013](../01-product/BUSINESS_RULES.md#req-013), [REQ-014](../01-product/BUSINESS_RULES.md#req-014), [REQ-015](../01-product/BUSINESS_RULES.md#req-015), [REQ-019](../01-product/BUSINESS_RULES.md#req-019)
- Journey: Review and title validation -> explicit enter Step 4 signing -> lock/activate; no email composition or self-invitation. Fill own fields -> review -> Finish Signing -> finalizing -> completed PDF or recovery. Same signing workspace; no special combined placement/value editor.

<a id="flow-005"></a>
### FLOW-005 — Guest and registered recipient entry
- Screens: [UI-001](#ui-001), [UI-003](#ui-003), [UI-007](#ui-007), [UI-016](#ui-016), [UI-017](#ui-017), [UI-020](#ui-020), [UI-021](#ui-021), [UI-025](#ui-025)
- Requirements: [REQ-001](../01-product/BUSINESS_RULES.md#req-001), [REQ-002](../01-product/BUSINESS_RULES.md#req-002), [REQ-003](../01-product/BUSINESS_RULES.md#req-003), [REQ-013](../01-product/BUSINESS_RULES.md#req-013), [REQ-015](../01-product/BUSINESS_RULES.md#req-015)
- Journey: Email invitation -> resolve access -> role/state appropriate signing/viewer/waiting/final workspace. No registration/OTP required. Registered verified recipient can enter through Received; expired guest link does not disable valid registered access. Invalid/revoked/cancelled/expired -> safe unavailable state, registered received terminal metadata only.

<a id="flow-006"></a>
### FLOW-006 — Recipient signing and submission
- Screens: [UI-017](#ui-017), [UI-018](#ui-018), [UI-019](#ui-019), [UI-020](#ui-020), [UI-021](#ui-021), [UI-025](#ui-025)
- Requirements: [REQ-010](../01-product/BUSINESS_RULES.md#req-010), [REQ-011](../01-product/BUSINESS_RULES.md#req-011), [REQ-012](../01-product/BUSINESS_RULES.md#req-012), [REQ-013](../01-product/BUSINESS_RULES.md#req-013), [REQ-015](../01-product/BUSINESS_RULES.md#req-015), [REQ-016](../01-product/BUSINESS_RULES.md#req-016), [REQ-019](../01-product/BUSINESS_RULES.md#req-019)
- Journey: Navigate own fields, create/apply marks, autosave/resume, review invalid/missing fields -> Finish Signing -> server confirmed submission -> waiting or finalization -> final access. Retry/reconcile lost response; no editing after submission. Viewer does not block completion.

<a id="flow-007"></a>
### FLOW-007 — Viewer and final PDF access
- Screens: [UI-016](#ui-016), [UI-021](#ui-021), [UI-025](#ui-025)
- Requirements: [REQ-002](../01-product/BUSINESS_RULES.md#req-002), [REQ-003](../01-product/BUSINESS_RULES.md#req-003), [REQ-015](../01-product/BUSINESS_RULES.md#req-015), [REQ-019](../01-product/BUSINESS_RULES.md#req-019), [REQ-020](../01-product/BUSINESS_RULES.md#req-020)
- Journey: Authorized viewer sees original before completion, read-only; completed authorized recipient sees final PDF/download; guest final link separate, retention may shorten validity; no pre-completion download.

<a id="flow-008"></a>
### FLOW-008 — Owner management and recovery
- Screens: [UI-006](#ui-006), [UI-007](#ui-007), [UI-008](#ui-008), [UI-010](#ui-010), [UI-025](#ui-025)
- Requirements: [REQ-002](../01-product/BUSINESS_RULES.md#req-002), [REQ-003](../01-product/BUSINESS_RULES.md#req-003), [REQ-016](../01-product/BUSINESS_RULES.md#req-016), [REQ-017](../01-product/BUSINESS_RULES.md#req-017), [REQ-018](../01-product/BUSINESS_RULES.md#req-018), [REQ-019](../01-product/BUSINESS_RULES.md#req-019), [REQ-020](../01-product/BUSINESS_RULES.md#req-020), [REQ-021](../01-product/BUSINESS_RULES.md#req-021)
- Journey: Dashboard/list -> owner details -> eligible resume/rename/delete draft, duplicate, resend, cancel, archive/restore, retry finalization, final download/reissue. Confirm destructive actions; no post-send edit, no expiry extension; activity owner only; terminal received metadata only.

<a id="flow-009"></a>
### FLOW-009 — Appearance and custom themes
- Screens: [UI-009](#ui-009), [UI-022](#ui-022), [UI-023](#ui-023), [UI-026](#ui-026)
- Requirements: [REQ-022](../01-product/BUSINESS_RULES.md#req-022), [REQ-023](../01-product/BUSINESS_RULES.md#req-023), [REQ-024](../01-product/BUSINESS_RULES.md#req-024), [REQ-025](../01-product/BUSINESS_RULES.md#req-025), [REQ-026](../01-product/BUSINESS_RULES.md#req-026)
- Journey: Settings -> appearance -> choose preset/System/custom or Studio -> isolated preview -> validation -> Save or Save & Apply (active token changes together) -> return. Import preview, unique name, max three, delete fallback, reset; sync conflict preserves edits; guests Light.

<a id="flow-010"></a>
### FLOW-010 — Shared components and responsive states
- Screens: [UI-010](#ui-010), [UI-012](#ui-012), [UI-017](#ui-017), [UI-021](#ui-021), [UI-022](#ui-022), [UI-023](#ui-023), [UI-024](#ui-024), [UI-026](#ui-026)
- Requirements: [REQ-007](../01-product/BUSINESS_RULES.md#req-007), [REQ-010](../01-product/BUSINESS_RULES.md#req-010), [REQ-015](../01-product/BUSINESS_RULES.md#req-015), [REQ-022](../01-product/BUSINESS_RULES.md#req-022), [REQ-023](../01-product/BUSINESS_RULES.md#req-023), [REQ-024](../01-product/BUSINESS_RULES.md#req-024), [REQ-026](../01-product/BUSINESS_RULES.md#req-026)
- Journey: Design reusable components with loading/empty/error/disabled/focus states, responsive auth/management and mobile signing/viewing; desktop-first preparation with small-screen guidance rather than full mobile editor; theme never changes PDF content/ink/coordinates.

## Owner selections recorded (2026-12-01 IST)
Selections submitted by product owner (2026-11-30 UTC) against DOC-010 v0.1; remaining screen inventory, sitemap and user journeys approved by product owner in exact revision v0.2, subject to these selections. No additional requirements.

| Decision | Selected behavior |
|---|---|
| Main application navigation | Review during WP-0202 wireframes; no finalized shell/navigation arrangement |
| Appearance settings | Inside Settings |
| Activity timeline | Inside Document Details |
| Configuration review | Contextual checkpoint within four-step flow, not a fifth numbered step |
| Resume saved draft | Return to last valid preparation step; restore saved fields, empty undo/redo history on editor entry |
| Signature and initials creation | Dialog within signing workspace |
| Signing review | Contextual surface within signing workspace |
| Small-screen PDF preparation | Show guidance to use a larger screen |
| Developer component showcase | Separate from normal user navigation |

## Deferred decisions
- WP-0202: compare main navigation arrangements, including access to required Dashboard/Documents/New document/Settings destinations and account actions; obtain owner approval before finalizing. Exact layouts, contextual review panel/dialog choice, responsive breakpoints and interaction details remain open. The signature/initials creation dialog and contextual signing review selections are retained.
- System Design: route contracts, secure access reference/token handling, saved-step marker persistence, showcase tooling/access and other approved technical deferrals. No new product scope or implementation authorization.

## Exit criteria
Owner approves functional sitemap, role-based access/navigation boundaries, screen inventory, journeys and the nine selections; main navigation arrangement remains expressly deferred to WP-0202. All 26 requirements traced to at least one screen and flow; all proposed surfaces trace to approved requirements. Screen/flow records are not implemented or visually approved. Next WP-0202 wireframes only after WP-0201 approval.

<!-- mudra-graph
[
  {
    "id": "DOC-010",
    "type": "document",
    "title": "User Flows and Sitemap",
    "edges": [
      {
        "to": "DOC-009",
        "type": "depends_on"
      },
      {
        "to": "DOC-008",
        "type": "depends_on"
      },
      {
        "to": "UI-001",
        "type": "contains"
      },
      {
        "to": "UI-002",
        "type": "contains"
      },
      {
        "to": "UI-003",
        "type": "contains"
      },
      {
        "to": "UI-004",
        "type": "contains"
      },
      {
        "to": "UI-005",
        "type": "contains"
      },
      {
        "to": "UI-006",
        "type": "contains"
      },
      {
        "to": "UI-007",
        "type": "contains"
      },
      {
        "to": "UI-008",
        "type": "contains"
      },
      {
        "to": "UI-009",
        "type": "contains"
      },
      {
        "to": "UI-010",
        "type": "contains"
      },
      {
        "to": "UI-011",
        "type": "contains"
      },
      {
        "to": "UI-012",
        "type": "contains"
      },
      {
        "to": "UI-013",
        "type": "contains"
      },
      {
        "to": "UI-014",
        "type": "contains"
      },
      {
        "to": "UI-015",
        "type": "contains"
      },
      {
        "to": "UI-016",
        "type": "contains"
      },
      {
        "to": "UI-017",
        "type": "contains"
      },
      {
        "to": "UI-018",
        "type": "contains"
      },
      {
        "to": "UI-019",
        "type": "contains"
      },
      {
        "to": "UI-020",
        "type": "contains"
      },
      {
        "to": "UI-021",
        "type": "contains"
      },
      {
        "to": "UI-022",
        "type": "contains"
      },
      {
        "to": "UI-023",
        "type": "contains"
      },
      {
        "to": "UI-024",
        "type": "contains"
      },
      {
        "to": "UI-025",
        "type": "contains"
      },
      {
        "to": "UI-026",
        "type": "contains"
      },
      {
        "to": "FLOW-001",
        "type": "contains"
      },
      {
        "to": "FLOW-002",
        "type": "contains"
      },
      {
        "to": "FLOW-003",
        "type": "contains"
      },
      {
        "to": "FLOW-004",
        "type": "contains"
      },
      {
        "to": "FLOW-005",
        "type": "contains"
      },
      {
        "to": "FLOW-006",
        "type": "contains"
      },
      {
        "to": "FLOW-007",
        "type": "contains"
      },
      {
        "to": "FLOW-008",
        "type": "contains"
      },
      {
        "to": "FLOW-009",
        "type": "contains"
      },
      {
        "to": "FLOW-010",
        "type": "contains"
      }
    ]
  },
  {
    "id": "UI-001",
    "type": "screen",
    "title": "Sign in",
    "anchor": "ui-001",
    "edges": [
      {
        "to": "REQ-001",
        "type": "relates_to"
      },
      {
        "to": "REQ-003",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "UI-002",
    "type": "screen",
    "title": "Register",
    "anchor": "ui-002",
    "edges": [
      {
        "to": "REQ-001",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "UI-003",
    "type": "screen",
    "title": "Verify email",
    "anchor": "ui-003",
    "edges": [
      {
        "to": "REQ-001",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "UI-004",
    "type": "screen",
    "title": "Forgot password",
    "anchor": "ui-004",
    "edges": [
      {
        "to": "REQ-001",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "UI-005",
    "type": "screen",
    "title": "Reset password",
    "anchor": "ui-005",
    "edges": [
      {
        "to": "REQ-001",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "UI-006",
    "type": "screen",
    "title": "Dashboard",
    "anchor": "ui-006",
    "edges": [
      {
        "to": "REQ-001",
        "type": "relates_to"
      },
      {
        "to": "REQ-020",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "UI-007",
    "type": "screen",
    "title": "Documents",
    "anchor": "ui-007",
    "edges": [
      {
        "to": "REQ-002",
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
        "to": "REQ-020",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "UI-008",
    "type": "screen",
    "title": "Document details",
    "anchor": "ui-008",
    "edges": [
      {
        "to": "REQ-002",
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
      }
    ]
  },
  {
    "id": "UI-009",
    "type": "screen",
    "title": "Profile and account settings",
    "anchor": "ui-009",
    "edges": [
      {
        "to": "REQ-001",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "UI-010",
    "type": "screen",
    "title": "Upload PDFs — Step 1",
    "anchor": "ui-010",
    "edges": [
      {
        "to": "REQ-004",
        "type": "relates_to"
      },
      {
        "to": "REQ-005",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "UI-011",
    "type": "screen",
    "title": "Recipients — Step 2",
    "anchor": "ui-011",
    "edges": [
      {
        "to": "REQ-005",
        "type": "relates_to"
      },
      {
        "to": "REQ-006",
        "type": "relates_to"
      },
      {
        "to": "REQ-014",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "UI-012",
    "type": "screen",
    "title": "PDF preparation — Step 3",
    "anchor": "ui-012",
    "edges": [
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
      }
    ]
  },
  {
    "id": "UI-013",
    "type": "screen",
    "title": "Configuration review",
    "anchor": "ui-013",
    "edges": [
      {
        "to": "REQ-009",
        "type": "relates_to"
      },
      {
        "to": "REQ-014",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "UI-014",
    "type": "screen",
    "title": "Send request — Step 4",
    "anchor": "ui-014",
    "edges": [
      {
        "to": "REQ-009",
        "type": "relates_to"
      },
      {
        "to": "REQ-014",
        "type": "relates_to"
      },
      {
        "to": "REQ-017",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "UI-015",
    "type": "screen",
    "title": "Request sent confirmation",
    "anchor": "ui-015",
    "edges": [
      {
        "to": "REQ-009",
        "type": "relates_to"
      },
      {
        "to": "REQ-017",
        "type": "relates_to"
      },
      {
        "to": "REQ-020",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "UI-016",
    "type": "screen",
    "title": "Recipient access resolution",
    "anchor": "ui-016",
    "edges": [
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
        "to": "REQ-015",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "UI-017",
    "type": "screen",
    "title": "Signing workspace — recipient or self-only Step 4",
    "anchor": "ui-017",
    "edges": [
      {
        "to": "REQ-002",
        "type": "relates_to"
      },
      {
        "to": "REQ-003",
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
      }
    ]
  },
  {
    "id": "UI-018",
    "type": "screen",
    "title": "Signature/initials creation",
    "anchor": "ui-018",
    "edges": [
      {
        "to": "REQ-011",
        "type": "relates_to"
      },
      {
        "to": "REQ-012",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "UI-019",
    "type": "screen",
    "title": "Signing review",
    "anchor": "ui-019",
    "edges": [
      {
        "to": "REQ-010",
        "type": "relates_to"
      },
      {
        "to": "REQ-011",
        "type": "relates_to"
      },
      {
        "to": "REQ-013",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "UI-020",
    "type": "screen",
    "title": "Signing completion / waiting",
    "anchor": "ui-020",
    "edges": [
      {
        "to": "REQ-013",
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
        "to": "REQ-019",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "UI-021",
    "type": "screen",
    "title": "Read-only PDF viewer",
    "anchor": "ui-021",
    "edges": [
      {
        "to": "REQ-002",
        "type": "relates_to"
      },
      {
        "to": "REQ-003",
        "type": "relates_to"
      },
      {
        "to": "REQ-015",
        "type": "relates_to"
      },
      {
        "to": "REQ-019",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "UI-022",
    "type": "screen",
    "title": "Appearance settings",
    "anchor": "ui-022",
    "edges": [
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
        "to": "REQ-026",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "UI-023",
    "type": "screen",
    "title": "Theme Studio",
    "anchor": "ui-023",
    "edges": [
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
  },
  {
    "id": "UI-024",
    "type": "screen",
    "title": "Developer component showcase",
    "anchor": "ui-024",
    "edges": [
      {
        "to": "REQ-023",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "UI-025",
    "type": "screen",
    "title": "Access unavailable",
    "anchor": "ui-025",
    "edges": [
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
        "to": "REQ-015",
        "type": "relates_to"
      },
      {
        "to": "REQ-016",
        "type": "relates_to"
      },
      {
        "to": "REQ-020",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "UI-026",
    "type": "screen",
    "title": "Global loading/error/empty states",
    "anchor": "ui-026",
    "edges": [
      {
        "to": "REQ-005",
        "type": "relates_to"
      },
      {
        "to": "REQ-013",
        "type": "relates_to"
      },
      {
        "to": "REQ-017",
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
        "to": "REQ-023",
        "type": "relates_to"
      },
      {
        "to": "REQ-026",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "FLOW-001",
    "type": "flow",
    "title": "Account registration and access",
    "anchor": "flow-001",
    "edges": [
      {
        "to": "UI-001",
        "type": "relates_to"
      },
      {
        "to": "UI-002",
        "type": "relates_to"
      },
      {
        "to": "UI-003",
        "type": "relates_to"
      },
      {
        "to": "UI-004",
        "type": "relates_to"
      },
      {
        "to": "UI-005",
        "type": "relates_to"
      },
      {
        "to": "UI-006",
        "type": "relates_to"
      },
      {
        "to": "UI-009",
        "type": "relates_to"
      },
      {
        "to": "UI-025",
        "type": "relates_to"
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
      }
    ]
  },
  {
    "id": "FLOW-002",
    "type": "flow",
    "title": "Owner document preparation",
    "anchor": "flow-002",
    "edges": [
      {
        "to": "UI-006",
        "type": "relates_to"
      },
      {
        "to": "UI-007",
        "type": "relates_to"
      },
      {
        "to": "UI-010",
        "type": "relates_to"
      },
      {
        "to": "UI-011",
        "type": "relates_to"
      },
      {
        "to": "UI-012",
        "type": "relates_to"
      },
      {
        "to": "UI-013",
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
      }
    ]
  },
  {
    "id": "FLOW-003",
    "type": "flow",
    "title": "External request and owner parallel signing",
    "anchor": "flow-003",
    "edges": [
      {
        "to": "UI-013",
        "type": "relates_to"
      },
      {
        "to": "UI-014",
        "type": "relates_to"
      },
      {
        "to": "UI-015",
        "type": "relates_to"
      },
      {
        "to": "UI-008",
        "type": "relates_to"
      },
      {
        "to": "UI-016",
        "type": "relates_to"
      },
      {
        "to": "UI-017",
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
        "to": "REQ-009",
        "type": "relates_to"
      },
      {
        "to": "REQ-014",
        "type": "relates_to"
      },
      {
        "to": "REQ-016",
        "type": "relates_to"
      },
      {
        "to": "REQ-017",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "FLOW-004",
    "type": "flow",
    "title": "Self-only signing",
    "anchor": "flow-004",
    "edges": [
      {
        "to": "UI-013",
        "type": "relates_to"
      },
      {
        "to": "UI-017",
        "type": "relates_to"
      },
      {
        "to": "UI-018",
        "type": "relates_to"
      },
      {
        "to": "UI-019",
        "type": "relates_to"
      },
      {
        "to": "UI-020",
        "type": "relates_to"
      },
      {
        "to": "UI-021",
        "type": "relates_to"
      },
      {
        "to": "UI-008",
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
        "to": "REQ-019",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "FLOW-005",
    "type": "flow",
    "title": "Guest and registered recipient entry",
    "anchor": "flow-005",
    "edges": [
      {
        "to": "UI-001",
        "type": "relates_to"
      },
      {
        "to": "UI-003",
        "type": "relates_to"
      },
      {
        "to": "UI-007",
        "type": "relates_to"
      },
      {
        "to": "UI-016",
        "type": "relates_to"
      },
      {
        "to": "UI-017",
        "type": "relates_to"
      },
      {
        "to": "UI-020",
        "type": "relates_to"
      },
      {
        "to": "UI-021",
        "type": "relates_to"
      },
      {
        "to": "UI-025",
        "type": "relates_to"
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
        "to": "REQ-013",
        "type": "relates_to"
      },
      {
        "to": "REQ-015",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "FLOW-006",
    "type": "flow",
    "title": "Recipient signing and submission",
    "anchor": "flow-006",
    "edges": [
      {
        "to": "UI-017",
        "type": "relates_to"
      },
      {
        "to": "UI-018",
        "type": "relates_to"
      },
      {
        "to": "UI-019",
        "type": "relates_to"
      },
      {
        "to": "UI-020",
        "type": "relates_to"
      },
      {
        "to": "UI-021",
        "type": "relates_to"
      },
      {
        "to": "UI-025",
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
        "to": "REQ-015",
        "type": "relates_to"
      },
      {
        "to": "REQ-016",
        "type": "relates_to"
      },
      {
        "to": "REQ-019",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "FLOW-007",
    "type": "flow",
    "title": "Viewer and final PDF access",
    "anchor": "flow-007",
    "edges": [
      {
        "to": "UI-016",
        "type": "relates_to"
      },
      {
        "to": "UI-021",
        "type": "relates_to"
      },
      {
        "to": "UI-025",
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
        "to": "REQ-015",
        "type": "relates_to"
      },
      {
        "to": "REQ-019",
        "type": "relates_to"
      },
      {
        "to": "REQ-020",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "FLOW-008",
    "type": "flow",
    "title": "Owner management and recovery",
    "anchor": "flow-008",
    "edges": [
      {
        "to": "UI-006",
        "type": "relates_to"
      },
      {
        "to": "UI-007",
        "type": "relates_to"
      },
      {
        "to": "UI-008",
        "type": "relates_to"
      },
      {
        "to": "UI-010",
        "type": "relates_to"
      },
      {
        "to": "UI-025",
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
      }
    ]
  },
  {
    "id": "FLOW-009",
    "type": "flow",
    "title": "Appearance and custom themes",
    "anchor": "flow-009",
    "edges": [
      {
        "to": "UI-009",
        "type": "relates_to"
      },
      {
        "to": "UI-022",
        "type": "relates_to"
      },
      {
        "to": "UI-023",
        "type": "relates_to"
      },
      {
        "to": "UI-026",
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
  },
  {
    "id": "FLOW-010",
    "type": "flow",
    "title": "Shared components and responsive states",
    "anchor": "flow-010",
    "edges": [
      {
        "to": "UI-010",
        "type": "relates_to"
      },
      {
        "to": "UI-012",
        "type": "relates_to"
      },
      {
        "to": "UI-017",
        "type": "relates_to"
      },
      {
        "to": "UI-021",
        "type": "relates_to"
      },
      {
        "to": "UI-022",
        "type": "relates_to"
      },
      {
        "to": "UI-023",
        "type": "relates_to"
      },
      {
        "to": "UI-024",
        "type": "relates_to"
      },
      {
        "to": "UI-026",
        "type": "relates_to"
      },
      {
        "to": "REQ-007",
        "type": "relates_to"
      },
      {
        "to": "REQ-010",
        "type": "relates_to"
      },
      {
        "to": "REQ-015",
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
        "to": "REQ-026",
        "type": "relates_to"
      }
    ]
  }
]
-->
