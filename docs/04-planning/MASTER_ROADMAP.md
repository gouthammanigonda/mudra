# Mudra — Master Roadmap

> **Project paused — 2026-12-28 IST (owner direction).** Start with the [long-term pause and restart handover](PAUSE_HANDOVER_2026-12-28.md) for exact main/develop/feature PR checkpoints, remaining work, CI evidence, safe restart and operational cautions. This is an administrative pause; it does not change scope, approvals, dependencies or work-package completion.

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
Graph includes roadmap, requirements, design and architecture records; implementation tasks and tests are added as documented. DOC-003 v0.2 defines generation. Validate IDs, edge endpoints, unique containment parents and acyclic dependencies. Paths refer to the initialized repository layout. The bootstrap baseline was verified; subsequent changes require validation. Roadmap v0.1 is approved; detailed feature scope remains unapproved.


### WP-0403 entry batch — runtime product configuration
Owner-approved direction, 2026-12-11 IST: after WP-0402 acceptance, establish [CFG-01–10](../03-architecture/DEPLOYMENT_STRATEGY.md#runtime-product-limits) before implementing quota-consuming document features. Initial estimate 6–9.25 engineering hours (superseded for core foundation by the Micro supplement below); no dashboard or new FE design. Review exact limits, API, schema and authorization contracts before implementation. Existing package dependencies and gates unchanged.

[DOC-029 v0.1](../03-architecture/RUNTIME_CONFIGURATION.md) and [CR-003 v0.1 Option A](../03-architecture/RUNTIME_CONFIGURATION.md#cr-003) are owner-approved. Owner explicitly approved DOC-029 v0.1 CFG-R01–05 and CR-003 v0.1 Option A on 2026-12-11 IST (06:31:05 UTC, conversation), against exact proposal commit `b2753ee00a0fbfc7d0606d0903632e008a6f0d46`. Authorizes isolated local backend prototype with disposable MySQL and synthetic identities only. Executable changes must remain outside main and staging until WP-0402 acceptance and WP-0403 entry. AUTH-T20 hosted proxy/log evidence, F-01/F-02 and applicable F-03 remain binding. No public mount, paid provisioning, numeric product-limit changes or deployment approval.

### Resource-conscious implementation supplement — 2026-12-11 IST
Apply [MICRO-01–07](../03-architecture/DEPLOYMENT_STRATEGY.md#micro-resource-portability) within WP-0403/0404/0406 and existing quality/deployment packages, not a new phase. CFG core foundation estimate revised to 3–4 focused engineering hours assuming reusable foundations; contract review, CI remediation and host acceptance additional as needed. Existing gates/dependencies unchanged.

<!-- mudra-graph
[
  {
    "id": "PLAN-000",
    "type": "plan",
    "title": "Mudra master roadmap",
    "anchor": "plan-000",
    "edges": [
      {
        "to": "PHASE-000",
        "type": "contains"
      },
      {
        "to": "PHASE-001",
        "type": "contains"
      },
      {
        "to": "PHASE-002",
        "type": "contains"
      },
      {
        "to": "PHASE-003",
        "type": "contains"
      },
      {
        "to": "PHASE-004",
        "type": "contains"
      },
      {
        "to": "PHASE-005",
        "type": "contains"
      },
      {
        "to": "PHASE-006",
        "type": "contains"
      }
    ]
  },
  {
    "id": "PHASE-000",
    "type": "phase",
    "title": "Initialization",
    "anchor": "phase-000",
    "edges": [
      {
        "to": "WP-0001",
        "type": "contains"
      },
      {
        "to": "WP-0002",
        "type": "contains"
      }
    ]
  },
  {
    "id": "WP-0001",
    "type": "work_package",
    "title": "Governance baseline",
    "anchor": "wp-0001",
    "edges": []
  },
  {
    "id": "WP-0002",
    "type": "work_package",
    "title": "Repository bootstrap",
    "anchor": "wp-0002",
    "edges": [
      {
        "to": "WP-0001",
        "type": "depends_on"
      }
    ]
  },
  {
    "id": "PHASE-001",
    "type": "phase",
    "title": "Product discovery",
    "anchor": "phase-001",
    "edges": [
      {
        "to": "WP-0101",
        "type": "contains"
      },
      {
        "to": "WP-0102",
        "type": "contains"
      },
      {
        "to": "WP-0103",
        "type": "contains"
      },
      {
        "to": "WP-0104",
        "type": "contains"
      }
    ]
  },
  {
    "id": "WP-0101",
    "type": "work_package",
    "title": "Product vision",
    "anchor": "wp-0101",
    "edges": [
      {
        "to": "WP-0002",
        "type": "depends_on"
      },
      {
        "to": "DOC-006",
        "type": "contains"
      }
    ]
  },
  {
    "id": "WP-0102",
    "type": "work_package",
    "title": "Feature discovery",
    "anchor": "wp-0102",
    "edges": [
      {
        "to": "WP-0101",
        "type": "depends_on"
      },
      {
        "to": "DOC-007",
        "type": "contains"
      }
    ]
  },
  {
    "id": "WP-0103",
    "type": "work_package",
    "title": "Business rules",
    "anchor": "wp-0103",
    "edges": [
      {
        "to": "WP-0102",
        "type": "depends_on"
      },
      {
        "to": "DOC-008",
        "type": "contains"
      },
      {
        "to": "CR-001",
        "type": "contains"
      }
    ]
  },
  {
    "id": "WP-0104",
    "type": "work_package",
    "title": "Requirements approval",
    "anchor": "wp-0104",
    "edges": [
      {
        "to": "WP-0103",
        "type": "depends_on"
      },
      {
        "to": "DOC-009",
        "type": "contains"
      }
    ]
  },
  {
    "id": "PHASE-002",
    "type": "phase",
    "title": "UI/UX design",
    "anchor": "phase-002",
    "edges": [
      {
        "to": "WP-0201",
        "type": "contains"
      },
      {
        "to": "WP-0202",
        "type": "contains"
      },
      {
        "to": "WP-0203",
        "type": "contains"
      },
      {
        "to": "WP-0204",
        "type": "contains"
      },
      {
        "to": "WP-0205",
        "type": "contains"
      }
    ]
  },
  {
    "id": "WP-0201",
    "type": "work_package",
    "title": "User flows and sitemap",
    "anchor": "wp-0201",
    "edges": [
      {
        "to": "WP-0104",
        "type": "depends_on"
      },
      {
        "to": "DOC-010",
        "type": "contains"
      }
    ]
  },
  {
    "id": "WP-0202",
    "type": "work_package",
    "title": "Wireframes",
    "anchor": "wp-0202",
    "edges": [
      {
        "to": "WP-0201",
        "type": "depends_on"
      },
      {
        "to": "DOC-011",
        "type": "contains"
      }
    ]
  },
  {
    "id": "WP-0203",
    "type": "work_package",
    "title": "Design system",
    "anchor": "wp-0203",
    "edges": [
      {
        "to": "WP-0202",
        "type": "depends_on"
      },
      {
        "to": "DOC-012",
        "type": "contains"
      }
    ]
  },
  {
    "id": "WP-0204",
    "type": "work_package",
    "title": "High-fidelity screens",
    "anchor": "wp-0204",
    "edges": [
      {
        "to": "WP-0203",
        "type": "depends_on"
      }
    ]
  },
  {
    "id": "WP-0205",
    "type": "work_package",
    "title": "Prototype and approval",
    "anchor": "wp-0205",
    "edges": [
      {
        "to": "WP-0204",
        "type": "depends_on"
      }
    ]
  },
  {
    "id": "PHASE-003",
    "type": "phase",
    "title": "System design",
    "anchor": "phase-003",
    "edges": [
      {
        "to": "WP-0301",
        "type": "contains"
      },
      {
        "to": "WP-0302",
        "type": "contains"
      },
      {
        "to": "WP-0303",
        "type": "contains"
      },
      {
        "to": "WP-0304",
        "type": "contains"
      },
      {
        "to": "WP-0305",
        "type": "contains"
      }
    ]
  },
  {
    "id": "WP-0301",
    "type": "work_package",
    "title": "Architecture and ADRs",
    "anchor": "wp-0301",
    "edges": [
      {
        "to": "WP-0205",
        "type": "depends_on"
      },
      {
        "to": "DOC-013",
        "type": "contains"
      },
      {
        "to": "ADR-001",
        "type": "contains"
      },
      {
        "to": "ADR-002",
        "type": "contains"
      },
      {
        "to": "ADR-003",
        "type": "contains"
      },
      {
        "to": "ADR-004",
        "type": "contains"
      },
      {
        "to": "ADR-005",
        "type": "contains"
      },
      {
        "to": "ADR-006",
        "type": "contains"
      },
      {
        "to": "ADR-007",
        "type": "contains"
      },
      {
        "to": "ADR-008",
        "type": "contains"
      },
      {
        "to": "ADR-009",
        "type": "contains"
      },
      {
        "to": "ADR-010",
        "type": "contains"
      },
      {
        "to": "ADR-011",
        "type": "contains"
      },
      {
        "to": "ADR-012",
        "type": "contains"
      },
      {
        "to": "ADR-013",
        "type": "contains"
      },
      {
        "to": "ADR-014",
        "type": "contains"
      },
      {
        "to": "ADR-015",
        "type": "contains"
      },
      {
        "to": "ADR-016",
        "type": "contains"
      },
      {
        "to": "DOC-014",
        "type": "contains"
      },
      {
        "to": "ADR-017",
        "type": "contains"
      },
      {
        "to": "ADR-018",
        "type": "contains"
      },
      {
        "to": "ADR-019",
        "type": "contains"
      },
      {
        "to": "ADR-020",
        "type": "contains"
      },
      {
        "to": "ADR-021",
        "type": "contains"
      },
      {
        "to": "ADR-022",
        "type": "contains"
      },
      {
        "to": "ADR-023",
        "type": "contains"
      },
      {
        "to": "DOC-015",
        "type": "contains"
      },
      {
        "to": "ADR-024",
        "type": "contains"
      },
      {
        "to": "ADR-025",
        "type": "contains"
      },
      {
        "to": "ADR-026",
        "type": "contains"
      },
      {
        "to": "ADR-027",
        "type": "contains"
      },
      {
        "to": "ADR-028",
        "type": "contains"
      },
      {
        "to": "ADR-029",
        "type": "contains"
      },
      {
        "to": "ADR-030",
        "type": "contains"
      }
    ]
  },
  {
    "id": "WP-0302",
    "type": "work_package",
    "title": "Data and API contracts",
    "anchor": "wp-0302",
    "edges": [
      {
        "to": "WP-0301",
        "type": "depends_on"
      },
      {
        "to": "DOC-016",
        "type": "contains"
      },
      {
        "to": "ADR-031",
        "type": "contains"
      },
      {
        "to": "ADR-032",
        "type": "contains"
      },
      {
        "to": "ADR-033",
        "type": "contains"
      },
      {
        "to": "ADR-034",
        "type": "contains"
      },
      {
        "to": "ADR-035",
        "type": "contains"
      },
      {
        "to": "ADR-036",
        "type": "contains"
      },
      {
        "to": "ADR-037",
        "type": "contains"
      },
      {
        "to": "DOC-017",
        "type": "contains"
      },
      {
        "to": "ADR-038",
        "type": "contains"
      },
      {
        "to": "ADR-039",
        "type": "contains"
      },
      {
        "to": "ADR-040",
        "type": "contains"
      },
      {
        "to": "ADR-041",
        "type": "contains"
      },
      {
        "to": "ADR-042",
        "type": "contains"
      },
      {
        "to": "ADR-043",
        "type": "contains"
      },
      {
        "to": "ADR-044",
        "type": "contains"
      },
      {
        "to": "DOC-018",
        "type": "contains"
      },
      {
        "to": "ADR-045",
        "type": "contains"
      },
      {
        "to": "ADR-046",
        "type": "contains"
      },
      {
        "to": "ADR-047",
        "type": "contains"
      },
      {
        "to": "ADR-048",
        "type": "contains"
      },
      {
        "to": "ADR-049",
        "type": "contains"
      },
      {
        "to": "ADR-050",
        "type": "contains"
      },
      {
        "to": "ADR-051",
        "type": "contains"
      },
      {
        "to": "DOC-019",
        "type": "contains"
      },
      {
        "to": "ADR-052",
        "type": "contains"
      },
      {
        "to": "ADR-053",
        "type": "contains"
      },
      {
        "to": "ADR-054",
        "type": "contains"
      },
      {
        "to": "ADR-055",
        "type": "contains"
      },
      {
        "to": "ADR-056",
        "type": "contains"
      },
      {
        "to": "ADR-057",
        "type": "contains"
      },
      {
        "to": "ADR-058",
        "type": "contains"
      },
      {
        "to": "DOC-020",
        "type": "contains"
      },
      {
        "to": "ADR-059",
        "type": "contains"
      },
      {
        "to": "ADR-060",
        "type": "contains"
      },
      {
        "to": "ADR-061",
        "type": "contains"
      },
      {
        "to": "ADR-062",
        "type": "contains"
      },
      {
        "to": "ADR-063",
        "type": "contains"
      },
      {
        "to": "ADR-064",
        "type": "contains"
      }
    ]
  },
  {
    "id": "WP-0303",
    "type": "work_package",
    "title": "Security and storage",
    "anchor": "wp-0303",
    "edges": [
      {
        "to": "WP-0301",
        "type": "depends_on"
      },
      {
        "to": "DOC-021",
        "type": "contains"
      },
      {
        "to": "ADR-065",
        "type": "contains"
      },
      {
        "to": "ADR-066",
        "type": "contains"
      },
      {
        "to": "ADR-067",
        "type": "contains"
      },
      {
        "to": "ADR-068",
        "type": "contains"
      },
      {
        "to": "ADR-069",
        "type": "contains"
      },
      {
        "to": "ADR-070",
        "type": "contains"
      },
      {
        "to": "DOC-022",
        "type": "contains"
      },
      {
        "to": "ADR-071",
        "type": "contains"
      },
      {
        "to": "ADR-072",
        "type": "contains"
      },
      {
        "to": "ADR-073",
        "type": "contains"
      },
      {
        "to": "ADR-074",
        "type": "contains"
      },
      {
        "to": "ADR-075",
        "type": "contains"
      },
      {
        "to": "ADR-076",
        "type": "contains"
      },
      {
        "to": "DOC-023",
        "type": "contains"
      },
      {
        "to": "ADR-077",
        "type": "contains"
      },
      {
        "to": "ADR-078",
        "type": "contains"
      },
      {
        "to": "ADR-079",
        "type": "contains"
      },
      {
        "to": "ADR-080",
        "type": "contains"
      },
      {
        "to": "ADR-081",
        "type": "contains"
      },
      {
        "to": "ADR-082",
        "type": "contains"
      },
      {
        "to": "ADR-083",
        "type": "contains"
      },
      {
        "to": "DOC-024",
        "type": "contains"
      },
      {
        "to": "ADR-084",
        "type": "contains"
      },
      {
        "to": "ADR-085",
        "type": "contains"
      },
      {
        "to": "ADR-086",
        "type": "contains"
      },
      {
        "to": "ADR-087",
        "type": "contains"
      },
      {
        "to": "ADR-088",
        "type": "contains"
      },
      {
        "to": "DOC-025",
        "type": "contains"
      },
      {
        "to": "ADR-089",
        "type": "contains"
      },
      {
        "to": "ADR-090",
        "type": "contains"
      },
      {
        "to": "ADR-091",
        "type": "contains"
      },
      {
        "to": "ADR-092",
        "type": "contains"
      },
      {
        "to": "ADR-093",
        "type": "contains"
      }
    ]
  },
  {
    "id": "WP-0304",
    "type": "work_package",
    "title": "Test and deployment strategy",
    "anchor": "wp-0304",
    "edges": [
      {
        "to": "WP-0301",
        "type": "depends_on"
      },
      {
        "to": "DOC-026",
        "type": "contains"
      },
      {
        "to": "ADR-094",
        "type": "contains"
      },
      {
        "to": "ADR-095",
        "type": "contains"
      },
      {
        "to": "ADR-096",
        "type": "contains"
      },
      {
        "to": "ADR-097",
        "type": "contains"
      },
      {
        "to": "ADR-098",
        "type": "contains"
      },
      {
        "to": "DOC-027",
        "type": "contains"
      }
    ]
  },
  {
    "id": "WP-0305",
    "type": "work_package",
    "title": "Architecture approval",
    "anchor": "wp-0305",
    "edges": [
      {
        "to": "WP-0302",
        "type": "depends_on"
      },
      {
        "to": "WP-0303",
        "type": "depends_on"
      },
      {
        "to": "WP-0304",
        "type": "depends_on"
      },
      {
        "to": "DOC-028",
        "type": "contains"
      },
      {
        "to": "G3-01",
        "type": "contains"
      },
      {
        "to": "G3-02",
        "type": "contains"
      },
      {
        "to": "G3-A",
        "type": "contains"
      },
      {
        "to": "G3-B",
        "type": "contains"
      },
      {
        "to": "G3-C",
        "type": "contains"
      },
      {
        "to": "G3-D",
        "type": "contains"
      },
      {
        "to": "G3-E",
        "type": "contains"
      },
      {
        "to": "G3-F",
        "type": "contains"
      }
    ]
  },
  {
    "id": "PHASE-004",
    "type": "phase",
    "title": "Implementation",
    "anchor": "phase-004",
    "edges": [
      {
        "to": "WP-0401",
        "type": "contains"
      },
      {
        "to": "WP-0402",
        "type": "contains"
      },
      {
        "to": "WP-0403",
        "type": "contains"
      },
      {
        "to": "WP-0404",
        "type": "contains"
      },
      {
        "to": "WP-0405",
        "type": "contains"
      },
      {
        "to": "WP-0406",
        "type": "contains"
      },
      {
        "to": "WP-0407",
        "type": "contains"
      },
      {
        "to": "WP-0408",
        "type": "contains"
      }
    ]
  },
  {
    "id": "WP-0401",
    "type": "work_package",
    "title": "Engineering foundation",
    "anchor": "wp-0401",
    "edges": [
      {
        "to": "TASK-001",
        "type": "contains"
      },
      {
        "to": "WP-0305",
        "type": "depends_on"
      }
    ]
  },
  {
    "id": "WP-0402",
    "type": "work_package",
    "title": "Identity foundation",
    "anchor": "wp-0402",
    "edges": [
      {
        "to": "WP-0401",
        "type": "depends_on"
      },
      {
        "to": "DEL-IDENTITY",
        "type": "contains"
      }
    ]
  },
  {
    "id": "WP-0403",
    "type": "work_package",
    "title": "Document foundation",
    "anchor": "wp-0403",
    "edges": [
      {
        "to": "WP-0401",
        "type": "depends_on"
      },
      {
        "to": "WP-0402",
        "type": "depends_on"
      },
      {
        "to": "DEL-DOCUMENT",
        "type": "contains"
      }
    ]
  },
  {
    "id": "WP-0404",
    "type": "work_package",
    "title": "Editor workflow",
    "anchor": "wp-0404",
    "edges": [
      {
        "to": "WP-0403",
        "type": "depends_on"
      }
    ]
  },
  {
    "id": "WP-0405",
    "type": "work_package",
    "title": "Request workflow",
    "anchor": "wp-0405",
    "edges": [
      {
        "to": "WP-0404",
        "type": "depends_on"
      },
      {
        "to": "WP-0402",
        "type": "depends_on"
      }
    ]
  },
  {
    "id": "WP-0406",
    "type": "work_package",
    "title": "Signing workflow",
    "anchor": "wp-0406",
    "edges": [
      {
        "to": "WP-0405",
        "type": "depends_on"
      }
    ]
  },
  {
    "id": "WP-0407",
    "type": "work_package",
    "title": "Supporting experience",
    "anchor": "wp-0407",
    "edges": [
      {
        "to": "WP-0405",
        "type": "depends_on"
      },
      {
        "to": "WP-0406",
        "type": "depends_on"
      }
    ]
  },
  {
    "id": "WP-0408",
    "type": "work_package",
    "title": "Integration checkpoint",
    "anchor": "wp-0408",
    "edges": [
      {
        "to": "WP-0406",
        "type": "depends_on"
      },
      {
        "to": "WP-0407",
        "type": "depends_on"
      }
    ]
  },
  {
    "id": "PHASE-005",
    "type": "phase",
    "title": "Quality and release readiness",
    "anchor": "phase-005",
    "edges": [
      {
        "to": "WP-0501",
        "type": "contains"
      },
      {
        "to": "WP-0502",
        "type": "contains"
      },
      {
        "to": "WP-0503",
        "type": "contains"
      },
      {
        "to": "WP-0504",
        "type": "contains"
      }
    ]
  },
  {
    "id": "WP-0501",
    "type": "work_package",
    "title": "Regression and end-to-end",
    "anchor": "wp-0501",
    "edges": [
      {
        "to": "WP-0408",
        "type": "depends_on"
      }
    ]
  },
  {
    "id": "WP-0502",
    "type": "work_package",
    "title": "Security and privacy review",
    "anchor": "wp-0502",
    "edges": [
      {
        "to": "WP-0408",
        "type": "depends_on"
      }
    ]
  },
  {
    "id": "WP-0503",
    "type": "work_package",
    "title": "UX and performance review",
    "anchor": "wp-0503",
    "edges": [
      {
        "to": "WP-0408",
        "type": "depends_on"
      }
    ]
  },
  {
    "id": "WP-0504",
    "type": "work_package",
    "title": "Release approval",
    "anchor": "wp-0504",
    "edges": [
      {
        "to": "WP-0501",
        "type": "depends_on"
      },
      {
        "to": "WP-0502",
        "type": "depends_on"
      },
      {
        "to": "WP-0503",
        "type": "depends_on"
      }
    ]
  },
  {
    "id": "PHASE-006",
    "type": "phase",
    "title": "Deployment",
    "anchor": "phase-006",
    "edges": [
      {
        "to": "WP-0601",
        "type": "contains"
      },
      {
        "to": "WP-0602",
        "type": "contains"
      },
      {
        "to": "WP-0603",
        "type": "contains"
      }
    ]
  },
  {
    "id": "WP-0601",
    "type": "work_package",
    "title": "Staging and operations",
    "anchor": "wp-0601",
    "edges": [
      {
        "to": "WP-0504",
        "type": "depends_on"
      }
    ]
  },
  {
    "id": "WP-0602",
    "type": "work_package",
    "title": "Production deployment",
    "anchor": "wp-0602",
    "edges": [
      {
        "to": "WP-0601",
        "type": "depends_on"
      }
    ]
  },
  {
    "id": "WP-0603",
    "type": "work_package",
    "title": "Portfolio handoff",
    "anchor": "wp-0603",
    "edges": [
      {
        "to": "WP-0602",
        "type": "depends_on"
      }
    ]
  }
]
-->


### WP-0402 closure — 2026-12-15 IST

Owner explicitly approved F-01 (private identity scope), F-02 (frontend contract and visual/accessibility parity), and WP-0402 closure on 2026-12-15 IST (08:50:52 UTC) at exact review revision `cd2f47bb922d8695568dcbe2b619193b4c4a1890`. [PR #57 approval](https://github.com/gouthammanigonda/mudra/pull/57#issuecomment-7729137767) and [merge into main](https://github.com/gouthammanigonda/mudra/commit/21abc6892660aba1a0cacb95985001110f52be2c) verified. Exact review CI: [foundation](https://github.com/gouthammanigonda/mudra/actions/runs/49496698978), [frontend](https://github.com/gouthammanigonda/mudra/actions/runs/49496699003), [private image](https://github.com/gouthammanigonda/mudra/actions/runs/49496699048), [preview rehearsal](https://github.com/gouthammanigonda/mudra/actions/runs/49496698982) all passed. Owner-operated private AUTH-T20, controlled rotation and credential readback retained; public log reopen regression passed in isolation. Prior six-screen visual disposition and VoiceOver remain owner-reported at recorded scope. Historical private log gap unrecoverable; no independent SSH, timer-scheduling or full workload proof.

At WP-0402 closure, REL-AUTH-01 was still proposed and unapproved. That historical release state is superseded by the public deployment evidence dated 2026-12-15 IST. No credential cleanup, paid provisioning, F-03 waiver, security exception or further feature scope was approved. Conditional G3 and WP-0403 activation prerequisites remain unchanged.

### REL-AUTH-01 release closeout — 2026-12-15 IST

Public identity preview deployed under REL-AUTH-01 v0.1; owner-approved review `10180f6e69d2347da428e61335d155e9c237fd60`, smoke passed 2026-12-15 19:19:48 IST. [Current project status](PROJECT_STATUS.md#rel-auth-01-release-closeout--2026-12-15-ist) · [Release evidence](../../deploy/preview/RELEASE.md#public-deployment-evidence--2026-12-15-ist). COST-01 billing review remains due from 2026-12-16 19:20 IST.

WP-0403 configuration foundation PR #59 was merged into main at `eb32dad855d60b88ade3e70cc609e365c340a6b0`; exact candidate `60749b4d68f957d15a01d96ad95149c0dbda2fad` passed [engineering CI](https://github.com/gouthammanigonda/mudra/actions/runs/49546769025), including disposable MySQL smoke and independent OpenAPI validation. Configuration routes and migrations remain inactive in production. WP-0403 entry/activation prerequisites and applicable F-03 remain binding; no document feature completion or entry acceptance is inferred from the merge.

The limited identity preview does not close PHASE-004 or advance the project to PHASE-006; no dependency or graph declaration changes.

### WP-0403 owner-approved entry — 2026-12-15 IST

Owner explicitly approved WP-0403 entry on 2026-12-15 IST (14:13:10 UTC, conversation), against exact main `eb32dad855d60b88ade3e70cc609e365c340a6b0`, under existing DOC-029 v0.1 CFG-R01–05 and CR-003 Option A, authorizing controlled configuration integration and frontend implementation while preserving all mandatory checks.

Configuration foundation precedes quota-consuming document features. Existing package dependencies, F-03 and release checks unchanged.

### DEP-AUTO v0.1 owner approval — 2026-12-15 IST

Owner explicitly approved DEP-AUTO v0.1 DA-01–06 on 2026-12-15 IST (14:29:47 UTC, conversation), exact proposal `f91dfc75f9387fc0df3073a6dbc030bf910bffbc`, [PR #64](https://github.com/gouthammanigonda/mudra/pull/64). Approved direction and isolated implementation only; each actual public release still requires exact approval, applicable CI/security/feature checks, verified COST-01 and host rehearsal. No public activation, provider change, paid resource, new credential grant or gate waiver authorized. First batch: local manifest validation and non-mutating planner; do not claim host verification or working apply commands.

Retain the owner-approved incremental hosted delivery direction from 2026-12-15 10:51:38 UTC: verified approved backend contract, gated same-origin hosted API, integrated and verified frontend, eligible hosted frontend and recorded revision/review URL. Local work proceeds independently. This supersedes the outdated pending-release status in historical PR #58, not its approval. Existing private boundaries, F-01–06, G3 and zero-cost policy remain binding.

[Approved deployment automation direction](../03-architecture/DEPLOYMENT_STRATEGY.md#dep-auto-v01--proposed-repeatable-deployment-batch-2026-12-15-ist).

### Permanent develop integration — 2026-12-15 IST

Owner directed a permanent `develop` integration branch on 2026-12-15 IST (15:45:11 UTC, conversation), initialized from the verified DEP-AUTO PR #64 merge `62508d6339c5a397d5bd861253c76f84b3f5ec81`. Keep `main` as the default stable release branch and `develop` as the permanent FE/BE integration branch. New feature branches start from `develop`, target `develop` for integration and pass applicable tests. Promote a tested, coherent integration revision through a `develop` → `main` release PR (merge commit, preserving ancestry). Test the release PR against current main and verify post-merge main before an exact-revision authorized deployment. Never delete, force-push or directly commit feature changes to either permanent branch. Deployment/tooling-only changes may target main in dedicated reviewed PRs, then merge main back into develop before the next promotion. Keep active feature branches synchronized with develop; preserve existing stacked PR relationships. No auto-deploy, new environment, provider change, public-route activation, paid use or waiver of existing gates.

This is an integration/release workflow change, not a new phase or change to graph dependencies.

### DEL v0.1 — priority identity follow-up (2026-12-16 IST)

Owner approved the account-deletion and account-bound recipient authorization direction in conversation, 2026-12-16 IST (2026-12-15 19:25:13 UTC). This approves product direction, not an exact technical contract revision, implementation acceptance or deployment. Sequence: approved direction record → exact technical contract review → identity backend → minimal Profile frontend → focused acceptance → develop integration → exact-revision release approval. Document-specific recipient binding, ownerless handling and reference-safe cleanup are mandatory within existing document work packages before public document activation; no historical reassociation. Preserve ongoing WP-0403 and existing gates, costs, and release prerequisites. See [current status](PROJECT_STATUS.md#del-v01--owner-approved-account-deletion-direction-2026-12-16-ist).

### DEL v0.2 — exact approval

Owner explicitly approved DEL v0.2, DEL-P01–06 at `7dd09817f21e615cb82eb7d9b593af81bda2a054` on 2026-12-16 IST (2026-12-15 19:42:03 UTC, conversation). Prior proposal status superseded by exact direction approval; implementation and release acceptance remain separate. Identity follow-up remains P0; document-specific authorization and ownership changes remain mandatory before public document activation. No separate origin, historical reassociation, or new paid service.

### WP-0403 approved upload schema reconciliation — 2026-12-16 IST

Owner explicitly approved UPLOAD-SCHEMA v0.2 UP-S01–06 at `4661a1ae401b31749b1e540fac18fc1d543fd98e` on 2026-12-16 IST (2026-12-15 20:06:46 UTC, conversation). Retain approved DEL v0.2; nullable live owner only for activated retained documents, non-null reservation owner, immutable pinned policy, five-table initial slice, explicit RESTRICT and coordinated migration order. No public activation or deletion release waiver. The approved amendment is in DOC-017. [DOC-017 amendment](../03-architecture/database/PHYSICAL_SCHEMA.md#wp-0403-upload-persistence-reconciliation--upload-schema-v02-approved-2026-12-16-ist). Parallel DEL identity work continues; complete document-specific binding, authority and cleanup before public document activation. Existing work-package graph and dependencies unchanged.

### WP-0403 retention configuration — approved

Owner explicitly approved DOC-029 v0.2 RET-01–06 exactly at `b1e7b22bcaf2a663b12d74273368b61277c5d066` (PR #100), 2026-12-16 IST (2026-12-15 21:18:57 UTC, conversation). Implementation and verification authorized within owning work packages and existing release gates. No change to effective defaults or numeric policy; no production migration, public activation or gate waiver.

Configuration and draft pin foundation belongs to WP-0403; terminal and cleanup consumers in owning packages before applicable release. No phase, release gate or account-deletion sequencing change. [DOC-029 v0.2](../03-architecture/RUNTIME_CONFIGURATION.md#retention-configuration-amendment--doc-029-v02-proposed-scope-approved).

### WP-0403 deletion recovery refinement — approved

Owner explicitly approved the fence-first execution and shared recovery-ledger direction in conversation on 2026-12-16 IST (00:40:58 UTC), against the review of DEL v0.2 and DOC-018 at PR #92 head `8400f8dcfeb4a010134bc81c2dc8609ed5c6ccd3`. This amendment supersedes the prior DEL-P03 ordering only; DEL-P01/02/04/05/06, UP-S05, RET-02 and existing gates remain binding.

Fence-first account blocking and shared independent recovery-ledger infrastructure are approved; exact schema/provider and operational verification remain open. DEL-P03/UP-S05/RET-02 shared authority and recovery verification remain prerequisites for conflicting upload writes and permanent migration registration. No change to work-package graph, retention values, release gates or public scope. [Contract](../03-architecture/security/IDENTITY_AND_SESSIONS.md#del-v02--approved-fence-first-recovery-amendment).

### Early isolated WP-0407 theme sequencing — 2026-12-17 IST

Owner explicitly approved THEME-PAR v0.1, THEME-PAR-01–04, on 2026-12-17 IST (conversation), at exact `b9a46a07b65c2d69224ef3e86f31b985e5ec8fe2`; [approval record](https://github.com/gouthammanigonda/mudra/pull/111#issuecomment-7783752295). This authorizes early isolated theme implementation only; exact wire/schema/security changes and guarded integration remain gated. [THEME-PAR](THEME_API_PARALLEL_SLICE.md) permits eligible theme work in parallel with WP-0403. WP-0405/0406 dependencies, WP-0407 acceptance, graph topology and release gates remain unchanged. This is not early acceptance of WP-0407.

### THEME-HTTP approval — 2026-12-17 IST

Owner explicitly approved THEME-HTTP v0.1, THEME-HTTP-01–06, on 2026-12-17 IST at exact `3c8dab522ce05754ba9a66e4ecd5c173a80f2196` ([approval](https://github.com/gouthammanigonda/mudra/pull/111#issuecomment-7783848092)). The approved choices authorize eligible implementation; exact migration registration, shared idempotency provider/retention, deletion cleanup, integration and public release remain gated.
