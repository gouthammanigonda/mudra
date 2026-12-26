# Mudra — Wireframes

> **Canonical visual references (owner direction, 2026-12-01 IST):** [Design system HTML](../../design-reference/design-system.html) · [All 26 screens — revision 02](../../design-reference/index.html). These two Git-tracked HTML files are the sole current visual source of truth. Approved requirements, business rules, permissions and screen/flow specifications still govern behavior; prototypes do not override them. Historical design-tool artifacts and source-archive copies are not alternative authorities.

- ID: DOC-011
- Work package: WP-0202
- Revision: v0.14
- Approval: Approved — v0.13 baseline and owner-directed preparation layout amendment in v0.14, 2026-12-01 IST; owner accepted rendered revision 02. Other 65 selections and 26 screen records retained.
- Execution: Done
- Accountable role: Product owner
- Updated: 2026-12-01 (IST)
- Canonical location: docs/02-design/WIREFRAMES.md
- Governing baseline: [DOC-010 User Flows and Sitemap v0.2](USER_FLOWS_AND_SITEMAP.md), [DOC-008 Business Rules v0.11](../01-product/BUSINESS_RULES.md), [DOC-009 PRD v0.2](../01-product/PRD.md), approved.

## Purpose and boundaries

The accepted HTML references above supersede the historical design-tool-specific deliverables mentioned in earlier approved batches. Original owner quotations and selected interaction decisions remain unchanged.
Define low-fidelity layout, information hierarchy, controls, navigation and screen states before visual design. Wireframes are not application code, final colors, fonts, tokens or approved implementation contracts. Existing UI IDs remain canonical in DOC-010; this document will link to them rather than create duplicate screen identities. Batch approvals govern selected layouts and interactions; unselected historical alternatives are not authoritative. Consolidated exit approval recorded.

## Review batches (approved individually)
| Batch | Scope | Related screen IDs |
|---|---|---|
| 01 | Registered application shell and main navigation | UI-006, UI-007, UI-008, UI-009, UI-022 |
| 02 | Authentication and account | UI-001–005, UI-009 |
| 03 | Dashboard, documents and owner details | UI-006–008 |
| 04 | Document preparation, review and send | UI-010–015 |
| 05 | Recipient access, signing, viewing and feedback | UI-016–021, UI-025 |
| 06 | Appearance, Theme Studio, showcase and shared states | UI-022–024, UI-026 |

Every screen/surface is covered; shell decisions apply across relevant batches. Responsive and error/empty/loading states reviewed with each screen. All six batches and consolidated WP-0202 approved.

