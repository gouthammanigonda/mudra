# Mudra — Documentation Standards

> **Canonical visual references (owner direction, 2026-12-01 IST):** [Design system HTML](../../design-reference/design-system.html) · [All 26 screens — revision 02](../../design-reference/index.html). These two Git-tracked HTML files are the sole current visual source of truth. Approved requirements, business rules, permissions and screen/flow specifications still govern behavior; prototypes do not override them. Historical design-tool artifacts and source-archive copies are not alternative authorities.

- ID: DOC-003
- Version: 0.5
- Status: Approved
- Approval: Owner approved GV-01–08 (curved edges, existing workspace retained) on 2026-12-07 IST (2026-12-06 21:42 UTC); v0.5 records approved direction, implementation validation pending. Owner approved Graphite workspace and UI-01–05, UI-07–10, UI-14–15 on 2026-12-07 IST; v0.4 records direction, validation pending. Owner approved hybrid viewer direction GRAPH-08–10 on 2026-12-07 IST (2026-12-06 UTC); v0.3 records that direction. GRAPH-01–07 approved v0.2 on 2026-12-06 IST.
- Governing documents: DOC-001 v0.1 and DOC-002 v0.1 (approved)

## 1. Purpose
Maintain an inspectable, version-controlled source of truth for Mudra, a React, Node.js and MySQL e-signature portfolio project. Documentation must support implementation, change impact analysis and interview explanations without excessive administrative work.

## 2. Repository organization
Proposed paths, created only when needed:

```text
mudra/
  README.md
  AGENTS.md
  docs/
    INDEX.md
    00-governance/
      PROJECT_CONSTITUTION.md
      DOCUMENTATION_STANDARDS.md
      TASK_APPROVAL_PROTOCOL.md
    01-product/
      PRODUCT_VISION.md
      PRD.md
      features/
    02-design/
      DESIGN_SYSTEM.md
      screens/
      flows/
    03-architecture/
      HLD.md
      decisions/
      api/
      database/
    04-planning/
      MASTER_ROADMAP.md
      PROJECT_STATUS.md
      graph.json
      tasks/
    05-quality/
      TEST_STRATEGY.md
    06-release/
      DEPLOYMENT.md
```
The application layout will be determined during architecture. Visual designs must reference the two canonical HTML files identified above, with stable UI/CMP IDs and reviewed revision or Git commit identifiers where applicable. Do not introduce links to superseded design-tool artifacts. Never store secrets or actual customer documents in documentation.

## 3. Source-of-truth rules
The constitution governs all project work; approved specifications and ADRs govern their respective scope. Drafts never override approved records. If approved sources conflict, stop affected work and resolve the conflict with the owner. Store each fact in one canonical location and link to it elsewhere. Implementation and tests are evidence of actual behavior, not automatic amendments to requirements. Git history tracks changes; chat is a discussion channel, not the permanent record.

## 4. Stable identifiers
Use DOC, PC, AI, REQ, FEAT, UI, FLOW, ADR, API, DB, TASK, TEST and BUG prefixes. Allocate new IDs with at least three digits, never recycle them, and preserve existing rule IDs (including PC-01). IDs do not encode phase or status. Use descriptive filenames with IDs for individual records, e.g. FEAT-001-document-upload.md. Refer to IDs and relative Markdown links rather than duplicated content. Small related records may share a file.

## 5. Record metadata
Each substantial record contains ID, title, revision, approval state, accountable role, canonical location, related IDs and last meaningful update. Execution status is separate from approval state and finalized in DOC-005. Record approval evidence (date, approver and decision) and the exact approved revision. Use ISO dates (YYYY-MM-DD). Proposed, Approved, Superseded and Rejected are approval states. A new material revision is proposed while the previous approved revision remains authoritative. Use v0.x for initial drafts; after approval retain the exact approved revision rather than silently renumbering. Git commits preserve historical text.

## 6. Graph and hierarchy
Keep structured node and edge declarations in their canonical Markdown source files. docs/04-planning/graph.json is the deterministic generated machine-readable projection; never edit it by hand. Markdown/Mermaid graph views and the interactive viewer derive from that projection. Nodes have id, type, title and path (optional anchor). Edges have from, to and type. Approval and task status live in the relevant canonical records, not duplicated in graph.json.

Edge direction and meaning:
- contains: parent -> child; defines decomposition, no cycles; one canonical parent per node in the planning tree.
- depends_on: dependent -> prerequisite; scheduling edges must form a DAG (no cycles).
- specifies: requirement -> feature or specification.
- implements: task -> approved feature/specification.
- verifies: test -> requirement or feature.
- governs: decision -> affected specification or task.
- relates_to: non-blocking relationship, no scheduling implication.

Tree and dependency views are projections of the same graph. A node may have several dependencies and traceability links. Do not treat every relationship as a prerequisite. Check unique node IDs, existing endpoints, valid edge types, reachable paths, containment rules and dependency cycles. Add automated checks once repository tooling is established. Example only (not actual approved scope):

```json
{
  "nodes": [
    {"id":"FEAT-001","type":"feature","title":"Document upload","path":"docs/01-product/features/FEAT-001-document-upload.md"},
    {"id":"TASK-001","type":"task","title":"Implement upload","path":"docs/04-planning/tasks/TASK-001-upload.md"}
  ],
  "edges": [{"from":"TASK-001","to":"FEAT-001","type":"implements"}]
}
```

### 6.1 Graph automation — approved GRAPH-01–07

