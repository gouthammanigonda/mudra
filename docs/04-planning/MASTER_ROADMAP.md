# Mudra — Master Roadmap

> **Canonical visual references (owner direction, 2026-12-01 IST):** [Design system HTML](../../design-reference/design-system.html) · [All 26 screens — revision 02](../../design-reference/index.html). These two Git-tracked HTML files are the sole current visual source of truth. Approved requirements, business rules, permissions and screen/flow specifications still govern behavior; prototypes do not override them. Historical design-tool artifacts and source-archive copies are not alternative authorities.

- ID: DOC-004
- Revision: v0.1
- Approval: Approved — product owner, exact revision v0.1, 2026-11-29 (conversation)
- Accountable role: Product owner
- Updated: 2026-11-29
- Canonical location: docs/04-planning/MASTER_ROADMAP.md
- Governing records: DOC-001, DOC-002, DOC-003 (approved)

<a id="plan-000"></a>
## Objective and boundaries
Build a hosted, polished HelloSign-inspired portfolio project with React, Node.js and MySQL. Optimize for demonstrable engineering quality, not commercial parity. Work packages below are planning placeholders, not approved feature requirements. Product discovery determines scope. No application implementation before UI and architecture approval; feasibility investigations may be proposed separately. No claims of legal certification or production security without evidence.

## Reading the plan
PHASE and WP identifiers are approved planning extensions to DOC-003. The tree decomposes work; depends_on edges run from dependent to prerequisite. A phase gate must pass before the next phase starts. Independent packages may overlap once prerequisites are satisfied. Each package becomes detailed tasks only when its scope is known. Approval is separate from execution status. A material change reopens impacted gates, not the entire project. Security and testing begin in discovery/design and continue during implementation, not just Phase 05.

<a id="phase-000"></a>
## PHASE-000 — Initialization

| ID | Work package | Deliverable / exit condition |
|---|---|---|
| <a id="wp-0001"></a>WP-0001 | Governance baseline | Approve DOC-001 through DOC-005 |
| <a id="wp-0002"></a>WP-0002 | Repository bootstrap | Create Git repository, index, status and graph |

<a id="phase-001"></a>
## PHASE-001 — Product discovery

| ID | Work package | Deliverable / exit condition |
|---|---|---|
| <a id="wp-0101"></a>WP-0101 | Product vision | Capture owner ideas, goal and exclusions |
| <a id="wp-0102"></a>WP-0102 | Feature discovery | Inventory candidate features and prioritize release scope |
| <a id="wp-0103"></a>WP-0103 | Business rules | Define actors, permissions, document lifecycle and failure cases |
| <a id="wp-0104"></a>WP-0104 | Requirements approval | Approve PRD, scope and acceptance criteria |

<a id="phase-002"></a>
## PHASE-002 — UI/UX design

| ID | Work package | Deliverable / exit condition |
|---|---|---|
| <a id="wp-0201"></a>WP-0201 | User flows and sitemap | Map roles, navigation and key journeys |
| <a id="wp-0202"></a>WP-0202 | Wireframes | Specify screen structure and interactions |
| <a id="wp-0203"></a>WP-0203 | Design system | Define brand, tokens, components and accessibility rules |
| <a id="wp-0204"></a>WP-0204 | High-fidelity screens | Design all in-scope screens and responsive states |
| <a id="wp-0205"></a>WP-0205 | Prototype and approval | Review flows and approve design references |

<a id="phase-003"></a>
## PHASE-003 — System design

| ID | Work package | Deliverable / exit condition |
|---|---|---|
| <a id="wp-0301"></a>WP-0301 | Architecture and ADRs | Choose libraries, module boundaries and deployment model |
| <a id="wp-0302"></a>WP-0302 | Data and API contracts | Define MySQL schema, lifecycle and API contracts |
| <a id="wp-0303"></a>WP-0303 | Security and storage | Define authorization, private files, token lifecycle and threat model |
| <a id="wp-0304"></a>WP-0304 | Test and deployment strategy | Plan checks, environments, hosting and rollback |
| <a id="wp-0305"></a>WP-0305 | Architecture approval | Approve contracts, architecture and implementation slices |

<a id="phase-004"></a>
## PHASE-004 — Implementation