<a id="shell"></a>
## Batch 01 — Registered application shell (approved)
Related: [UI-006 Dashboard](USER_FLOWS_AND_SITEMAP.md#ui-006), [UI-007 Documents](USER_FLOWS_AND_SITEMAP.md#ui-007), [UI-008 Document details](USER_FLOWS_AND_SITEMAP.md#ui-008), [UI-009 Profile](USER_FLOWS_AND_SITEMAP.md#ui-009), [UI-022 Appearance](USER_FLOWS_AND_SITEMAP.md#ui-022). [REQ-001](../01-product/BUSINESS_RULES.md#req-001), [REQ-002](../01-product/BUSINESS_RULES.md#req-002), [REQ-020](../01-product/BUSINESS_RULES.md#req-020), [REQ-022](../01-product/BUSINESS_RULES.md#req-022).

Required destinations: Dashboard, Documents, New document, Settings (Profile and Appearance), Logout. No admin dashboard, no independent activity timeline nav, no theme studio outside Settings, no developer showcase in normal nav. All/Owned/Received and Archived remain document-list filters/tabs rather than new independent data scopes. Guests never enter registered shell. Unverified users cannot initiate and only access approved account/recovery/settings actions.

### Historical navigation options (v0.1 comparison, superseded by selected layout below)
These are the original alternatives, not current layout instructions. Option D was selected, with page-only New document action overriding the original sidebar placement.
```text
A — Fixed sidebar
+-----------------------------------------------------+
| MUDRA                                     [Account] |
+----------------+------------------------------------+
| + New document | Dashboard                          |
| Dashboard      | [Drafts] [Active] [Done] [Action] |
| Documents      | Recent documents                   |
|                | [Title / Status / Updated]         |
| Settings       |                                    |
+----------------+------------------------------------+

B — Top navigation
+-----------------------------------------------------+
| MUDRA  Dashboard  Documents  Settings  [+ New] [A] |
+-----------------------------------------------------+
| Dashboard                                           |
| [Drafts]     [Active]     [Done]     [Action]       |
| Recent documents                                    |
| [Title / Status / Updated]                          |
+-----------------------------------------------------+

C — Hybrid navigation
+-----------------------------------------------------+
| MUDRA    Dashboard   Documents        [+ New] [A]  |
+----------------+------------------------------------+
| All            | Documents                          |
| Owned          | [Search] [Status] [Date] [Sort]     |
| Received       | [Title / Status / Updated]         |
| Archived       |                                    |
+----------------+------------------------------------+
Contextual sidebar changes with destination; Settings via account menu.
Document tabs/filters become contextual navigation within Documents only.

D — Collapsible sidebar
+-----------------------------------------------------+
| MUDRA                                     [Account] |
+----------------+------------------------------------+
| [<]            | Dashboard                          |
| + New document | [Drafts] [Active] [Done] [Action] |
| Dashboard      | Recent documents                   |
| Documents      | [Title / Status / Updated]         |
| Settings       |                                    |
+----------------+------------------------------------+
Collapsed mode: narrow icon rail with accessible labels/tooltips;
content expands, New document remains discoverable.
```
- A: obvious persistent destinations; costs horizontal space even on dense document detail screens.
- B: simplest for two main destinations; maximizes horizontal workspace, but more crowded as destinations grow. Settings may be direct top navigation or account menu per selection.
- C: useful when each destination has many local sections; adds navigation layers and can duplicate filters. Avoid duplicate All/Owned/Received tabs and sidebar.
- D: persistent recognizable navigation and optional space recovery; introduces toggle/state/focus/accessibility complexity. Proposed recommendation D, with B a strong simpler alternative given small scope. No exact widths, icon library or breakpoint committed.

### Owner-selected shared interaction behavior
- New document action appears only in Dashboard and Documents page content, not in the global header, sidebar, collapsed rail, account menu or mobile navigation drawer. On those pages, disabled/blocked for unverified account with verification guidance. Does not start a request until approved activation.
- Account control opens profile/settings/logout; Settings contains Appearance and Profile, no separate theme marketplace. Logout restores public Light and clears account-specific theme cache.
- Current section clearly indicated by text/icon plus visual selection, keyboard focus visible; mobile navigation uses compact header with navigation drawer, not entire desktop sidebar. Preserve current destination on collapse/expand. Sidebar defaults expanded; preference persistence deferred, not an approved new requirement. Collapsed mode is a narrow icon rail with accessible names/tooltips and keyboard-accessible toggle. Settings accessible from both sidebar and account menu.
- Document detail and list share registered shell; document preparation and recipient workspaces have dedicated focused headers, not global shell navigation. Save/exit returns to management; session history resets on leaving editor. Recipient back navigation for registered users may return to Received; guests have no dashboard/settings link.
- Selected default layout: global header with brand logo/account menu; main content has page title/action area, section content and contextual loading/empty/error states. No global search, notifications center, folders, favorites or new functionality added.
- Desktop first for preparation; auth/management/sign/view responsive. Small-screen preparation guidance retained. Exact breakpoint, spacing, component sizes and visual styling in later wireframe/design system reviews.

### Owner selections recorded (2026-12-01 IST)
Product owner submitted selections on 2026-11-30 UTC against DOC-011 v0.1. Remaining shared interaction rules accepted for review subject to these selections; no additional requirements. Batch 01 approved by product owner on 2026-12-01 IST (2026-11-30 UTC), exact revision v0.2, all seven selections and shared interaction rules. Exact dimensions, breakpoints and preference persistence remain open.

| Decision | Selected behavior |
|---|---|
| Main navigation | D — Collapsible sidebar |
| New document | Only on Dashboard and Documents pages |
| Settings access | Main navigation and account menu |
| Mobile navigation | Compact header with navigation drawer |
| Default sidebar state | Expanded |
| Application header | Brand logo and account menu |
| Preparation and recipient workspaces | Separate focused layouts |

### Selected low-fidelity layout
```text
Expanded desktop (Dashboard example)
+-------------------------------------------------------------+
| MUDRA                                            [Account] |
+------------------+------------------------------------------+
| [Collapse]       | Dashboard                [+ New document]|
| Dashboard        | [Drafts] [Active] [Completed] [Action]   |
| Documents        | Recent documents                         |
|                  | [Title / Status / Updated]               |
| Settings         |                                          |
+------------------+------------------------------------------+

Collapsed desktop (Documents example)
+-------------------------------------------------------------+
| MUDRA                                            [Account] |
+------+------------------------------------------------------+
| [>]  | Documents                            [+ New document]|
| [D]  | All / Owned / Received; Archived filter              |
| [F]  | [Search] [Status] [Date] [Sort]                       |
|      | [Title / Status / Updated]                           |
| [S]  |                                                      |
+------+------------------------------------------------------+

Mobile
+-----------------------------+
| [Menu] MUDRA      [Account] |
+-----------------------------+
| Dashboard                   |
| [+ New document]            |
| Page content                |
+-----------------------------+
Drawer: Dashboard, Documents, Settings; account menu: Profile,
Settings, Logout. No New document in drawer or account menu.
```
Page title/action positions shown are conceptual and will be reviewed in Batch 03. New document remains page-local on both desktop and mobile; small-screen preparation guidance still applies. On Document Details, Settings and other screens there is no New document action. Collapse/expand preserves current destination and content state; keyboard/focus behavior and accessible icon labels required. Sidebar default expanded; no persistent preference requirement approved. Exact dimensions, icon style, breakpoints and component variants remain open. Document preparation and recipient workspaces retain separate focused layouts, including guest isolation.

<a id="authentication-account"></a>
## Batch 02 — Authentication and account (approved)

Related: [UI-001 Sign in](USER_FLOWS_AND_SITEMAP.md#ui-001), [UI-002 Register](USER_FLOWS_AND_SITEMAP.md#ui-002), [UI-003 Verify email](USER_FLOWS_AND_SITEMAP.md#ui-003), [UI-004 Forgot password](USER_FLOWS_AND_SITEMAP.md#ui-004), [UI-005 Reset password](USER_FLOWS_AND_SITEMAP.md#ui-005), [UI-009 Profile](USER_FLOWS_AND_SITEMAP.md#ui-009). Governing: [REQ-001](../01-product/BUSINESS_RULES.md#req-001), [REQ-002](../01-product/BUSINESS_RULES.md#req-002), [REQ-003](../01-product/BUSINESS_RULES.md#req-003), [REQ-022](../01-product/BUSINESS_RULES.md#req-022).

### Shared public layout — owner-selected split-screen
Option B selected: desktop split layout with form on one side and product-specific illustration/brief explanation on the other; collapse to form-only on mobile. The individual form diagrams below show the form region, not the entire desktop page. Public Light appearance; no global registered navigation, no theme switcher, no marketing landing page in scope. Responsive form width, orientation/proportions, breakpoint and final visual assets deferred to design review. Option A centered form is not selected for desktop.

### UI-001 — Sign in
```text
              MUDRA
          Welcome back
       [Continue with Google]
             or
       Email    [____________]
       Password [________][Show]
              Forgot password?
           [ Sign in ]
       New to Mudra? Create account
```
Email/password and Google entry; Google first, divider, then password form. Visible labels, accessible password reveal, submit busy state, validation messages, generic invalid-credentials error without confirming account existence. Preserve non-secret input on recoverable failure; no password in URLs/logs. No Remember me option proposed (session policy deferred). Verified identity enters authorized dashboard or validated matching invitation destination; unverified identity resolves to verification screen, restricted account actions only; no account-based document access by unverified matching email. Guest invitation entry remains independent without mandatory sign-in/signup/OTP. Provider cancellation/failure offers retry and password path. Redirect/security mechanics deferred.

### UI-002 — Register
```text
              MUDRA
          Create account
       [Continue with Google]
             or
       Full name [___________]
       Email     [___________]
       Password  [_______][Show]
       Password requirements
       Confirm password [____]
          [ Create account ]
       Already registered? Sign in
```
Confirm password field for password registration (not Google); inline mismatch and accessible password guidance; exact policy determined during System Design. Submit/loading, invalid input, generic recoverable failure and verification handoff. Avoid claims that email sent/delivered before appropriate confirmation; avoid account enumeration. No terms checkbox or commercial consent requirement introduced. Google flow uses verified provider identity only as supported by approved auth rules; no silent unverified account merge.

### UI-003 — Verify email
```text
              MUDRA
         Check your inbox
       Follow the verification link
       Sent to: [safe own email context]
       [Resend verification email]
       Back to sign in
```
Password-account verification link valid 24 hours from issuance. Dedicated verification status screen with explicit continuation; pending/request accepted, verifying, success, expired/invalid, resend pending/confirmed/failed, safe retry. Display email only from authorized context, never disclose another account. Success shows Continue to sign in or authorized destination when session/identity valid; no fake verification from client. Exact resend rate limits, reissue invalidation and session handling deferred. Unverified user may reach approved account/recovery/profile/settings reads only; no initiation or account-based recipient access. Separate guest invitation access not blocked by this gate.

### UI-004 — Forgot password
```text
              MUDRA
         Forgot password?
       Enter your account email
       Email [________________]
         [ Send reset link ]
         Back to sign in
```
Password account recovery only; email input/validation, generic response after request: "If an eligible account exists, we will send password reset instructions." Do not reveal whether an account exists or uses Google; never imply delivery confirmed. Success state remains on same screen with return to sign in and eligible retry. Handle network failure without false success. Rate limits/provider behavior deferred.

### UI-005 — Reset password
```text
              MUDRA
         Reset password
       New password [____][Show]
       Password requirements
       Confirm password [____]
         [ Reset password ]
         Back to sign in
```
Validate recovery link before enabling controls; link expires 30 minutes from issuance. Confirm password required; show mismatch, policy guidance, busy/failure, invalid/expired link safe state with request-new-link action. On confirmed reset, show success and explicit return to sign in (no automatic login proposed); session invalidation, exact password policy, token storage and one-time-use/reissue mechanics in System Design. No reset by Google-only account unless password capability supported.

### UI-009 — Profile and account settings
```text
[Brand / Account]  [approved collapsible sidebar]
Settings / Profile
[Profile] [Appearance]   (local settings navigation)
Profile information
Full name   [________________]
Email       [read-only] [verification status]
             [Save changes]
Security
Password    [Change password] (supported accounts only)
Sign-in method [Email/password or Google, known own account]
```
Editable name inline with explicit Save changes and cancel/reset unsaved changes; email read-only (email-change feature not approved); show verification status and eligible verify action. Password change in contextual dialog with current password, new password, confirm password, reveal controls, policy/mismatch/error/busy/success; current-password reauthentication proposal subject to supported auth framework design. Google-only account: show sign-in method, no unsupported password action; do not add provider linking, account deletion, avatar upload or security settings outside approved scope. If unverified, restrict account settings to allowed reads and profile/verification/recovery actions under REQ-001; do not silently extend permissions. Logout remains account menu action. Registered personal appearance applies; public auth screens remain Light. No New document button on Settings. Local Profile/Appearance tabs selected; exact layout later review.

### Cross-screen states and accessibility
- Semantic labels, keyboard navigation, visible focus, password manager/autofill compatibility, paste permitted, errors tied to fields and announced appropriately; not color-only. No CAPTCHA/MFA/OTP requirement introduced.
- Loading state for auth requests, prevent repeated submissions while pending, safe retry after errors; success only when server confirms applicable operation. Distinguish accepted email request from delivery. Generic responses for unauthenticated account discovery/recovery. No secrets in error text or logs.
- Mobile single-column form and touch-friendly controls; exact dimensions, tokens, typography and breakpoint later. Auth failure or cancellation retains useful non-secret input; no new offline capability.
- Keep guest signing/viewing path separate; no auth screen can reveal private recipient data without validated scoped access. Route labels and secure redirect allowlist, account linking, cookie/session behavior, auth library configuration, password rules and mail provider/reissue mechanics remain System Design decisions.

### Owner selections recorded (2026-12-01 IST)
Product owner submitted selections on 2026-11-30 UTC against DOC-011 v0.3; remaining proposed interactions accepted for review subject to these selections. Batch 02 approved by product owner on 2026-12-01 IST (2026-11-30 UTC), exact revision v0.4, all nine selections, remaining interaction rules and cross-application distinctive contemporary portfolio-quality Figma direction.

| Decision | Selected behavior |
|---|---|
| Public authentication layout | B — Split-screen with product illustration |
| Google sign-in button | Above email/password form |
| Confirm password field | Registration and password reset |
| Email verification | Dedicated verification screen with explicit continuation |
| Forgot password confirmation | Success state within same screen |
| Profile name editing | Inline form with Save changes |
| Change password | Contextual dialog (supported accounts only) |
| Local Settings navigation | Profile and Appearance tabs |
| Password visibility and requirements | Visibility toggle and accessible policy guidance |

### Cross-batch visual design direction — owner preference recorded
Owner's additional requirement: "I actually want bit good standard figma design. I don't want to go with treaditional designs at all. Everything new with catchy design."
Apply this direction across Mudra, not just authentication: distinctive contemporary, product-specific, portfolio-quality Figma design rather than generic template-like UI or a visual copy of HelloSign. Preserve approved functional patterns, usability, accessibility, responsive behavior and theme constraints; novelty must not make core interactions harder to discover.

Proposed translation into design review criteria for WP-0203/WP-0204/WP-0205: explore cohesive visual concepts before committing to styling; use a recognizable brand language, intentional typography/spacing and information hierarchy, product-relevant illustration for public auth, reusable editable Figma components/variants and tokens, desktop/mobile and applicable theme/state references, then connected prototype. Review alternatives with owner before visual approval. Avoid decorative clutter, generic stock illustration, and novelty at the expense of readability or PDF workflow precision. Use synthetic document examples. The illustration placement, copy, art style, palette, typography, motion and exact composition are not approved yet. No external Figma file created in this step; Figma design work is a later deliverable, subject to available access. No extra product features or dependencies authorized.

### Deferred decisions
Exact visual system and Figma concepts in WP-0203/0204; prototype in WP-0205. Password policy, supported reauthentication, provider/session mechanics, secure redirects and email resend/reissue details in System Design. No scope expansion. Batch 02 approval recorded; Batch 03 review follows.

<a id="document-management"></a>
## Batch 03 — Dashboard and document management (approved)
Related: [UI-006 Dashboard](USER_FLOWS_AND_SITEMAP.md#ui-006), [UI-007 Documents](USER_FLOWS_AND_SITEMAP.md#ui-007), [UI-008 Document details](USER_FLOWS_AND_SITEMAP.md#ui-008), [REQ-002](../01-product/BUSINESS_RULES.md#req-002), [REQ-015](../01-product/BUSINESS_RULES.md#req-015), [REQ-016](../01-product/BUSINESS_RULES.md#req-016), [REQ-017](../01-product/BUSINESS_RULES.md#req-017), [REQ-018](../01-product/BUSINESS_RULES.md#req-018), [REQ-019](../01-product/BUSINESS_RULES.md#req-019), [REQ-020](../01-product/BUSINESS_RULES.md#req-020), [REQ-021](../01-product/BUSINESS_RULES.md#req-021).

### UI-006 — Dashboard
```text
[Brand]                                               [Account]
[Collapse] | Dashboard                         [+ New document]
Dashboard  | +----------------------+----------+-------------+
Documents  | | Action required      | Drafts   | Active      |
           | | Own pending signings +----------+-------------+
           | | Review documents     | Completed              |
           | +----------------------+------------------------+
           | Recent documents                      [View all]
Settings   | Document       Relationship    Status    Updated
           | [up to five visible records, newest updated first]
```
Selected Option B: asymmetric action-oriented dashboard, with the prominent Action required tile beside compact Drafts, Active and Completed tiles. Adapt to smaller screens with an accessible stacked arrangement, maintaining Action required priority. Exact proportions and responsive composition remain for high-fidelity design; no new counts or analytics. Counts: owned Drafts, owned Awaiting signatures/Partially signed, owned Completed, own pending signer tasks; owner counts exclude archived, recipient access unaffected. Clicking tiles opens Documents with matching scope/status or own pending-signer filter; action-required is a scoped shortcut, not a new general recipient filter. Active includes only two approved states. Recent five authorized visible records ordered by latest meaningful update; View all opens Documents. Selected row title navigation: owned draft resumes last valid step, other owned item opens owner details, received-only opens authorized role-specific workspace or minimal terminal metadata, owner+signer retains separate own-signing action. No global New document, no new activity feed, charts or fabricated metrics. Empty first-use shows page-local creation action; blocked/unverified account follows REQ-001, no document access expansion. Loading counts/list independently, retry on failed fetch, genuine zero distinct from unknown.

### UI-007 — Documents
```text
[Brand]                                               [Account]
[Sidebar] | Documents                           [+ New document]
          | All     Owned     Received
          | [Search title........] [Status] [Date range] [Sort]
          | [Archived: owner filter, where applicable] [Clear]
          | Document | Relationship | Status | Progress | Updated | Actions
          | ...      | ...          | ...    | ...      | ...     | [...]
          | Showing 1–10 of N             [10 / 25 / 50] [< 1 >]
```
Selected table-first desktop list with responsive stacked rows on mobile, not user-selectable grid/list mode. Search/status/date/sort controls visible on desktop; on mobile, search remains visible with a filter drawer for remaining controls. Column choices: title, ownership/assigned role, lifecycle status, signer progress where authorized (owner only), last updated, contextual action. Created date available when selected as sort/filter basis or in owner details; cancelled/expired received-only entries strictly title/status without access action or other metadata. Other recipient rows show only authorized recipient-facing metadata and own task state; no owner-only progress or logs. All deduplicates owner-as-recipient; Owned/Received may both include same record. Owner archived visibility separate from lifecycle; received visibility unaffected. Archive filter owner-specific, no archive filter for received-only scope. Search case-insensitive title substring; status and inclusive creation-date range; sort title/created/updated, default updated descending deterministic; pagination default 10, 25/50 available. Search/filter/sort change resets to first page; propose immediate search with debounce (timing deferred), explicit Apply for date range, Clear filters; preserve prior search, filters, sort and page when returning from details (navigation state mechanics deferred; revalidate authorization and data, clamp page if no longer valid). Authorization before counts/filter/pagination. Distinguish no documents, no matches, error and loading. Row overflow for secondary eligible actions; no bulk actions/folders/favorites.

### UI-008 — Owner document details
```text
[Brand]                                               [Account]
[Sidebar] | Documents / Service Agreement
          | Service Agreement [Partially signed]  [More actions]
          | [Owner's own Sign action only when eligible]
          | [Retention / deadline / failure notice when applicable]
          | +-----------------------+-------------------------+
          | | PDF preview           | Overview | Activity     |
          | | Page / Zoom / Fit     | Document information    |
          | | Original+placeholders | Signers submitted: 1/2  |
          | | until final verified  | Recipients + delivery   |
          | | final after Completed | Original file list      |
          | +-----------------------+-------------------------+
```
Selected split workspace: PDF left, contextual information right with Overview and Activity tabs; mobile stacks sections and keeps controls accessible. Full-width tabs alternative not selected. Owner sees original+field placeholders until verified final artifact, never pre-completion submitted values in management view. Completed final preview/download only when authorized. Page navigation/zoom/fit; no pre-completion download action. Metadata: title, lifecycle, created/updated, relevant signing deadline and retention deadline, original files/order/pages as available; archive flag independent. Signing progress submitted signers / total; viewers excluded. Recipient entries name/email/role, Pending/Viewed/In progress/Signed for signer, Pending/Viewed for viewer, separate labeled progress and delivery columns or rows; delivery evidence queued/provider accepted/delivered/failed/unknown, eligible recipient resend or final reissue. Owner-as-signer uses distinct recipient workspace; no owner-management write to recipient values. Activity newest first with safe actor/timestamp/event detail, no edit/delete/export or secrets/values; loading/empty/error independent from overview. No new audit claim.

### State-aware owner actions
| Lifecycle | Eligible owner actions (subject to authorization and limits) |
|---|---|
| Draft | Resume, rename, delete with confirmation, duplicate |
| Awaiting signatures / Partially signed | Cancel with confirmation, duplicate, eligible recipient resend; own signing entry if eligible |
| Finalizing | Duplicate; show processing state, no cancel/retry/download |
| Finalization failed | Duplicate, retry finalization subject to approved limits; no editing or download |
| Completed | Download final PDF, duplicate, archive or restore, eligible final access reissue |
| Cancelled | Duplicate, archive or restore |
| Expired | Duplicate |
Archive/restore only Completed/Cancelled, archive not lifecycle. All retained documents can be duplicated. Resend/reissue per recipient, 60-second cooldown and 5 per rolling 24h; signed signer replacement read-only while active. Finalization retry after exhaustion only, same approved cooldown/limit, not a new signing request. Cancellation optional reason max 500 chars, review external notice before confirm, no signing link or values; revoke unfinished access, no undo. Delete draft confirmation permanent; rename title validation 1–120; duplicate independent draft with copied configuration only, review before activation. Duplicate opens the independent copied draft at Step 1 to inspect originals and configuration. Archive uses a lightweight action with server-confirmed feedback, without a mandatory confirmation dialog; restore remains available (no lifecycle change). Document actions use a primary eligible page-level action plus overflow menu; recipient-specific resend/reissue controls remain local to the recipient row. Show pending/failed/success only on server confirmation, preserve recoverable input, refresh state on rejected stale action, no fake delivery, no force completion. Retention deadline visible; final reissue cannot extend it. Failed finalization notice explains retained submissions and retry; no claim of success before verified PDF.

### Owner selections recorded (2026-12-01 IST)
Product owner submitted selections on 2026-11-30 UTC against DOC-011 v0.5; remaining proposed interactions accepted for review subject to these selections. No additional requirements. Batch 03 approved by product owner on 2026-12-01 IST (2026-11-30 UTC), exact revision v0.6, all eleven selections and remaining interaction rules.

| Decision | Selected behavior |
|---|---|
| Dashboard summary arrangement | B — Asymmetric action-oriented dashboard |
| Dashboard summary card behavior | Clickable document filter shortcuts |
| Clicking an owned draft | Directly resume last valid preparation step |
| Mobile document list | Responsive stacked document rows |
| Document filter placement | Visible desktop filters; mobile filter drawer |
| Document details layout | Split PDF preview and Overview/Activity panel |
| Recipient progress and delivery | Separate labeled status columns or rows |
| Document action placement | Primary eligible action and overflow menu; recipient actions local |
| Destination after duplicating document | Step 1 — Review uploaded PDFs |
| Archive interaction | Lightweight action with confirmed feedback |
| Returning from document details | Preserve previous search, filters, sort and page |

Existing permission boundaries, lifecycle guards, retention rules, page-local New document action and empty editor history on resume remain unchanged. Distinctive, contemporary portfolio-quality Figma direction from approved Batch 02 applies; exact styling, dimensions, component variants, responsive breakpoints and motion remain deferred. No application code, new functionality or dependencies authorized. Batch 03 approval recorded; Batch 04 review follows.

<a id="document-preparation"></a>
## Batch 04 — Document preparation and sending (approved)
Related: [UI-010 Upload](USER_FLOWS_AND_SITEMAP.md#ui-010), [UI-011 Recipients](USER_FLOWS_AND_SITEMAP.md#ui-011), [UI-012 Editor](USER_FLOWS_AND_SITEMAP.md#ui-012), [UI-013 Review](USER_FLOWS_AND_SITEMAP.md#ui-013), [UI-014 Send](USER_FLOWS_AND_SITEMAP.md#ui-014), [UI-015 Confirmation](USER_FLOWS_AND_SITEMAP.md#ui-015), [UI-017 Signing](USER_FLOWS_AND_SITEMAP.md#ui-017). Governing: [REQ-004](../01-product/BUSINESS_RULES.md#req-004), [REQ-005](../01-product/BUSINESS_RULES.md#req-005), [REQ-006](../01-product/BUSINESS_RULES.md#req-006), [REQ-007](../01-product/BUSINESS_RULES.md#req-007), [REQ-008](../01-product/BUSINESS_RULES.md#req-008), [REQ-009](../01-product/BUSINESS_RULES.md#req-009), [REQ-014](../01-product/BUSINESS_RULES.md#req-014), [REQ-017](../01-product/BUSINESS_RULES.md#req-017).

### Shared preparation shell
Dedicated workspace, no registered global sidebar. Selected top header with horizontal four-step stepper: brand, exit/back-to-management control, document title or temporary untitled label, truthful save state, Save as draft, four-step progress and context-specific Back/Continue actions. Step 4 label adapts to Send or Sign; review is contextual, never Step 5. Earlier unlocked steps remain reachable with relevant validation and unsaved-change warning; cannot jump forward past invalid prerequisites. Save as draft saves and remains in flow, separate Exit to management; exit warns on unconfirmed edits, offers retry or explicit discard where safe. Autosave after two seconds meaningful idle; server ack required for Saved. New draft created after first valid upload; no fake saved state before that. Resume last valid step; duplicate opens Step 1. Desktop-first preparation with larger-screen guidance on small screens. Recipient signing independently supports mobile. No new feature scope.

### UI-010 — Step 1 Upload PDFs
```text
[Exit] MUDRA       Untitled document       [Saved] [Save as draft]
     1 Upload ---- 2 Recipients ---- 3 Prepare ---- 4 Send/Sign
+------------------------------------+-------------------------+
| Drop PDFs here / Browse files      | Selected file preview   |
| 25 MB total / 10 files / 50 pages  | Page 1 of N / zoom-fit  |
| [drag grip] File A.pdf  [Remove]    |                         |
| [drag grip] File B.pdf  [Remove]    |                         |
| Uploading...  [Cancel]             |                         |
| Failed: reason [Retry] [Remove]    |                         |
| Accepted totals / reserved uploads |                         |
+------------------------------------+-------------------------+
                                          [Continue]
```
Selected ordered list plus selected-file preview, drag handles and accessible move-up/down alternative, separate progress rows per upload. Limits: 25,000,000 bytes combined inclusive, 10 files, 50 pages, valid PDFs only. Server rejects corrupt/encrypted/password-protected/unsafe files, preserves accepted uploads on failure. Duplicate file warning with explicit keep separate or discard duplicate, no silent dedup. Capacity reservation reflected during pending uploads; count accepted files/pages accurately, unknown pages while parsing. Continue after at least one accepted file and relevant uploads/saves resolved; pending/failed items must be resolved, retried or removed before advancing. Remove file and associated fields without additional confirmation; stable page identity on reorder. Preview loading/failure with retry; no silent replacement. Empty state, drop invalid, over-limit, upload cancel, retry, reorder and resume states.

### UI-011 — Step 2 Recipients
```text
[Header / Stepper]
Recipients                             [ ] I am the signer
Add people who need to sign or view.
+-------------------------------------------------------------+
| Color/role | Full name       | Email         | Role | Remove|
| [1]        | [_____________] | [___________] |Signer| [x]   |
| [2]        | [_____________] | [___________] |Viewer| [x]   |
+-------------------------------------------------------------+
[+ Add recipient]                      2 of 10 recipients
[Back]                                              [Continue]
```
Unified inline recipient rows, no separate Just me/Me and others modes. I am the signer top-right adds/removes owner's verified account once; adding matching verified email manually identifies same owner, never duplicate. Owner row identity fields read-only while self selected; role signer, removal through same safeguards. Other rows name/email/role Signer or Viewer, per-row errors, duplicate email case-insensitive after trim, exactly one role, max 10 including owner, at least one signer. Signer color swatch plus name/number, independent of theme, viewer no editable fields. Parallel signing only; no signing order controls. Removing a recipient automatically removes assigned fields; converting signer to viewer automatically removes assigned fields. Incomplete radio groups may be saved and must be corrected before sending. Continue after valid recipients and confirmed saves. Owner-only sole recipient enters self-only route; owner with any external recipient uses standard send, even external viewer only.

### UI-012 — Step 3 PDF preparation editor
```text
[Exit] MUDRA    Agreement     [Saved] [Save as draft] [Continue]
           1 Upload --- 2 Recipients --- 3 Prepare --- 4 Send/Sign
[Undo] [Redo] | [Copy] [Paste] [Duplicate] [Delete] | [AI suggestions]
+------------------+--------------------------------+------------------+
| Assign fields to | PDF canvas                     | Field properties |
| [Signer select]  | [Page 1 / 3]                   | Type / recipient |
| Signature        | +----------------------------+ | Label            |
| Initials         | | Original document          | | Required [x]     |
| Name             | | [Name]                     | | Type properties  |
| Date             | | [Signature] handles        | |                  |
| Email            | +----------------------------+ | [Validation]     |
| Text             | +----------------------------+ |                  |
| Checkbox         | | Page 2                     | |                  |
| Radio            | +----------------------------+ |                  |
| Pages / outline  | [page navigation] [- 100% +] Fit|                  |
+------------------+--------------------------------+------------------+
```
Selected left signer selector and eight field palette, central vertically scrollable multi-page PDF canvas, right contextual collapsible properties panel; collapsible side panels as proposed, Fields / Pages tabs within left panel. Global toolbar for undo/redo/copy/paste/duplicate/delete and AI suggestions; zoom/page controls pinned to canvas footer. No grouping/alignment/snap controls. Drag field from palette onto page; proposed accessible alternative select type then click/tap valid page position, keyboard placement/movement design to be detailed. Existing field click selects, corner handles resize, drag moves across pages within boundaries, stable geometry across zoom; selection shows recipient label/type, not color only. Selected field properties: assignment, label, required default true, type-specific text placeholder/max 500, radio group configuration (same signer, min two options before sending), name/email prefill and date semantics as approved; no owner-entered actual values/signatures. Checkbox default unchecked. No arbitrary formatting feature. Multi-select via modifier clicks and selection marquee; mixed selection only common valid properties; no group/ungroup. One completed gesture or accepted batch = one undo operation, cap 50 current session; new edit clears redo, save preserves history, refresh/close/leave resets. Copy/paste/duplicate generate distinct IDs and preserve valid configuration; propose offset paste constrained to page, no silent out-of-bounds or overwrites. Multi-page placement, nonblocking overlap warning, sending allowed, adjacent edges allowed. Delete selected fields via toolbar/keyboard (undoable); no dialog for routine undoable field deletion. Page-boundary clamp or reject, no coordinate changes due to zoom. Fit text without silent truncation/illegibility, exact dimensions/thresholds and coordinate model deferred.
Selected keyboard mapping: Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z and Ctrl+Y redo, Ctrl/Cmd+C/V copy/paste, Ctrl/Cmd+D duplicate (only when editor owns focus, prevent browser default only where safe), Delete/Backspace delete selected, Escape clear selection/cancel gesture, arrow keys move selected field (step and modifiers later). Do not intercept native text input editing, browser accessibility or system shortcuts. Wheel scroll navigates pages; explicit +/-/Fit zoom controls, modifier-wheel/trackpad pinch zoom where supported with accessibility fallback; exact wheel/pinch handling and zoom limits later. Autosave current config only, not history. Validation summary: counts of unassigned/missing required signing mark/radio group blocking issues and separate advisory overlap warnings, click issue focuses relevant page/field/recipient; no send until blocking issues resolved. Proposed invalid draft remains saveable; Continue may open review showing issues but activation blocked. Loading/error/save conflict/retry/unsaved-exit states.

### AI-assisted suggestions within UI-012
Explicit AI suggestions action opens selected PDFs and external-processing disclosure/consent before any processing. No automatic scanning. Progress/cancel, no detections vs failure, retry/manual fallback. Selected suggestion review in right panel replacing properties temporarily; distinct dashed/numbered overlays on canvas, list candidate type/page and accept/discard individually or selected batch, no values/identity generated, no silent recipient assignment. Validate page/type/geometry and reject duplicate/overlap/out-of-bounds candidates, never overwrite existing fields; stale results rejected if config changes. Accepted suggestions become normal fields with manual signer assignment required; no send unassigned. Batch acceptance one undo step; manual edits continue after review. No provider, confidence threshold, OCR support, quota or architecture approved.

### UI-013 — Contextual configuration review
```text
[Wide contextual review dialog]
Files: 2 PDFs / 3 pages        [Edit]
Recipients: 2 signers / 1 viewer [Edit]
Fields: 8 configured           [Edit]
[Validation issues / jump to field]
[Back to editor] [Continue to Send / Continue to Sign]
```
Selected wide contextual review dialog. Summarize saved original file order, recipients/roles, field counts/required signing mark checks, overlap/unassigned issues and actionable links back to relevant step/field. All relevant uploads/saves acknowledged; server revalidates exact saved config at activation. For self-only, include title input (trim 1–120) and explicit confirmation that entering signing locks configuration and starts request; no email message/self-invite. For mixed/external flow, title/message on Step 4, review summary accessible there, final validation before explicit send. Returning to editor after actually leaving it starts fresh history, contextual review overlay while editor remains mounted preserves history. No automatic activation from review or save.

### UI-014 — Step 4 Send request (external recipients)
```text
[Header / Stepper: Send]
Document title [____________________]  120 max
Message (optional) [________________] 1000 max
Recipient summary [name / email / role]
Files and fields summary / Review configuration
14-day signing request; configuration locks when sent.
[Back]                                             [Send request]
```
Selected two-column title/message form and review summary on desktop, clear explicit send action, no recipient email preview implying actual delivery. Title trim nonblank 1–120, optional message up to 1000, validated recipients/files/fields/saves; no unassigned/viewer fields; overlap warning is advisory; each signer required signature/initials. Pending disables duplicate sends; idempotent activation and lost-response reconciliation later. Validation/failure keeps draft if not activated, navigates to correction; confirmed activation locks configuration and starts 14 days, delivery separate. Owner alongside external recipients receives ordinary invitation and parallel workflow, no owner-first requirement.

### Self-only Step 4 — UI-017 reuse
Sole recipient is verified owner as signer: review and title validation, explicit Continue to Sign activates and locks; reusable recipient workspace replaces email composition; no self-invitation. Own field entry, review and explicit Finish Signing covered in Batch 05; automatic finalization after submission, no manual finalize. If owner plus any external viewer/signer, normal send path. No combined field placement/value entry or automatic deletion of empty fields.

### UI-015 — Request sent confirmation
```text
[Request created successfully]
Service Agreement
2 signers / 1 viewer
Invitation status: queued / provider accepted / failed as known
[View document details] [Back to Dashboard]
```
Selected dedicated confirmation state within send flow, not modal over editable draft; success only on confirmed activation, no claim all emails delivered without evidence. Show separate delivery state and link to owner detail for eligible resend; no re-send entire request. Finalization/completion distinct. Self-only follows signing confirmation rather than invitation confirmation. Back/refresh after activation cannot reopen editable draft.

### Owner selections recorded (2026-12-01 IST)
Product owner submitted selections on 2026-11-30 UTC against DOC-011 v0.7; remaining proposed interactions accepted for review subject to these selections. No additional requirements. Batch 04 approved by product owner on 2026-12-01 IST (2026-11-30 UTC), exact revision v0.8, all fourteen selected decisions and remaining interaction rules.

| Decision | Selected behavior |
|---|---|
| Preparation workspace | Header with horizontal four-step stepper |
| Save as draft action | Save and remain; separate Exit action |
| PDF upload layout | Ordered file list and selected PDF preview |
| Unresolved uploads | Resolve, retry or remove before advancing |
| Recipient configuration layout | Inline recipient rows |
| PDF editor composition | Left palette, center canvas, collapsible right properties |
| Page thumbnails | Fields / Pages tabs in left panel |
| Zoom controls | Canvas footer; explicit zoom controls and modifier-wheel/pinch |
| Multi-select interaction | Modifier click and marquee selection |
| AI suggestion review | Right-side suggestions panel with canvas overlays |
| Configuration review | Wide contextual dialog |
| Send request layout | Title/message and summary side-by-side |
| Request sent confirmation | Dedicated confirmation state |
| Keyboard shortcuts and deletion | Proposed shortcuts; undoable field deletion without dialog |

Remaining interaction rules accepted subject to selections. Preserve all approved business invariants: session-only 50-operation undo/redo, saved field restoration, explicit activation, self-only Step 4 reuse, recipient privacy, validation and authorization. Contextual review does not reset history while editor session remains open; leaving it does. File/recipient removal confirmation requirements superseded by WP-0404-DRAFT v0.2; whole-draft deletion confirmation remains. Distinctive Figma visual direction remains applicable. Exact visual styling, dimensions, field minimum sizes, responsive breakpoints, movement increments, zoom limits, browser shortcut handling and security/storage/AI implementation remain deferred. No application code, Figma artifact, scope expansion or dependency approval. Batch 04 approval recorded; Batch 05 review follows.

<a id="recipient-experience"></a>
## Batch 05 — Recipient experience (approved)
Related: [UI-016 Access](USER_FLOWS_AND_SITEMAP.md#ui-016), [UI-017 Signing](USER_FLOWS_AND_SITEMAP.md#ui-017), [UI-018 Marks](USER_FLOWS_AND_SITEMAP.md#ui-018), [UI-019 Review](USER_FLOWS_AND_SITEMAP.md#ui-019), [UI-020 Submission](USER_FLOWS_AND_SITEMAP.md#ui-020), [UI-021 Viewer](USER_FLOWS_AND_SITEMAP.md#ui-021), [UI-025 Access unavailable](USER_FLOWS_AND_SITEMAP.md#ui-025). Governing: [REQ-002](../01-product/BUSINESS_RULES.md#req-002), [REQ-003](../01-product/BUSINESS_RULES.md#req-003), [REQ-010](../01-product/BUSINESS_RULES.md#req-010), [REQ-011](../01-product/BUSINESS_RULES.md#req-011), [REQ-012](../01-product/BUSINESS_RULES.md#req-012), [REQ-013](../01-product/BUSINESS_RULES.md#req-013), [REQ-014](../01-product/BUSINESS_RULES.md#req-014), [REQ-015](../01-product/BUSINESS_RULES.md#req-015), [REQ-016](../01-product/BUSINESS_RULES.md#req-016), [REQ-019](../01-product/BUSINESS_RULES.md#req-019).

### UI-016 — Recipient access resolution
Resolve link/account authorization and document state before rendering any private content. Selected lightweight loading state, then direct entry to assigned signing/viewing/submitted/final surface; no unnecessary welcome screen or compulsory login/OTP. Valid guest link permits scoped guest access; registered verified recipient may use authorized account route. Wrong-account or invalid context must not expose private data; safe sign-in/switch-account path only where applicable, never broaden token scope. Guest Light, registered user's confirmed theme, no owner navigation. Signing request 14 days; guest link 7 days subject to earlier revocation/request expiry; distinct final guest link 7 days subject to retention. Do not display countdown as authority; server decides. Self-only already explicitly activates at Step 4 transition and uses same signing workspace with contextual Step 4 label.

### UI-017 — Signing workspace
```text
[Brand] Agreement  [Your role: Signer] [Saved] [Review & Finish]
+--------------------------------------+--------------------------+
| PDF canvas: original + placeholders  | Your fields              |
| Page 1                               | Required: 2 / 4          |
| [Your Name: Alex Morgan]             | Name           Complete  |
| [Your Date: 01/12/2026]              | Date           Complete  |
| [Your Signature: Click to sign]      | Signature      Required  |
| [Other signer's placeholder]         | Checkbox       Required  |
|                                      | Text           Optional  |
| Page 2 ...                           | [Previous] [Next]       |
+--------------------------------------+--------------------------+
[Page navigation] [- 100% +] [Fit]       [Save state / retry]
```
Selected central vertically scrollable PDF and collapsible right navigation panel; header title, role, truthful save state, Review & Finish entry; no preparation palette, resizing, document edits or owner actions. No pre-completion download. First incomplete required field on entry, configured page order then top-to-bottom and left-to-right for ties; propose exact top coordinate then left coordinate and stable field ID tie break (row grouping tolerance deferred if needed). Click own field or list row to focus and scroll; next/previous includes optional fields, optional skip simply advances (does not clear value); no automatic submit. Distinct Next required shortcut selected in addition to all-field navigation, disabled when none remain. Progress valid required fields and groups only; optional invalid populated values must still be fixed. Other signers' placeholders contain no values and no editable control. Use text/icon plus color for required/complete/error/other-assigned distinctions. Preserve zoom geometry and original PDF. Proposed inline inputs for Name/Email/Text, accessible date control with DD/MM/YYYY display, direct checkbox/radio controls, signature/initials dialog; mobile focused field sheet may be used for text/date input when small field geometry makes interaction difficult, preserving PDF preview context. Name max120 Unicode, email max254 valid syntax, text default max500; local date initialized once and editable; required checkbox checked, required radio group exactly one, optional radio clear; optional nonblank validated. No editing identity from PDF fields, no silent truncation. Zoom +/-/Fit, page navigation footer, pinch on touch and modifier-wheel where supported; ordinary wheel scrolls. Exact focus timing, field minimum hit target, keyboard alternatives, text fit thresholds and rendering deferred.

### UI-018 — Signature and initials creation dialog
```text
Create signature (or initials)                         [Close]
[Type] [Draw] [Upload]
Type: [Enter mark text]
[Style 1 preview] [Style 2 preview] [Style 3 preview]
Ink: [Black] [Blue]
[Preview scaled to target field]
[Clear] [Cancel]                    [Apply to this field]
Optional separate action: Apply to all empty matching fields (N)
```
Selected dialog pattern from DOC-010. Selected Type/Draw/Upload tabs, Type default for new mark, previously saved applied same-type mark offered as explicit Use existing mark shortcut with preview; no automatic placement. Type nonblank text, three curated font styles (exact fonts later), black/blue ink; Draw mouse/touch canvas with clear/redraw, visible strokes, same ink options; Upload PNG/JPEG <=2,000,000 bytes, preview preserve aspect and original colors/transparency, no forced recolor; unsafe/blank/invalid rejected. Apply only confirmed action. Cancel/clear temporary mark never erases applied field. Editing applied field uses explicit replace; reusable marks distinct Signature vs Initials. Separate Apply to all empty matching fields action shows count and explicit confirmation, only empty matching assigned fields for same recipient/document/type; existing marks unchanged unless individually replaced. No cross-document library or automatic submission. Saved applied marks reusable explicitly on resume before submission; unconfirmed mark need not persist. Mobile dialog becomes full-height accessible sheet/dialog with touch canvas and scrollable controls; keyboard alternative Type/Upload. Exact font assets, canvas dimensions, image pixel bounds, mark limits and storage deferred.

### UI-019 — Contextual signing review
```text
Review your fields
Required complete: 4 / 4
[Name: Alex Morgan] [Edit]
[Date: 01/12/2026] [Edit]
[Signature: mark preview] [Edit]
[Checkbox: checked] [Edit]
[Optional text: empty]
[Issues if any / jump to field]
[Back to signing]                   [Finish Signing]
```
Selected contextual review panel replacing right navigation on desktop; mobile full-height contextual sheet. Review only own values, typed values/marks preview, blank optional clearly labeled, navigate to missing or invalid values and return without losing saved changes. Finish Signing disabled while validation unresolved or submission pending; allow retry on save failure and reconcile uncertain response. No separate consent checkbox/modal; explicit Finish Signing action is submission. Server verifies exact configuration, current access, active status, recipient, revision and values; all changes saved or atomically included. Show pending/saving/saved/failed, 2-second autosave after meaningful change, no fake saved or signed state. Unsaved leave warning; resume last confirmed values; replacement link keeps saved progress but revokes old access. Conflict recovery must not overwrite newer values or blindly resubmit. After confirmed submission lock editing permanently, even another tab. No success on progress 100% alone.

### UI-020 — Submitted, waiting and finalization states
```text
Your signature was submitted
[Waiting for remaining signers | Preparing final PDF |
 Final PDF temporarily unavailable | Completed]
[Review my submitted fields]  (while authorized before completion)
[View final PDF] [Download final PDF] (completed + authorized only)
```
Selected dedicated status surface in recipient workspace, with read-only return to own values and other placeholders while authorized. Distinguish confirmed recipient submission from document completion; viewer activity never blocks. No unfinished PDF download, no recipient retry-finalization control (owner manages). For finalizing show processing not invented percentage; failed shows submitted values retained, owner handling recovery, no manual finalize. Completed only after verified durable artifact; guest final access through distinct authorized final link, not automatic permission from signing link; provide safe instructions to check completion email/contact owner if needed. Registered authorized recipients can open final via Received; self-only owner can access owner details/final and receives completion email. Selected automatic status refresh while waiting or finalizing, with manual Refresh status fallback. Revalidate authorization on every refresh, do not expose final PDF before verified completion and valid final access, and stop or redirect safely on revoked/expired access. Refresh failure shows recoverable feedback without claiming completion. Refresh interval, backoff, transport and visibility handling remain System Design decisions; no real-time guarantee or new access entitlement. Guest exit safe without dashboard; registered return to Received, self-only owner to details. Cancellation/expiry revokes unfinished access; terminal registered metadata only per rules.

### UI-021 — Read-only viewer
```text
[Brand] Agreement [Viewer / Final document] [Download only if final]
+---------------------------------------------------------------+
| Optional page thumbnails | Read-only original or final PDF     |
|                          | No editable fields or owner logs    |
+---------------------------------------------------------------+
[Previous page] [Page 1 / N] [Next page] [- 100% +] [Fit]
```
Selected full-width document canvas, collapsible page thumbnails and footer page/zoom/fit controls consistent with signing. Active viewer sees original only, no overlays or values; submitted signer read-only own values plus placeholders before completion uses signing surface, not viewer-original route. Final viewer sees canonical final artifact only when authorized; final download enabled then, including guest only with valid separate final link. Viewer doesn't sign or delay completion; first successful authorized display recorded, not simply link click. No original-file download or logs, not a screenshot-prevention promise. Loading/render failure retry, unavailable state, mobile fit and pinch, accessible page controls.

### UI-025 — Access unavailable
Safe generic message for invalid/revoked/expired/unauthorized/missing link: "This document is unavailable. If you believe you should have access, contact the sender." No document title, recipient identity or sensitive reason for unauthenticated invalid context. Show more specific reason only when authorized, e.g. eligible registered terminal record title/status only; no access action. Eligible replacement guidance does not automatically reissue or extend expiry/retention. No owner contact data leaked; no new request link workflow introduced. Registered safe return to Received where authorized; guest no dashboard link. Handle state change during editing/submission by revalidating, disabling writes and safely removing unauthorized content.

### Mobile and accessibility
Mobile signing uses full-width PDF with compact header and sticky bottom field-navigation controls; selected expandable field list/review sheet, preserve current field when opening/closing; signature dialog adapts to full-height surface. No hover-only interaction; labelled controls and keyboard traversal, focus return after dialog, visible focus, screen-reader feedback for progress/save/errors, text alternatives to color, avoid controls covering current field. Page zoom/fit accessible without gesture. Actual touch dimensions, breakpoints, interaction timings and accessibility test matrix deferred. No full mobile preparation scope.

### Owner selections recorded (2026-12-01 IST)
Product owner submitted selections on 2026-11-30 UTC against DOC-011 v0.9; remaining proposed interactions accepted for review subject to these selections. No additional requirements. Batch 05 approved by product owner on 2026-12-01 IST (2026-11-30 UTC), exact revision v0.10, all eleven selections and remaining interaction rules.

| Decision | Selected behavior |
|---|---|
| Recipient entry | Direct authorized workspace after loading |
| Desktop signing layout | PDF canvas and collapsible right field navigation |
| Mobile signing layout | Sticky bottom navigation and expandable sheets |
| Field navigation | Previous/Next and Next required shortcut |
| Signature creation methods | Type / Draw / Upload tabs; Type default |
| Saved signature reuse | Explicit existing-mark shortcut and create/replace option |
| Bulk signature application | Separate Apply to all empty fields action with confirmation |
| Signing review layout | Contextual right panel; mobile full-height sheet |
| Post-submission experience | Dedicated status surface with read-only review link |
| PDF viewer layout | Full-width canvas, collapsible thumbnails, footer controls |
| Waiting for completion | Automatic status refresh with manual refresh fallback |

All previously approved privacy, authorization, validation, save/resume, explicit submission, mark reuse and bulk-application safeguards remain binding. Bulk application means empty matching assigned fields of the same type, signer and document only, with affected count and explicit confirmation. Automatic refresh is a status-reading interaction, not automatic submission, finalization retry, link renewal or an authorization bypass. Distinctive Figma design direction remains applicable. Exact visual design, dimensions, navigation focus details, PDF rendering, token/session security, signature image handling, status refresh mechanism and finalization architecture remain deferred. No application code, external Figma artifact, new dependency or scope expansion authorized. Batch 05 approval recorded; Batch 06 review follows.

<a id="theming-shared"></a>
## Batch 06 — Theming and shared components (approved)
Related: [UI-022 Appearance](USER_FLOWS_AND_SITEMAP.md#ui-022), [UI-023 Theme Studio](USER_FLOWS_AND_SITEMAP.md#ui-023), [UI-024 Developer showcase](USER_FLOWS_AND_SITEMAP.md#ui-024), [UI-026 Shared states](USER_FLOWS_AND_SITEMAP.md#ui-026). Governing: [REQ-022](../01-product/BUSINESS_RULES.md#req-022), [REQ-023](../01-product/BUSINESS_RULES.md#req-023), [REQ-024](../01-product/BUSINESS_RULES.md#req-024), [REQ-025](../01-product/BUSINESS_RULES.md#req-025), [REQ-026](../01-product/BUSINESS_RULES.md#req-026), [REQ-005](../01-product/BUSINESS_RULES.md#req-005), [REQ-013](../01-product/BUSINESS_RULES.md#req-013), [REQ-017](../01-product/BUSINESS_RULES.md#req-017), [REQ-019](../01-product/BUSINESS_RULES.md#req-019), [REQ-020](../01-product/BUSINESS_RULES.md#req-020).

### UI-022 — Appearance settings
```text
[Registered header / collapsible sidebar]
Settings    Profile | Appearance
Current appearance: [confirmed name] [pending/error feedback]
System [Use device appearance]
Built-in presets
[Light] [Dark] [Preset 3] [Preset 4] [Preset 5]
Each: sample UI thumbnail, name, active indication, Apply, Customize
Your themes (2 / 3 saved)             [Create theme] [Import JSON]
[Custom A] [Active if confirmed] [Apply] [Edit] [...]
[Custom B]                      [Apply] [Edit] [...]
[Reset application appearance to Light] [Refresh settings]
```
Selected mini-interface thumbnail cards for five built-in presets and separate System preference control; System resolves Light/Dark, not sixth preset or editable base. Exact three additional names/palettes deferred to design system. Explicit Apply on preset/custom/System, promptly preview valid selection globally with pending persistence indicator, confirm only after server ack; failure restores previous confirmed appearance. Built-ins immutable; Customize opens new Studio draft from preset. Custom cards show name/base, confirmed active state, Edit and overflow Rename/Duplicate/Export/Delete; apply only valid saved theme. New draft starts with contextual base/name dialog before Studio; Customize preselects its preset. Name trimmed 1–40, case-insensitive uniqueness and no reserved preset names. Three saved slots, show count and explain limit; allow unsaved preview even when full, block fourth save/duplicate/import save server-side. Duplicate opens contextual name dialog before Studio with source base fixed and copied tokens, new identity and unique name; explicit save, no auto apply. Rename dialog, delete confirmation explains active fallback to valid base or Light; atomic confirmed deletion/fallback. Reset application to Light uses lightweight explicit reset with server-confirmed feedback, no mandatory confirmation dialog; does not delete themes. Export only saved valid custom theme. Import opens file selection and validation, then Studio preview. Guest/public Light, registered confirmed personal theme across authenticated screens including signing/viewing, logout clears account cache. No New document action in Settings.

### UI-023 — Theme Studio
```text
[Back to Appearance] Theme Studio  [Name] [Base preset] [Unsaved]
+---------------------------+---------------------------------------+
| Colors                    | Isolated live preview                 |
| Typography                | [Sample dashboard] [Sample form]      |
| Shape / radius            | [Desktop / mobile preview]            |
| Density / spacing         | Sample cards, table, inputs, buttons   |
| Shadows                   | Status, error and focus examples       |
| [Validation summary]      | No real document or account content    |
+---------------------------+---------------------------------------+
[Reset unsaved changes] [Reset to base]       [Save] [Save & Apply]
```
Selected persistent registered shell (collapse as needed) and two-column Studio, left grouped controls, right isolated preview, sticky action bar. Mobile uses separate Controls and Preview tabs, no full mobile PDF preparation implied. Allowlisted color picker plus six-digit opaque hex input for approved primary/secondary/accent, background/surface, text/border, semantic success/warning/error/info categories; typography curated font/weights, bounded size, radius, density Compact/Default/Comfortable, curated shadow presets. Exact supported token list/ranges/fonts/pairs in WP-0203; no arbitrary CSS, font uploads or component-level override. Controls reflect primitive/semantic/component derivation, but end-user UI uses understandable names rather than raw implementation keys. Live preview uses Dashboard/Form tabs and desktop/mobile viewport selector; sample dashboard and form, synthetic data only, includes actual component states, not just color swatches. Selected viewport toggles are preview simulation, not full device emulation. Global appearance remains unchanged during edits; even inaccessible draft can preview isolated with warning. PDF appearance/geometry, recipient identity/color semantics and ink independent.
Validation: local field-specific invalid values, summary of failed relevant contrast pairs with observed ratio/required ratio and affected component/state, click issue to focus control. Normal text 4.5:1, large text 3:1, relevant non-text 3:1 with applicable exceptions; actual derived pair matrix later. Disable Save/Save & Apply while invalid; server repeats validation. Distinguish invalid input from accessibility warning; unsafe or malformed import rejected before preview. Show name collision/slot limit separately.
Save stores valid custom theme without applying. Save & Apply commits both consistently. When editing currently active theme's tokens, Save alone unavailable with explanatory message; name-only rename does not change appearance. Reset unsaved restores last saved or new base; Reset to base replaces draft tokens while retaining name/identity and requires explicit save/apply. Confirm reset to base when unsaved edits would be replaced; no theme history/undo. Warn before leaving/discarding unsaved changes, offer stay or discard; failed save retains edits. Pending apply rollback to confirmed theme on failure, no full reload.
Sync: account-scoped confirmed cache, reconcile authenticated load/reconnect/focus/manual refresh; System locally follows OS. No mandatory realtime push/offline queue. Stale writes rejected; proposed conflict panel with reload latest saved reference and retain unsaved edits for review, no automatic merge/overwrite. If cache invalid/deleted/incompatible use default until reconcile; never flash other account theme. Exact state/revision/cache architecture deferred.

### Import/export and custom management surfaces (UI-022/023)
```text
Import theme JSON
[Choose .json]  Maximum 100 KB
[Validation result / specific safe error]
Valid structure -> Studio preview -> Unique name -> Save / Save & Apply
```
JSON only, <=100,000 bytes inclusive; validate schema/version/required types/keys/ranges and safety. Unsupported future version, unknown keys, unsafe/malformed files rejected before preview; older schema only explicit tested migration. Structurally valid inaccessible colors can preview isolated with warnings; cannot save/apply until corrected. Imported theme is new draft, no automatic overwrite/save/apply. Unique name and slot required. Export version/name/base/allowlisted tokens only, no account IDs/secrets/unrelated settings/executable content; round-trip supported values. Exact schema/migrations/parser deferred. Selected import dialog with inline validation then Studio, export direct file action with clear failure feedback; no sharing marketplace.

### UI-024 — Developer component showcase
Separate developer/demo surface, not normal navigation. Selected catalog with searchable/category navigation and component detail showing variants, sizes, states, interactive props, token references and accessibility examples. Proposed categories: foundations (color/type/spacing/radius/density/shadow), buttons/links, inputs/selects/checks/radios, navigation/tabs, cards/tables, feedback/dialogs, document-specific reusable controls. Use synthetic data and independent theme preview; no account mutations, private documents, or production admin controls. Exact component inventory/variants and Figma library in WP-0203, Storybook versus other tooling and access/deployment during System Design; no tooling approval implied by this wireframe.

### UI-026 — Shared feedback and states
Selected reusable page/section/inline loading (skeleton for known content geometry, spinner for action), distinct no-data and no-match empty states, actionable error with safe retry, inline field error, nonblocking confirmed success feedback, persistent warning/banner for important failures, confirmation dialog for destructive/irreversible actions. Use accessible labels/icons, keyboard focus and announced meaningful updates; no color-only meaning. No fabricated percent for unknown duration. Keep local failure local when possible (e.g. list vs counts); no false zero, Saved, Sent, Signed or Completed. Preserve entered non-secret values and valid work on retry where safe. Session conflict, authorization revocation, expiry and finalization failure require contextual recovery, not generic success toast. Confirm destructive draft delete/cancel/theme delete and bulk mark apply; routine undoable field deletion and reversible archive remain as approved. Exact component dimensions, copy, animation, timeout and focus behavior deferred.

### Owner selections recorded (2026-12-01 IST)
Product owner submitted selections on 2026-11-30 UTC against DOC-011 v0.11; remaining proposed interactions accepted for review subject to these selections. No additional requirements. Batch 06 approved by product owner on 2026-12-01 IST (2026-11-30 UTC), exact revision v0.12, all thirteen selections and remaining interaction rules.

| Decision | Selected behavior |
|---|---|
| Built-in preset presentation | Mini-interface thumbnail cards and separate System control |
| Apply appearance interaction | Explicit Apply action on each theme |
| Custom theme management | Theme cards with Apply/Edit and overflow actions |
| New and duplicate theme creation | Contextual base/name dialog before Studio |
| Theme Studio desktop layout | Left grouped controls and right isolated preview; sticky actions |
| Theme Studio mobile layout | Separate Controls and Preview tabs |
| Preview modes | Dashboard/Form tabs and desktop/mobile selector |
| Accessibility validation | Inline errors and validation summary with jump-to-control |
| Reset to base preset | Confirm when unsaved edits would be replaced |
| Reset application appearance | Lightweight reset with confirmed feedback |
| JSON import/export | Import validation dialog then Studio; direct export |
| Developer component showcase | Category catalog and interactive component detail |
| Shared feedback components | Proposed contextual errors, loading, skeletons and confirmed success |

All previously approved theme scope, accessibility, persistence, isolation, slot limit, validation and reset/delete safeguards remain binding. For duplication, the source base and copied tokens are retained; the contextual dialog confirms the base and collects the new unique name, not a silent change of base. System is not a sixth preset or editable base. Preview consumes no saved slot and cannot mutate the active theme without explicit action; active-theme token edits require Save & Apply. Lightweight application reset does not remove custom themes; custom theme deletion still requires confirmation. Distinctive Figma visual direction remains applicable. Exact visual system, additional preset identities, token bounds, fonts, contrast matrix, component inventory, Figma artifacts and technical contracts remain deferred. No implementation or new dependency authorized. Batch 06 and consolidated WP-0202 approval recorded.

## Consolidated review — v0.13
All six batches individually approved; 65 selected decisions recorded, plus cross-application distinctive contemporary portfolio-quality Figma direction. No changes to approved selections in this consolidation.

| Batch | Approved revision | Decisions | Primary screen coverage |
|---|---|---:|---|
| 01 Application shell | v0.2 | 7 | Shared registered shell |
| 02 Authentication/account | v0.4 | 9 | UI-001–005, UI-009 |
| 03 Dashboard/management | v0.6 | 11 | UI-006–008 |
| 04 Preparation/sending | v0.8 | 14 | UI-010–015; reuse UI-017 |
| 05 Recipient experience | v0.10 | 11 | UI-016–021, UI-025 |
| 06 Theming/shared | v0.12 | 13 | UI-022–024, UI-026 |

Cross-batch consistency review: page-local New document on Dashboard/Documents; separate preparation/recipient workspaces; split-screen public authentication and guest Light; verified account/guest role boundaries; owner-only management and activity, separate signing values; four-step preparation with contextual review, explicit activation and self-only reuse; session-only 50-operation history; independent submission and verified finalization; separate final guest authorization; theme isolation, three saved custom slots, explicit save/apply and server-confirmed state. Approved business rules and PRD remain authoritative; no scope expansion. Responsive and failure states are specified across batches, not implemented or visually tested.

Deferred to WP-0203/0204/0205: visual concepts, identity, five preset palettes, fonts, token bounds and contrast matrix, component variants, exact dimensions/breakpoints, field hit targets, Figma screens and prototype. Deferred to System Design: auth/session/token rules, persistence and conflict mechanisms, PDF coordinate/rendering/storage, AI implementation, status refresh, finalization and showcase tooling. No implementation before G2/G3.

## Exit criteria
Approve Batch 01 shell layout and navigation before dependent wireframes. Complete all six batches, cover all 26 UI records and their applicable failure/responsive states, and obtain consolidated WP-0202 approval. No application implementation authorized.

Exit approval: product owner approved exact DOC-011 v0.13 on 2026-12-01 IST (2026-11-30 UTC), including all six batches, 65 choices, 26 screen records, validation evidence and documented deferred decisions. WP-0202 Done; WP-0203 next. Approval metadata only; no selected interaction changed.

## v0.14 — Owner-approved preparation workspace amendment

On 2026-12-01 IST the owner requested the following changes and accepted the resulting HTML revision 02 (commit `5cd9f29ed90653b498dfd353de1582ce72ef3e2e`). These supersede only conflicting preparation layout instructions in Batch 04. The four-step flow and contextual review remain unchanged.

- UI-010–014: integrate steps 1–4 into the existing top preparation header rather than a separate row. Wrap inside the header at narrow widths.
- UI-012: place zoom out, zoom in and fit controls alongside Undo/Redo in the top toolbar. Remove bottom toolbar and previous/next page controls. Stack PDF pages vertically with continuous scrolling and common zoom; retain the left Pages panel for direct jumps. Use the reclaimed height for the document canvas, with independently scrolling side panels. No change to logical PDF geometry, permissions or session history.
- UI-017 and UI-021 signing/viewing toolbars are unchanged. No new feature, screen, or business rule.

Reference: [owner-reviewed HTML revision 02](../../design-reference/index.html). Prior browser smoke evidence: 156/156 screen/viewport render checks, no observed page-level horizontal overflow or JavaScript errors; targeted header, canvas, scrolling, zoom, fit and page-jump checks passed. Actual PDF rendering and editor behavior remain implementation work. Full accessibility validation and font verification remain outstanding. Graph topology unchanged.


## CR-001 — Owner-approved overlap amendment (2026-12-06 IST)
Preserve canonical screen layout; CMP-30 and UI-013 wording only updated to advisory warning. Independently select/focus overlapping fields; retain keyboard/signing navigator access even for coincident rectangles. No new visual layout or confirmation step.

<!-- mudra-graph
[
  {
    "id": "DOC-011",
    "type": "document",
    "title": "Wireframes",
    "edges": [
      {
        "to": "DOC-010",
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
        "to": "UI-009",
        "type": "relates_to"
      },
      {
        "to": "UI-022",
        "type": "relates_to"
      },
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
        "to": "UI-014",
        "type": "relates_to"
      },
      {
        "to": "UI-015",
        "type": "relates_to"
      },
      {
        "to": "UI-017",
        "type": "relates_to"
      },
      {
        "to": "UI-016",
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
      }
    ]
  }
]
-->

## DEL v0.1 — UI-009 Profile extension

Owner approved the account-deletion and account-bound recipient authorization direction in conversation, 2026-12-16 IST (2026-12-15 19:25:13 UTC). This approves product direction, not an exact technical contract revision, implementation acceptance or deployment. Supersedes the prior exclusion of account deletion only. Candidate: reuse the existing Profile panels and accessible destructive confirmation dialog; show accurate irreversible warning, fresh identity proof, cancel/pending/error/success states and sign-in return only after verified deletion. Warn that personal data/drafts and account access are removed, sent documents and signature evidence remain subject to retention, management privileges are lost and independent valid recipient links remain usable. Do not promise immediate erasure of every backup/provider copy. No new screen, redesign or new dependency. Exact UI copy/layout and canonical HTML delta remain pending review; canonical HTML remains unchanged at this checkpoint.

## WP-0404-DRAFT v0.2

WP-0404-DRAFT v0.2 — owner-approved business amendment, 2026-12-27 IST. Remove PDFs and their associated fields atomically without additional confirmation; remove recipients and their assigned fields automatically. Allow incomplete radio groups in drafts; enforce at least two options before sending. Preserve LAST-PDF-01 and canonical HTML designs. No entry, migration registration, resource-limit or release approval inferred.

### WP-0404-DRAFT v0.2 — isolated implementation approval

Owner explicitly approved WP-0404-DRAFT v0.2 against `ee5ae39165ddcdb2659953a3183f207413c33a65` on 2026-12-27 IST: isolated backend implementation; DRAFT-01–03 retrieval, persistence and revision handling; provisional limits of 1,048,576 UTF-8 bytes, 500 fields, 250 radio groups and 10 recipients subject to performance validation; automatic removal of assigned fields on signer-to-viewer conversion; disposable testing of 0024–0026 only. Preserve LAST-PDF-01, canonical HTML, WP-0403 acceptance and F-03, account fences and all release gates. Permanent allocation/registration, hosted migration and public activation remain unapproved.