- GRAPH-01: Each graph record is declared in a JSON array inside a Markdown HTML comment beginning with the exact line `<!-- mudra-graph` and ending with the exact line `-->`. The source file supplies the path; the record supplies id, type, title, optional anchor and an edges array. Multiple records can share a file. The generator scans docs/**/*.md and root AGENTS.md / README.md; references in prose are not declarations.
- GRAPH-02: Each edge is explicit, with to and type, originating at the declared node. Declare containment on the parent, not the child. Never infer dependencies from mentions. Add a containment edge for every new non-root record.
- GRAPH-03: Migration preserves all 246 existing nodes and 1,173 typed edges from 9ea5fd65846f673d9661dda3d85d7651bc6e7400; existing IDs and anchors remain stable.
- GRAPH-04: The standalone explorer reads graph.json, with network, containment, dependency and neighbor exploration, search, filtering and source links.
- GRAPH-05: Generate using `python3 scripts/generate_graph.py`; verify using `python3 scripts/generate_graph.py --check`, `python3 scripts/test_graph.py` and `python3 scripts/validate_graph.py`. CI rejects drift, duplicate IDs/edges, invalid edge types/endpoints, missing anchors, multiple parents, unreachable records and containment/dependency cycles. Graph validation is structural, not proof of semantic completeness.
- GRAPH-06: Publish only viewer files and validated graph data through GitHub Pages on main, for the public repository; Pages settings and successful deployment must be verified. Do not publish private data or provision paid infrastructure.
- GRAPH-07: Every meaningful documentation/implementation batch must add the relevant records and relationships, regenerate, validate and commit them together. CI checks drift; it never rewrites main.

Example declaration payload (place inside the comment delimiters described above; not a real task):

```json
[{"id":"TASK-001","type":"task","title":"Example task","edges":[{"to":"FEAT-005","type":"implements"}]}]
```

Also add an explicit contains edge from the appropriate existing parent in its own declaration. Anchors must point to existing explicit HTML IDs. Use unique stable IDs, not duplicated references.

### 6.2 Hybrid visualization — GRAPH-08–10
- GRAPH-08: Cytoscape.js renders the generated graph. Default overview exposes only roadmap phases; expand containment, use directional dependency views or inspect selected neighborhoods. Full network is opt-in.
- GRAPH-09: Archify renders curated architecture specifications into standalone HTML, explicitly distinguished from implemented and verified runtime behavior. Pin renderer source, validate output and record evidence; do not infer architecture from graph mentions.
- GRAPH-10: Preserve Markdown declarations, graph.json generation, validation and public-only Pages publishing. Visualization tooling is independent of application dependencies. Browser and deployment checks remain required.

### 6.3 Explorer workspace
Approved documentation tooling direction: compact three-panel workspace, minimap, focus and direction highlighting, grouping, layout switching, breadcrumbs, fullscreen, branch controls, theme switching, compact Archify styling and explicit canonical status indicators. Graphite default; no product UI changes. Unknown status remains unknown. Implementation and validation tracked separately.

## 7. Minimum useful templates
Requirement: objective, actor, behavior, business rules, acceptance criteria, exclusions, links.
Feature: scope, user flow, dependencies, related screens/API/data, acceptance criteria and failure cases.
Screen: route/context, roles, states, interactions, accessibility, responsive behavior, approved design reference.
ADR: problem, options, decision, rationale, trade-offs, consequences, approval and supersession links.
Task: objective, approved specification links, prerequisites, acceptance criteria, verification evidence, execution status.
Test: linked requirement, setup, inputs, expected result, actual result/evidence when run.
API: operation, method/path, permissions, validation, request/response, error and retry behavior where applicable. Use OpenAPI if approved; avoid duplicating schema manually.

## 8. Updates and change control
For significant changes: identify affected records and graph neighbors, assess impact, propose revisions, obtain approval as required by DOC-002, implement, verify, and update canonical records and links in the same change set where feasible. No silent edits to approved meaning. Editorial corrections may be made without new approval if meaning is unchanged; log them in Git. Superseded decisions retain history and point to their replacements.

## 9. Navigation and handoff
INDEX.md links to governance, product, design, architecture, planning, quality and release records. PROJECT_STATUS.md is a concise handoff: current phase, approved baseline, active tasks, blockers, pending decisions, next eligible task, and links to evidence. Update after significant work. A new agent reads AGENTS.md, constitution, index and status, then only relevant specifications, decisions and code. Do not load every file unnecessarily.

## 10. Quality and maintenance
Use clear English, concise Markdown, relative links, fenced examples and Mermaid where useful. Distinguish examples from approved requirements. Document failure cases and limitations, not only happy paths. Keep design assets and version references traceable. Use synthetic examples, redact sensitive information, and never claim unrun tests passed. Prefer one useful record over several redundant files. Documentation is done when relevant links resolve, decisions and states are accurate, and another developer can continue the work.

## 11. Current boundaries
Graph automation direction GRAPH-01–07 and hybrid visualization direction GRAPH-08–10 are approved; actual execution and deployment evidence are recorded separately. Graph examples are illustrative only. Product scope and release gates are unchanged.

## 12. Node and edge visual refinement (GV-01–08)
Owner-approved: type-tinted rounded nodes with compact icons and text; smooth curved Bézier edges in every Cytoscape view; contextual relationship labels and prominent arrows; delayed source-backed hover cards and keyboard/touch alternatives; temporary connection highlighting restored on exit; labeled domain boundaries; status glyphs independent of type color; zoom-dependent identifiers and titles. Preserve existing workspace, graph semantics, canonical product design, and application dependencies. Omit unavailable source metadata rather than fabricate it. Validate browser interactions and visual quality before publication.
