# Mudra — Frontend Architecture

> **Canonical visual references:** [Design system HTML](../../design-reference/design-system.html) · [All 26 screens — revision 02](../../design-reference/index.html). Use these two files for visual parity and [DOC-012](../02-design/DESIGN_SYSTEM.md) for component/token contracts. No redesign or prototype script reuse as production code.

- ID: DOC-014
- Work package: WP-0301, Batch 03
- Revision: v0.3
- Approval: v0.1 approved 2026-12-01 IST; v0.2 centralized API structure approved by owner 2026-12-09 IST (conversation, 05:28:25 UTC); v0.3 FE-NAV-01 v0.1 routing amendment approved by owner 2026-12-26 IST against commit `dcda89c7019c0d8971e01616cf9cdf8640fdb49e`. Remaining decisions unchanged.
- Execution: Done (architecture direction; implementation/contract verification deferred)
- Accountable role: Product owner
- Updated: 2026-12-26 IST
- Canonical location: docs/03-architecture/FRONTEND_ARCHITECTURE.md
- Governing: [HLD](HLD.md), [system-shape ADRs](decisions/ADR-001-005-system-shape.md), [technology ADRs](decisions/ADR-006-016-technology-stack.md), [PRD](../01-product/PRD.md), [business rules](../01-product/BUSINESS_RULES.md), [screen inventory](../02-design/USER_FLOWS_AND_SITEMAP.md), [wireframes](../02-design/WIREFRAMES.md), [design system](../02-design/DESIGN_SYSTEM.md).

## 1. Design principles and proposed workspace

Feature-oriented React SPA in one pnpm repository. Use simple functions, clear names and feature boundaries rather than excessive generic wrappers. The proposed tree is a target, not files created now; only create directories when needed.

```text
mudra/
  apps/
    web/
      src/
        app/
          providers/
          routing/
          layouts/
          App.tsx
        api/               # Centralized transport and domain/screen API operations
          apiClient.ts
          ApiError.ts
          auth/
            signIn.api.ts
            index.ts
          # Other domains added only as needed
        features/
          auth/
          account/
          dashboard/
          documents/
          preparation/
          signing/
          viewer/
          themes/
          showcase/
        shared/
          ui/              # Mudra DS, CMP families
          pdf/             # render surface / page / viewport / overlay primitives
          hooks/           # genuinely reusable hooks only
          lib/             # framework-independent helpers
          styles/          # reset, global layout and CSS token application
        main.tsx
      .storybook/
      tests/e2e/
    server/                # API and worker roles, detailed in Batch 04
  packages/
    contracts/             # safe shared Zod schemas and types; WP-0302
    design-tokens/         # primitives, semantic derivation and validation
    pdf-geometry/          # pure coordinate math shared with server
  docs/
  design-reference/
  scripts/
```

Typical feature (preparation): pages/, components/, hooks/, store/, model/, tests/ only as needed. Route page coordinates data and views; components render or invoke feature actions; central api/<domain>/ owns endpoint functions and response validation; feature hooks own query/mutation definitions; model holds pure validation/commands; store holds transient editor interaction state. Colocate small types/helpers and unit tests near code. Split files by responsibility when useful, not by a mandatory number of files.

Dependency direction: app -> features -> api or shared -> pure workspace packages. API code cannot depend on app, features or shared UI; shared presentation cannot import API functions. API domain modules expose narrow public entry points, and reuse a single operation rather than duplicating it across screens. App composes feature public entry points. Features do not import app or other feature internals; cross-feature flows compose at route/application boundary or explicitly shared public primitives. Shared UI/PDF cannot import feature stores or APIs; receive data/callbacks. Shared packages cannot import browser/server app code; contracts must not include secrets, database rows or server-only authorization implementations. No catch-all global store, duplicated vendor wrapper APIs, circular imports or speculative abstraction. Enforce via import lint rules and boundary tests in WP-0401. Use direct imports inside feature, small public exports at boundaries, no deep import across features. No mandatory barrel in every folder.

## 2. Screens, layouts and access

Use React Router declarative routing with route-level lazy loading; proposal is logical routing, not final public API/token contracts. Preserve all 26 approved screen IDs; not every surface is a route. Session resolution shows stable loading, then redirect/denial as appropriate; route guards only UX, server enforces all access. Preserve safe intended destination only after verification and matching invitation identity, no arbitrary external redirect. Never put raw token or signed values in query cache keys, analytics or logs. Link exchange, URL scrub and session separation designed in WP-0303.

