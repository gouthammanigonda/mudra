# Mudra — Wireframes

- ID: DOC-011
- Work package: WP-0202
- Revision: v0.1
- Approval: Proposed — Batch 01 application shell review pending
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
## Batch 01 — Registered application shell (proposed)
Related: [UI-006 Dashboard](USER_FLOWS_AND_SITEMAP.md#ui-006), [UI-007 Documents](USER_FLOWS_AND_SITEMAP.md#ui-007), [UI-008 Document details](USER_FLOWS_AND_SITEMAP.md#ui-008), [UI-009 Profile](USER_FLOWS_AND_SITEMAP.md#ui-009), [UI-022 Appearance](USER_FLOWS_AND_SITEMAP.md#ui-022). [REQ-001](../01-product/BUSINESS_RULES.md#req-001), [REQ-002](../01-product/BUSINESS_RULES.md#req-002), [REQ-020](../01-product/BUSINESS_RULES.md#req-020), [REQ-022](../01-product/BUSINESS_RULES.md#req-022).

Required destinations: Dashboard, Documents, New document, Settings (Profile and Appearance), Logout. No admin dashboard, no independent activity timeline nav, no theme studio outside Settings, no developer showcase in normal nav. All/Owned/Received and Archived remain document-list filters/tabs rather than new independent data scopes. Guests never enter registered shell. Unverified users cannot initiate and only access approved account/recovery/settings actions.

### Navigation options
All options use same content and features so comparison isolates navigation.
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

### Proposed shared interaction behavior
- Primary New document action accessible throughout registered shell; disabled/blocked for unverified account with verification guidance. Does not start a request until approved activation.
- Account control opens profile/settings/logout; Settings contains Appearance and Profile, no separate theme marketplace. Logout restores public Light and clears account-specific theme cache.
- Current section clearly indicated by text/icon plus visual selection, keyboard focus visible; mobile navigation proposed compact header with menu drawer, not entire desktop sidebar. Preserve current destination on collapse/expand. Sidebar preference persistence (if applicable) deferred; not an approved new requirement.
- Document detail and list share registered shell; document preparation and recipient workspaces have dedicated focused headers, not global shell navigation. Save/exit returns to management; session history resets on leaving editor. Recipient back navigation for registered users may return to Received; guests have no dashboard/settings link.
- Proposed default layout: global header with brand/account; main content has page title/action area, section content and contextual loading/empty/error states. No global search, notifications center, folders, favorites or new functionality added.
- Desktop first for preparation; auth/management/sign/view responsive. Small-screen preparation guidance retained. Exact breakpoint, spacing, component sizes and visual styling in later wireframe/design system reviews.

### Owner choices pending
1. Navigation option A/B/C/D or proposed alternative.
2. Placement of New document (sidebar, header, or page-only; ensure discoverable and respects selected layout).
3. Settings access (direct navigation, account menu, or both; Appearance remains inside Settings).
4. Mobile registered navigation (header + menu drawer, compact top navigation, or alternate).
5. If collapsible sidebar selected: default expanded or collapsed; icon rail labels/tooltips and keyboard accessible toggle required. Persistence not assumed.
6. Brand/account header and separate focused preparation/recipient workspaces for review.

## Exit criteria
Approve Batch 01 shell layout and navigation before dependent wireframes. Complete all six batches, cover all 26 UI records and their applicable failure/responsive states, and obtain consolidated WP-0202 approval. No application implementation authorized.
