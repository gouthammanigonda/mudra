# Mudra — Task & Approval Protocol

> **Canonical visual references (owner direction, 2026-12-01 IST):** [Design system HTML](../../design-reference/design-system.html) · [All 26 screens — revision 02](../../design-reference/index.html). These two Git-tracked HTML files are the sole current visual source of truth. Approved requirements, business rules, permissions and screen/flow specifications still govern behavior; prototypes do not override them. Historical design-tool artifacts and source-archive copies are not alternative authorities.

- ID: DOC-005
- Revision: v0.1
- Approval: Approved — product owner, exact revision v0.1, 2026-11-29 (conversation)
- Canonical location: docs/00-governance/TASK_APPROVAL_PROTOCOL.md
- Governing records: DOC-001 through DOC-004 (approved)

## 1. Purpose and scope
Deliver a polished resume-oriented React, Node.js and MySQL e-signature project. Apply proportionate planning and evidence; do not create administrative work for minor edits. No application implementation before G2 and G3 approval. Work is performed in available sessions and environments, not assumed to run in the background.

## 2. Work hierarchy and ownership
Phase -> work package -> task -> optional subtasks. Use stable TASK IDs and link each task to its parent WP, approved specifications and relevant tests. Product owner owns scope, major decisions and release; AI proposes, implements, verifies and reports. Routine work within approved boundaries needs no separate approval.

## 3. Execution statuses
| Status | Meaning |
|---|---|
| Backlog | Identified but not ready |
| Ready | Definition of Ready satisfied; prerequisites complete |
| In progress | Actively being executed in the available environment |
| Blocked | Cannot proceed; record reason and unblock action |
| In review | Implementation or deliverable ready for verification/review |
| Done | Definition of Done satisfied and required approval recorded |
| Cancelled | Explicitly removed from scope; retain ID and reason |

Approval is separate: Not required, Pending, Approved, Changes requested, Superseded. Review failure returns work to In progress; blocked work resumes only after blocker resolved. Material changes can reopen Done tasks and affected gates. Never mark unexecuted work In progress or Done merely because a plan exists.

## 4. Priority and scheduling
P0: release/security blocker; P1: essential approved workflow; P2: approved enhancement; P3: optional/deferred. Priority does not override dependencies or approval. Choose ready tasks on the critical path first, then highest priority and lowest coordination cost. Keep work in progress small; parallelize genuinely independent work only. A cancelled prerequisite must be replaced or its dependent scope revised before proceeding.

## 5. Definition of Ready
- Objective, scope, parent and relevant approved specifications identified.
- Observable acceptance criteria and verification approach defined.
- Required dependencies completed, or explicitly separated into an independent task.
- Required approval obtained; tools, environment and access available.
- Material risks, assumptions and exclusions recorded.

## 6. Approval matrix
| Decision | Authority |
|---|---|
| Routine implementation, naming, tests, in-scope bug fixes | AI within approved boundaries |
| Requirements, scope, user flows, approved UI changes | Product owner |
| Architecture, significant dependencies, public APIs, schema contracts, auth or permissions | Product owner after impact analysis |
| Phase exit gates G0–G6 and public release | Product owner after evidence |
| Destructive actions, external publication, paid resources | Explicit owner authorization and applicable tool permissions |

Approval applies to an exact revision and scope. Silence is not approval. Record decision, owner, date, revision, and any conditions. Rejected changes leave approved baseline intact. Do not ask for repeated approvals of routine work.

## 7. Execution protocol
Read AGENTS.md, constitution, index, status, relevant specs and code. Select ready task, inspect dependencies, propose material changes if needed, implement smallest coherent change, run applicable checks, review security and regressions, update docs and graph, report evidence. If blocked, explain and proceed only with independent authorized tasks. Never fabricate tool results or use secrets in documentation.

## 8. Definition of Done
- Acceptance criteria met with evidence; relevant tests executed and passed.
- Code reviewed for readability, architecture, security and regressions as applicable.
- No unresolved blocking defect; nonblocking limitations documented and accepted where material.
- Documentation, task status, graph links and decisions synchronized.
- Required review/approval recorded and changes tracked in Git when repository exists.
- Major features have an interview explanation covering rationale, trade-offs and limitations.

For documentation-only work, replace code tests with content, consistency and link checks; record nonapplicable checks and why. Unavailable required checks prevent Done. No unverified legal or security claims.

## 9. Change and defect handling
Record proposed change and reason; inspect graph for affected requirements, screens, APIs, database, code and tests; assess risk and scope; obtain required approval; revise affected records; reopen affected tasks/gates; implement and verify. Severity is separate from priority. Security/data-loss defects block release until resolved; document other known limitations. Never weaken tests to conceal failure.

## 10. Task record template
```yaml
id: TASK-XXXX
parent: WP-XXXX
title: Example task
priority: P1
status: Backlog
approval: Pending
specifications: []
depends_on: []
acceptance_criteria: []
verification: []
blockers: []
```
Record scope, exclusions, risks, evidence and changes as needed. Graph edges use dependent -> prerequisite for depends_on. The task record is canonical for task status; graph stores relationships and pointers; derive summary views rather than duplicating manually.

## 11. Completion report
Report task ID, outcome, changed files, acceptance results, commands/tests and actual outcomes, checks not run, risks/limitations, approval needed, documentation updates, and next ready task. For interview-significant work explain problem, options, decision, rationale and trade-offs.

## 12. Gate G0 and next action
DOC-001 through DOC-004 approved. DOC-005 proposed. After approval, bootstrap actual Git repository and consolidate approved documents, index, status and graph. Verify canonical paths and graph integrity. Record G0 evidence and obtain gate approval before Phase 01 discovery. Hosting, external repository creation and deployment require appropriate access. No application code is authorized yet.

## Graph traceability (DOC-003 v0.2)
For meaningful documentation or implementation batches, the Definition of Done requires explicit node/edge declarations, generated graph synchronization and successful graph checks. Existing approved requirements remain authoritative; test records are not evidence of passing tests until actual results are recorded. See [DOC-003](DOCUMENTATION_STANDARDS.md).