| Screen IDs | Feature / route group (logical) | Layout and behavior |
|---|---|---|
| UI-001–005 | auth; sign in/register/verify/forgot/reset | Public focused Light; verification/recovery may have link context |
| UI-006 | dashboard | Registered shell; owner/received authorized projections |
| UI-007–008 | documents; list and owner details | Registered shell; owner management distinct from recipient experience |
| UI-009 | account | Registered settings Profile; no guest settings |
| UI-010–012 | preparation; draft steps 1–3 | Focused preparation layout; top integrated four-step progress, editor desktop-first |
| UI-013 | preparation review | Contextual checkpoint, not a fifth step |
| UI-014–015 | send / request confirmation | Step 4 requested-signing path; self-only uses UI-017 instead |
| UI-016 | recipient access resolution | Restricted entry; link/account context validated server-side |
| UI-017–020 | signing, mark dialog, review and completion/waiting | Focused workspace; self-only Step 4 reuses signing; mark/review contextual |
| UI-021 | viewer | Restricted read-only; final download only Completed and authorized |
| UI-022–023 | themes; Appearance/Studio | Registered settings/specialized studio, isolated preview |
| UI-024 | showcase | Approved developer/demo surface, synthetic data only; Storybook separate tool |
| UI-025–026 | access unavailable; loading/error/empty | Shared safe surfaces, contextual states not all standalone routes |

App providers: root error boundary, QueryClient, identity/session resolution, theme resolver and route layouts; registered and guest scopes separated. Public and guest Light even if registered preference is Dark. No owner shell in guest context. Navigation/role checks based on server-resolved context; no flash of another account's cached data. Lazy load PDF.js/editor/signing code and Theme Studio on demand; keep accessible skeletons and scoped error boundaries; route guards prevent incompatible views, not server authorization. Preserve mobile auth/management/sign/view, preparation desktop-first with approved narrow-screen guidance. No new full mobile editor.

## 3. Data and state ownership

| Owner | Examples | Lifecycle |
|---|---|---|
| React local state | Dialog open, local form edits, show password, hover/focus | Component or workflow scope |
| URL search params | Document list search/filter/sort/page, safe navigable identifiers | Shareable non-sensitive navigation state; never signing token/value |
| React Query | Authorized document/dashboard/recipient projections, profile, themes, request status | Server cache keyed by auth context and resource; invalidate after success |
| Zustand editor/session store | Working field configuration, selection, active page, zoom, command stacks, save revision | New store per editor document/session; destroy on leave; no persistent middleware |
| Theme Studio local/store | Isolated unsaved theme draft and preview controls | Discard/reset independently; never changes active theme before Save & Apply |
| Server MySQL/storage | Confirmed revisions, original files, role/state, signed values, actual saved themes | Authoritative; no competing browser persistence |

Registered and guest cache separation: use distinct context/query-client lifecycle or scoped keys with explicit cancellation/removal on actor change. Query keys contain safe opaque resource IDs and scope, not tokens/email/signature bytes. Sensitive PDF/signing/guest responses not persisted in localStorage, query cache disk or service worker; blob URLs, PDF loading/render tasks, local stores and object URLs disposed on scope change or revocation. Do not cache protected documents in public browser/CDN. Non-sensitive theme preference cache, if approved, keyed to account, cleared on logout, server synced on load/reconnect/focus. Actual protected response cache headers and guest session mechanism WP-0303.

### Data flow and HTTP layer
```mermaid
flowchart TD
  P[Feature route / component] --> Q[Feature query or mutation hook]
  Q --> F[Central domain API functions]
  F --> T[Shared fetch transport]
  T --> A[Same-origin server API]
  A --> D[(Authoritative MySQL / private storage)]
  P --> S[Scoped editor command store]
  S --> M[Autosave mutation]
  M --> T
  A --> Q
  Q --> P
```
Native fetch wrapper handles same-origin credentials per approved auth design, JSON/binary response types, abort signals, sanitized errors and correlation ID; no automatic generic retries of unsafe writes. API contracts and error mapping finalized WP-0302. File upload progress may require a narrow XMLHttpRequest adapter where browser fetch does not provide reliable progress; preserve cancel/retry and successful files; no Axios or extra library required. This is an implementation proposal requiring compatibility checks, not a new external dependency. Use feature query keys, explicit stale time by resource, targeted invalidation and abort stale queries. No second global copy of server records in Zustand. Auth errors handled safely; role/access failure prevents protected content. User-facing errors and accessible status from CMP-22/23. Keep only transient snapshots of draft/editable signer values in workflow state. Explicit sign/activate actions reconcile uncertain response using server status/idempotency, never assume success after lost response.

