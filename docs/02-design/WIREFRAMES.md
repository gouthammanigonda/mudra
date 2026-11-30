# Mudra — Wireframes

- ID: DOC-011
- Work package: WP-0202
- Revision: v0.4
- Approval: Proposed — Batch 01 approved; Batch 02 owner selections recorded; formal batch approval pending
- Execution: In progress
- Accountable role: Product owner
- Updated: 2026-12-01 (IST)
- Canonical location: docs/02-design/WIREFRAMES.md
- Governing baseline: [DOC-010 User Flows and Sitemap v0.2](USER_FLOWS_AND_SITEMAP.md), [DOC-008 Business Rules v0.11](../01-product/BUSINESS_RULES.md), [DOC-009 PRD v0.2](../01-product/PRD.md), approved.

## Purpose and boundaries
Define low-fidelity layout, information hierarchy, controls, navigation and screen states before visual design. Wireframes are not application code, final colors, fonts, tokens or approved implementation contracts. Existing UI IDs remain canonical in DOC-010; this document will link to them rather than create duplicate screen identities. All layouts and options below are proposed until approved.

## Review batches (proposed)
| Batch | Scope | Related screen IDs |
|---|---|---|
| 01 | Registered application shell and main navigation | UI-006, UI-007, UI-008, UI-009, UI-022 |
| 02 | Authentication and account | UI-001–005, UI-009 |
| 03 | Dashboard, documents and owner details | UI-006–008 |
| 04 | Document preparation, review and send | UI-010–015 |
| 05 | Recipient access, signing, viewing and feedback | UI-016–021, UI-025 |
| 06 | Appearance, Theme Studio, showcase and shared states | UI-022–024, UI-026 |

Every screen/surface is covered; shell decisions apply across relevant batches. Responsive and error/empty/loading states reviewed with each screen. Batch 01 approved; Batch 02 is the current review.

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
## Batch 02 — Authentication and account (owner selections recorded; approval pending)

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
Product owner submitted selections on 2026-11-30 UTC against DOC-011 v0.3; remaining proposed interactions accepted for review subject to these selections. Formal Batch 02 approval pending.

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
Exact visual system and Figma concepts in WP-0203/0204; prototype in WP-0205. Password policy, supported reauthentication, provider/session mechanics, secure redirects and email resend/reissue details in System Design. No scope expansion. Proceed to Batch 03 only after formal Batch 02 approval.

## Exit criteria
Approve Batch 01 shell layout and navigation before dependent wireframes. Complete all six batches, cover all 26 UI records and their applicable failure/responsive states, and obtain consolidated WP-0202 approval. No application implementation authorized.
