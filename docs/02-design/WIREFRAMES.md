# Mudra — Wireframes

- ID: DOC-011
- Work package: WP-0202
- Revision: v0.2
- Approval: Proposed — Batch 01 owner selections recorded; formal batch approval pending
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

Every screen/surface is covered; shell decisions apply across relevant batches. Responsive and error/empty/loading states reviewed with each screen. Batch 01 is the current review only.

<a id="shell"></a>
## Batch 01 — Registered application shell (owner selections recorded; approval pending)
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
Product owner submitted selections on 2026-11-30 UTC against DOC-011 v0.1. Remaining shared interaction rules accepted for review subject to these selections; no additional requirements. Formal Batch 01 approval pending.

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

## Exit criteria
Approve Batch 01 shell layout and navigation before dependent wireframes. Complete all six batches, cover all 26 UI records and their applicable failure/responsive states, and obtain consolidated WP-0202 approval. No application implementation authorized.