### Autosave and conflicts (REQ-005/007/013)
After 2 seconds idle, save latest meaningful configuration/value changes; serialize writes per draft/session, send base revision and handle stale conflict without overwriting confirmed data. Track local edit generation separately from server revision: save acknowledgement only clears dirty flag if it covers current generation. If more edits occur during request, queue newest snapshot after acknowledgement; no overlapping writes or stale acknowledgement rollback. Explicit Save/Continue/Send waits for confirmed current revision, or approved atomic final submission includes validated latest values. Leaving with dirty or failed save requires explicit recovery/warning; no reliance on unload request. Signer autosave and final submit remain separate from owner editor. Cancel/revocation/stale response must not restore editable state after lock. No hidden persistence of undo/redo or values in browser storage.

## 4. Mudra design system and theming

Shared UI contains foundation-level wrappers and composite components only where reusable (CMP-01–24 shared candidates, domain patterns CMP-25–36 may live in features/shared PDF as appropriate). Maintain explicit mapping of all 36 CMP IDs, applicable variants/sizes/states, keyboard behavior, stories and visual evidence. Avoid blindly wrapping every Ant Design prop or replicating every library component. Expose small meaningful domain-neutral APIs; controlled value/onChange where applicable, visible labels, accessible names, loading width stable, error/disabled/read-only differences, forwarded native attributes and focus where needed. Composition first; feature-specific logic never in button/input or shared layout components. Example: Button variant primary/secondary/tertiary/destructive/icon-only, size small/medium/large, pending label, accessible name for icon-only, type defaults to button; avoid prop explosion and per-screen color overrides.

```text
approved preset + allowed custom values
             |
         primitives
             |
        semantic tokens
             |
        component aliases
          /           \
   CSS variables       Ant Design adapter
          \           /
        Mudra components
             |
       feature screens
```

Pure design-tokens package: five immutable presets Light/Dark/Voltage/Ultraviolet/Afterglow, 13 colors + 7 other editable values, deterministic derived roles and contrast validation. Semantic names and component aliases from DOC-012; no raw preset colors in components. Ant Design ConfigProvider adapter maps approved roles/components; CSS variables and SCSS modules consume same resolved token object. Theme selection and persisted configs from server; System resolves Light/Dark only, no sixth preset. Guest/public forced Light; isolated Theme Studio draft preview uses nested provider and scoped CSS variables, overlay/modal/popover containers must inherit intended scope, not leak preview colors globally. Validate contrast and allowed inputs in shared deterministic code and server independently; invalid preview shows issues and blocks Save/Apply; no silent clamp. Active edit Save & Apply atomic; deleting active reverts to base; separate Save and Save & Apply, versioned import/export <=100KB, three saved customs/account, name <=40, reject stale writes. Keep signature ink, ten recipient assignment colors and geometry independent of theme. Preserve Archivo Black display, Inter UI and approved mark fonts; verify licensed assets and no silent signature font substitution.

Storybook is component development/test environment (synthetic data), not canonical product UI. UI-024 in-app developer showcase remains required: use same actual Mudra components, variant/state controls, token references; use shared specimen metadata where sensible, avoid maintaining two independent component catalogs or duplicating CSS. Access policy for exposed showcase before release. Verify all applicable component states, five themes and densities, responsive examples and accessibility; do not infer from HTML specimens alone. Portals, focus, 320px reflow, 200% text, contrast, touch targets and non-drag alternatives tested.

## 5. PDF editor and signing architecture

Shared PDF primitives render pages and expose page viewport transforms, scroll/page navigation and overlay layer. Three separate feature controllers: preparation editable field definitions; signer assigned-value entry and own read-only submission; viewer read-only server-authorized representation. Owner management projection separate; cannot see other submitted values until finalization. No guest access to preparation or owner timeline. The original PDF remains unchanged until worker writes final artifact. Use canonical HTML layout: four-step header at top, zoom adjacent to undo/redo, continuously stacked pages, no preparation bottom navigation; other recipient toolbars as approved.

