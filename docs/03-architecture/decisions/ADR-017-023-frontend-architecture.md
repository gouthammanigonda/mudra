# Mudra — Frontend architecture decisions

> Canonical visual references: [Design system HTML](../../../design-reference/design-system.html) · [All screens revision 02](../../../design-reference/index.html).

Owner approved FE-01–07 without changes for exact [DOC-014 v0.1](../FRONTEND_ARCHITECTURE.md) at commit `f259af9b514309fffd922cea32fc3d844ec9564c`, 2026-12-01 IST. G3 remains pending; detailed contracts and implementation not authorized.

<a id="adr-017"></a>
## ADR-017 — Feature boundaries and workspace

- Revision: v0.2; Approval: Approved structural amendment; Accountable: Product owner; Updated: 2026-12-09 IST.
- Problem: FE-01 in DOC-014 v0.1.
- Options: Feature-oriented frontend, shared pure packages, one-way imports, colocated tests; alternatives: Global layer-based folders; speculative shared abstractions.
- Decision: Feature-oriented frontend UI, centralized `src/api/` grouped by domain and screen/use case, shared pure packages, one-way imports, colocated tests. API functions may be reused across screens; feature hooks retain React Query ownership.
- Rationale and consequences: Locality and clear ownership; enforce import boundaries; create folders only when needed.
- Supersession: v0.2 amends API folder organization only; owner approved 2026-12-09 IST (05:28:25 UTC). See DOC-014 v0.2.

<a id="adr-018"></a>
## ADR-018 — Routing and layout

- Revision: v0.2; Approval: Approved amendment (FE-NAV-01 v0.1); Accountable: Product owner; Updated: 2026-12-26 IST.
- Problem: FE-02 in DOC-014 v0.1; safe navigation protection for UI-010 and future editing/studio screens requires blocking in-app and browser Back/Forward transitions cleanly without fragile history hacks.
- Options: `createBrowserRouter` + `RouterProvider` with reusable `useNavigationGuard` (`useBlocker` + `beforeunload`); alternatives: Retain `BrowserRouter` with monkey-patched `history`/`popstate`; adopt full route loaders/actions.
- Decision: Distinct public, registered, preparation and recipient contexts; lazy route groups; approved screen IDs. Migrate `BrowserRouter` to `createBrowserRouter` + `RouterProvider` without route loaders or new dependencies, and share `useNavigationGuard` (`useBlocker` + `beforeunload`) for dirty/in-flight/conflict exit protection.
- Rationale and consequences: Keep navigation and roles separate; protect unconfirmed work uniformly across in-app links, browser Back/Forward, refresh, and tab close while letting session expiry redirects proceed unimpeded; backend authorization remains authoritative; React Query owns server state and Zustand owns scoped client state.
- Supersession: v0.2 amends router API and shared navigation guard only; owner approved FE-NAV-01 v0.1 on 2026-12-26 against commit `dcda89c7019c0d8971e01616cf9cdf8640fdb49e`. See DOC-014 v0.3.

<a id="adr-019"></a>
## ADR-019 — State and API ownership

- Revision: v0.2; Approval: Approved structural amendment (DOC-014 v0.2); Accountable: Product owner; Updated: 2026-12-09 IST.
- Problem: FE-03 in DOC-014 v0.1.
- Options: React Query server state; scoped Zustand editor state; local/URL state; fetch transport with narrow upload adapter if needed; alternatives: Global store for all state; duplicate cache.
- Decision: React Query server state in feature hooks; scoped Zustand editor state; local/URL state; centralized fetch transport and domain API functions with narrow upload adapter if needed.
- Rationale and consequences: Scope sensitive data to actor/session; cancel and clear on transitions.
- Supersession: none.

<a id="adr-020"></a>
## ADR-020 — Autosave and history

- Revision: v0.1; Approval: Approved; Accountable: Product owner; Updated: 2026-12-01 IST.
- Problem: FE-04 in DOC-014 v0.1.
- Options: Serialized revision-aware autosave after 2 seconds idle; explicit save/submission reconciliation; session-only history; alternatives: Parallel writes; persisted undo stack.
- Decision: Serialized revision-aware autosave after 2 seconds idle; explicit save/submission reconciliation; session-only history.
- Rationale and consequences: Separate confirmed revision from local edit generation; reject stale writes.
- Supersession: none.

<a id="adr-021"></a>
## ADR-021 — Design system and theme architecture

- Revision: v0.1; Approval: Approved; Accountable: Product owner; Updated: 2026-12-01 IST.
- Problem: FE-05 in DOC-014 v0.1.
- Options: Mudra wrappers, shared deterministic tokens, Ant Design adapter, isolated preview, shared actual showcase specimens; alternatives: Raw vendor components or independent theme systems.
- Decision: Mudra wrappers, shared deterministic tokens, Ant Design adapter, isolated preview, shared actual showcase specimens.
- Rationale and consequences: Preserve HTML visual authority; validate tokens, portals, accessibility and font fidelity.
- Supersession: none.

<a id="adr-022"></a>
## ADR-022 — PDF workspace

- Revision: v0.1; Approval: Approved; Accountable: Product owner; Updated: 2026-12-01 IST.
- Problem: FE-06 in DOC-014 v0.1.
- Options: Shared rendering and geometry, distinct preparation/sign/view controllers, canonical page-space fields and bounded command history; alternatives: Pixel positions; one permission-blind editor.
- Decision: Shared rendering and geometry, distinct preparation/sign/view controllers, canonical page-space fields and bounded command history.
- Rationale and consequences: Coordinate contract and finalizer feasibility still pending; non-drag alternatives required.
- Supersession: none.

<a id="adr-023"></a>
## ADR-023 — Frontend performance and quality

- Revision: v0.1; Approval: Approved; Accountable: Product owner; Updated: 2026-12-01 IST.
- Problem: FE-07 in DOC-014 v0.1.
- Options: Lazy loading, scheduled PDF renders and cleanup, accessibility and visual verification; alternatives: Eager rendering; unmeasured virtualization dependencies.
- Decision: Lazy loading, scheduled PDF renders and cleanup, accessibility and visual verification.
- Rationale and consequences: Measure 50-page fixtures and actual browser behavior; no test pass inferred.
- Supersession: none.

<!-- mudra-graph
[
  {
    "id": "ADR-017",
    "type": "decision",
    "title": "Feature boundaries and workspace",
    "anchor": "adr-017",
    "edges": [
      {
        "to": "DOC-014",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-018",
    "type": "decision",
    "title": "Routing and layout",
    "anchor": "adr-018",
    "edges": [
      {
        "to": "DOC-014",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-019",
    "type": "decision",
    "title": "State and API ownership",
    "anchor": "adr-019",
    "edges": [
      {
        "to": "DOC-014",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-020",
    "type": "decision",
    "title": "Autosave and history",
    "anchor": "adr-020",
    "edges": [
      {
        "to": "DOC-014",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-021",
    "type": "decision",
    "title": "Design system and theme architecture",
    "anchor": "adr-021",
    "edges": [
      {
        "to": "DOC-014",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-022",
    "type": "decision",
    "title": "PDF workspace",
    "anchor": "adr-022",
    "edges": [
      {
        "to": "DOC-014",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-023",
    "type": "decision",
    "title": "Frontend performance and quality",
    "anchor": "adr-023",
    "edges": [
      {
        "to": "DOC-014",
        "type": "relates_to"
      }
    ]
  }
]
-->