| ID | Work package | Deliverable / exit condition |
|---|---|---|
| <a id="wp-0401"></a>WP-0401 | Engineering foundation | Set up frontend, backend, migrations, linting and CI |
| <a id="wp-0402"></a>WP-0402 | Identity foundation | Implement approved identity, roles and access checks |
| <a id="wp-0403"></a>WP-0403 | Document foundation | Implement upload, private storage and PDF rendering |
| <a id="wp-0404"></a>WP-0404 | Editor workflow | Implement approved fields, placement and persistence |
| <a id="wp-0405"></a>WP-0405 | Request workflow | Implement recipients, sending and lifecycle |
| <a id="wp-0406"></a>WP-0406 | Signing workflow | Implement recipient access, consent, signing and completion |
| <a id="wp-0407"></a>WP-0407 | Supporting experience | Implement approved dashboard, audit and supporting features |
| <a id="wp-0408"></a>WP-0408 | Integration checkpoint | Verify full workflow and feature acceptance |

<a id="phase-005"></a>
## PHASE-005 — Quality and release readiness

| ID | Work package | Deliverable / exit condition |
|---|---|---|
| <a id="wp-0501"></a>WP-0501 | Regression and end-to-end | Verify happy paths and failures with evidence |
| <a id="wp-0502"></a>WP-0502 | Security and privacy review | Verify access isolation, token expiry and document handling |
| <a id="wp-0503"></a>WP-0503 | UX and performance review | Verify responsive states, accessibility and measured performance |
| <a id="wp-0504"></a>WP-0504 | Release approval | Resolve blockers and approve release candidate |

<a id="phase-006"></a>
## PHASE-006 — Deployment

| ID | Work package | Deliverable / exit condition |
|---|---|---|
| <a id="wp-0601"></a>WP-0601 | Staging and operations | Configure environment, secrets, migrations, backups and monitoring |
| <a id="wp-0602"></a>WP-0602 | Production deployment | Deploy approved release and verify live smoke tests |
| <a id="wp-0603"></a>WP-0603 | Portfolio handoff | Publish README, architecture diagrams, demo and interview notes |


## Approval gates
| Gate | Required evidence |
|---|---|
| G0 | Five governance documents approved; repository baseline and navigation verified. |
| G1 | Product vision, PRD, prioritized scope, business rules and acceptance criteria approved. |
| G2 | Design system, screen inventory, states, user flows and prototype reviewed and approved. |
| G3 | Architecture, API/data contracts, security, test strategy and delivery slices approved. |
| G4 | In-scope features integrated, acceptance checks executed, limitations documented. |
| G5 | Release candidate approved after security, regression and UX checks; blocking defects resolved. |
| G6 | Hosted demo smoke-tested; documentation and interview handoff complete. |

## Scope and delivery strategy
Candidate core journey: authenticated sender uploads a synthetic PDF, configures recipients and fields, sends a request; recipient signs via a restricted link; sender sees completion and audit history and can download the finalized document. Optional workspaces, templates, reminders and other capabilities are evaluated during discovery. A working vertical slice across React, Node.js and MySQL is preferable to separate frontend/backend silos. No real customer documents in public demo. Use synthetic data, access controls, quotas or restricted demo access as appropriate.

## Dependency graph
Canonical companion: graph.json (same directory once installed). Dependency direction: dependent -> prerequisite. Human-readable summary: initialization -> discovery -> design -> architecture -> implementation -> quality -> deployment. Within implementation: foundation -> identity -> documents -> editor -> request -> signing -> supporting experience -> integration. Architecture data, security and testing planning can overlap. Quality reviews can overlap. This initial schedule is conservative; refine dependencies once feature scope is approved.

## Current state and next action
See [Project status](PROJECT_STATUS.md) for the current execution state and approval evidence. The approved roadmap scope and gates remain unchanged.

## Validation and limitations
Graph contains only roadmap work packages, not detailed product requirements or implementation tasks. Validate IDs, edge endpoints, unique containment parents and acyclic dependencies. Paths refer to the initialized repository layout. The bootstrap baseline was verified; subsequent changes require validation. Roadmap v0.1 is approved; detailed feature scope remains unapproved.