```text
PreparationWorkspace (feature)
  PreparationHeader / EditorToolbar
  FieldPalette
  PDFWorkspace (shared rendering)
    PageStack
      PDFPage (PDF.js canvas/text layer as applicable)
      FieldOverlayLayer (feature-provided render callbacks)
  FieldProperties
  useEditorSession + editor commands + save controller
```

Use stable page identity (file + page or server page ID; exact contract WP-0302); reorder changes sequence not coordinates. Geometry proposal: PDF user-space coordinates with x/y/width/height in PDF units and page identity, relative to a defined page coordinate frame; shared pure transformations map canonical rectangle to PDF.js viewport and back. Prefer explicit PDF native bottom-left axes with page-box offsets accounted for, not browser top-left pixels; final choice of origin/rotation, page boxes, user units, rounding, clipping and field orientation must be recorded in WP-0302, verified against fixtures before treating as final contract. Transform four rectangle corners rather than simply dividing by zoom; CSS transforms, viewport rotation and canvas device pixel scaling are distinct. Zoom/display resize changes projection only. Use bounding checks in canonical space, cross-page move resolves target page via hit testing and inverse transform, revalidate dimensions/rotation and overlap; viewer and server finalizer consume same agreed geometry. Never persist DOM positions, pointer delta or transient zoomed pixels.

Gesture flow: interact.js handles pointer tracking; ephemeral preview updates are cheap, commit one validated command per completed gesture/batch. Model operations Add/Move/Resize/Remove/Assign/Update/Duplicate/Paste, batch multi-select/AI placement; group radio choices per rules. Immutable before/after patches or bounded snapshots chosen for clarity and memory after spike, single operation per gesture/batch; history cap 50, undo moves command to redo and autosaves new current state, redo symmetrical, new edit clears redo. Do not track zoom/selection/pointer frames as document changes. Leaving editor or refresh destroys history; explicit save does not. Reopened saved configuration starts as baseline with empty history. Keyboard/properties controls dispatch same commands for placement/move/resize; keyboard shortcuts scoped to editor, not text input. Bounds, eligibility and required checks both client and server; manual field overlap is advisory only under CR-001 and must not block activation. Warnings cannot bypass other server activation checks. Ensure every overlapping field can be selected independently by keyboard and signing navigation.

Render strategy: visible/nearby pages scheduled, lazy canvas rendering with cancellation, reserve page dimensions to prevent jumps, keep page identities/overlays stable while canvas may unload; measure first with 50-page limit before adding virtualization dependency. Control zoom with page-space reprojection and memory bounds. Separate pointer-frequency preview from committed model state; use narrow Zustand selectors and memoization only where justified. Dispose PDF loading tasks, render tasks, worker handles, object URLs and event listeners on route changes. File validation and safe handling on server; client is usability only. signature_pad input isolated to mark dialog; typed/drawn/uploaded variants, explicit apply, per-request reuse through approved authorized persistence. No reusable signature profile or raw signature logging. Preview/finalization fidelity and PDF-engine choice conditional on rotated/cropped/mixed-size pages, annotations/forms, custom font glyphs, large files and unsafe input fixtures.

## 6. Verification and implementation sequence

| Slice | Primary acceptance coverage |
|---|---|
| WP-0401 app shell, contracts, shared design tokens/UI | Build, boundary rules, all token derivations, initial CMP stories |
| WP-0402 identity & access | Login/registration/recovery, safe return, session cache isolation |
| WP-0403 PDF foundation/upload | Upload limits/progress/cancel, multi-page rendering, geometry fixtures |
| WP-0404 preparation | Field types, resize/move/selection, history, autosave/conflict, keyboard |
| WP-0405 request flow | Server-confirmed send/activation, error/retry, immutable config |
| WP-0406 signing/viewer | Own values, required navigation, submission/reload/resume, final access |
| WP-0407 dashboard/themes/showcase | Filters, owner actions, themes/contrast, component documentation |
| WP-0408 integration | Approved 26 screens and 26 acceptance scenarios, cross-role workflows |

Use Vitest for pure reducers/commands, token derivation, geometry, serialization and autosave state machine; React Testing Library for accessible UI/feature interactions; Playwright + axe for route, keyboard, auth/access, responsive and visual checks with canonical references. Manual screen reader/keyboard, focus, fonts and PDF fixture reviews still required. No fake network success or mock-only security coverage. No runtime tests or production implementation executed by this document. Actual routes, API schema, access session design, package versions, PDF geometry/finalization spike and performance budgets require later review.

## 7. Batch 03 proposed decisions

| ID | Decision |
|---|---|
| FE-01 | Feature-oriented UI workspace with centralized api/ grouped by domain and screen/use case; small shared pure packages, one-way imports and colocated tests. |
| FE-02 | React Router route groups, separate registered/public/guest/preparation/recipient layouts and scoped lazy loading; preserve screen IDs and server authorization. |
| FE-03 | React Query for server state, scoped Zustand editor state, local/URL state where suitable; fetch transport plus narrow upload-progress adapter if required. |
| FE-04 | Serialized revision-aware autosave, 2s idle, explicit save/submit reconciliation and per-session history, no sensitive browser persistence. |
| FE-05 | Mudra wrapper/component layer, SCSS/CSS variables and AntD adapter from shared token derivation; separate isolated Theme Studio and shared actual Storybook/UI-024 specimens. |
| FE-06 | Shared PDF rendering/geometry with distinct preparation/sign/view controllers, page-space fields and bounded command history; no fixed pixel storage. Geometry contract/engine feasibility pending. |
| FE-07 | Route/component lazy loading and page rendering scheduling with cleanup, accessibility/visual/functional tests against canonical HTML; no unmeasured extra dependencies. |

Approval of this revision authorizes frontend architecture direction, not final API/schema/security contracts or application implementation. After review record selected ADRs; proceed to Batch 04 backend, worker and deployment architecture. WP-0302–0305 and G3 remain required.

## Batch 03 approval — 2026-12-01 IST

Owner approved FE-01–07 without changes for exact v0.1 at `f259af9b514309fffd922cea32fc3d844ec9564c`. [ADR-017–023](decisions/ADR-017-023-frontend-architecture.md) record the decisions. Detailed contracts, geometry feasibility and production validation remain required; G3 pending (historical v0.1 approval).

### v0.2 — API organization amendment (2026-12-09 IST)

Owner approved the centralized `src/api/` structure described in conversation at 05:28:25 UTC: one transport, module subdirectories, screen/use-case files and shared operations without duplication. React Query hooks stay in features; no new dependency, public API, schema, security or deployment change. G3 is conditionally approved and WP-0402 remains subject to F-01/F-02. Implementation and CI verification are tracked in PROJECT_STATUS.md.


### v0.3 — FE-NAV-01 routing amendment (2026-12-26 IST)

Owner explicitly approved FE-NAV-01 v0.1 on 2026-12-26 against commit `dcda89c7019c0d8971e01616cf9cdf8640fdb49e`: migrate `BrowserRouter` to `createBrowserRouter` and `RouterProvider` with zero route loaders or new dependencies so shared navigation protection (`apps/web/src/shared/hooks/useNavigationGuard.ts`) can use React Router's `useBlocker` alongside `beforeunload`. Preserves existing providers, error boundaries, `SessionProvider`, `RouteGuard`, React Query server state ownership, and scoped Zustand client state ownership. Uncertain server outcomes require reconciliation and `Discard & leave` cancels local operations without deleting server-confirmed documents. See [ADR-018 v0.2](decisions/ADR-017-023-frontend-architecture.md#adr-018).

## Resource-conscious frontend supplement — 2026-12-11 IST
Owner-approved MICRO-01/06: [Micro resource and portability direction](DEPLOYMENT_STRATEGY.md#micro-resource-portability). Browser PDF.js visible/nearby rendering, cancellation/disposal and lazy loading; compact client-side marks with preview, fidelity and independent server validation. Consume centralized product quotas; no host-specific component logic or visual changes. Verify memory, accessibility and PDF geometry; further optimization only when evidence warrants.

<!-- mudra-graph
[
  {
    "id": "DOC-014",
    "type": "document",
    "title": "Frontend Architecture",
    "edges": [
      {
        "to": "DOC-013",
        "type": "depends_on"
      },
      {
        "to": "DOC-012",
        "type": "depends_on"
      },
      {
        "to": "DOC-011",
        "type": "depends_on"
      },
      {
        "to": "DOC-010",
        "type": "depends_on"
      },
      {
        "to": "DOC-009",
        "type": "depends_on"
      },
      {
        "to": "ADR-005",
        "type": "depends_on"
      },
      {
        "to": "ADR-007",
        "type": "depends_on"
      },
      {
        "to": "ADR-008",
        "type": "depends_on"
      },
      {
        "to": "ADR-011",
        "type": "depends_on"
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
        "to": "UI-016",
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
        "to": "UI-025",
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
