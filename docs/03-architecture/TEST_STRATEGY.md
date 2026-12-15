# Mudra — Testing and verification strategy

DOC-026 v0.1 · WP-0304 · Accepted direction under delegated technical authority · 2026-12-06 IST · design only

[PRD](../01-product/PRD.md) · [Threat model](security/THREAT_MODEL.md) · [Security reconciliation](security/SECURITY_CONSOLIDATION.md) · [Design system](../../design-reference/design-system.html) · [26 screens](../../design-reference/index.html)

## QA-01 — Test layers
Vitest for pure domain invariants, geometry, token derivation and state transitions; React Testing Library for component interactions and accessible behavior; real MySQL 8.4 integration for migrations, constraints, concurrent transactions, leases and idempotency; Playwright browser E2E for actual owner/guest flows and theme isolation; axe automated accessibility plus manual keyboard/focus/contrast checks. Storybook for component states and visual evidence, not replacement for behavior tests. Use synthetic PDFs and fake email/storage adapters for deterministic tests, separate provider smoke tests. No real recipient information. Avoid arbitrary global coverage target; critical branches and all 26 requirement IDs must have evidence or explicit release-blocking gaps.

## QA-02 — Acceptance matrix
All 46 REST operations: positive and negative actor, role, lifecycle, validation, revision and error cases; Better Auth and worker independently. REQ-001–003 identity/access; 004–009 upload/editor/activation; 010–015 signer/viewer/marks; 016–021 lifecycle/finalization/management/retention/activity; 022–026 themes. Cover all 26 canonical screens and responsive widths 320/390/768/1024/1280/1440, manual review for PDF workspace constraints. Golden synthetic fixtures: rotations, crop origins, UserUnit, mixed page sizes, field types, fonts, marks, output fidelity; independent parser and render comparisons with documented tolerances. No screenshot-only geometry proof. Cross-tab autosave, cancellation vs submit, stale worker, purge vs duplicate, restore/replay and provider uncertain-delivery races mandatory.

## QA-03 — CI and evidence
PR/branch checks: format/lint, typecheck, unit/component, OpenAPI/graph validation, build, migration integration and critical browser smoke; full E2E/security/visual/restore suite before release. Pin Node/pnpm and action versions, lockfile frozen, minimal workflow permissions, no production secrets in untrusted PR workflows. Separate staging provider credentials, synthetic fixtures and sanitized failure artifacts; no token/mark/PDF leakage. Evidence record includes requirement/operation/test ID, fixture, commit, environment, command, expected and actual outcome, artifact link, owner and disposition. Flaky tests investigated, not silently disabled. Production CI begins after G3; isolated pre-G3 feasibility CI approved by G3-01.

## QA-04 — Pre-G3 feasibility blockers
Pinned Better Auth capabilities and generated schema, cookie/session expiry/revocation/account linking and CSRF; independent OpenAPI validation and error/schema checks; PDF.js/interact.js/pdf-lib/fontkit geometry/render fidelity; bounded untrusted processing and supported input policy; storage/email provider capabilities, privacy/cost and fragment delivery; independent purge ledger recovery protocol and key management; local-first AI feasibility, external provider optional only if consent/privacy/cost verified. Use isolated disposable feasibility experiments if permitted; no production implementation or paid provisioning. Evidence pending, G3 not ready. Provider evaluation and deployment/rollback plan next. Runtime implementation acceptance tests belong to PHASE-004/005, not falsely required as already passing before code exists.

## QA-05 — Release criteria
No critical/high defects involving unauthorized access, invalid signing, corrupt finalization, data loss, secrets or accessibility-blocking core flow; all P0 acceptance scenarios pass, agreed P1 scope verified, deferred P2 explicit. Restore and rollback drills, staging smoke, cost/abuse caps and monitoring verified. G3 separate from release gate. No test executed by this specification.

## Deployment constraint
[DOC-027](DEPLOYMENT_STRATEGY.md) governs INR 0 recurring cost, isolated local/temporary staging and no paid CI overages. [DOC-028](ARCHITECTURE_READINESS.md) tracks pre-G3 feasibility; no tests executed by this amendment.

Reference-only evidence: [feasibility experiments](FEASIBILITY_EVIDENCE.md). These do not replace pinned stack integration or independent standards validation.


[G3-01 approved feasibility scope](ARCHITECTURE_READINESS.md#g3-01). Full acceptance tests remain mandatory.

## Conditional G3 transition
Owner-approved DOC-028 v0.4 checkpoint assignments supersede historical pre-G3 timing, not verification requirements. See [G3 final approval](ARCHITECTURE_READINESS.md#g3-final). Full acceptance and release gates remain mandatory.


## CR-001 — Owner-approved overlap amendment (2026-12-06 IST)
WP-0404/0405/0406 acceptance must exercise partial/full overlap, same/different signer, touching edges, unchanged bounds/role/required validation, autosave/reload and otherwise-valid activation, keyboard and next/previous access, final rendering repeatability and all submitted values. WP-0407 retains rejection of duplicate/overlapping AI candidates. Geometry detector test does not establish policy acceptance. No tests executed by this amendment.

<!-- mudra-graph
[
  {
    "id": "DOC-026",
    "type": "document",
    "title": "Testing and verification strategy",
    "edges": [
      {
        "to": "DOC-009",
        "type": "depends_on"
      },
      {
        "to": "DOC-024",
        "type": "depends_on"
      },
      {
        "to": "DOC-025",
        "type": "depends_on"
      },
      {
        "to": "REQ-001",
        "type": "relates_to"
      },
      {
        "to": "REQ-002",
        "type": "relates_to"
      },
      {
        "to": "REQ-003",
        "type": "relates_to"
      },
      {
        "to": "REQ-004",
        "type": "relates_to"
      },
      {
        "to": "REQ-005",
        "type": "relates_to"
      },
      {
        "to": "REQ-006",
        "type": "relates_to"
      },
      {
        "to": "REQ-007",
        "type": "relates_to"
      },
      {
        "to": "REQ-008",
        "type": "relates_to"
      },
      {
        "to": "REQ-009",
        "type": "relates_to"
      },
      {
        "to": "REQ-010",
        "type": "relates_to"
      },
      {
        "to": "REQ-011",
        "type": "relates_to"
      },
      {
        "to": "REQ-012",
        "type": "relates_to"
      },
      {
        "to": "REQ-013",
        "type": "relates_to"
      },
      {
        "to": "REQ-014",
        "type": "relates_to"
      },
      {
        "to": "REQ-015",
        "type": "relates_to"
      },
      {
        "to": "REQ-016",
        "type": "relates_to"
      },
      {
        "to": "REQ-017",
        "type": "relates_to"
      },
      {
        "to": "REQ-018",
        "type": "relates_to"
      },
      {
        "to": "REQ-019",
        "type": "relates_to"
      },
      {
        "to": "REQ-020",
        "type": "relates_to"
      },
      {
        "to": "REQ-021",
        "type": "relates_to"
      },
      {
        "to": "REQ-022",
        "type": "relates_to"
      },
      {
        "to": "REQ-023",
        "type": "relates_to"
      },
      {
        "to": "REQ-024",
        "type": "relates_to"
      },
      {
        "to": "REQ-025",
        "type": "relates_to"
      },
      {
        "to": "REQ-026",
        "type": "relates_to"
      }
    ]
  }
]
-->


## CR-002 — owner-approved recovery gate amendment
CR-002 v0.1 RCV-01–03 approved by product owner (2026-12-07 IST, 2026-12-06 21:32:51 UTC, explicit go-ahead following review), proposal commit 485e60403e60aca77370abf281d77422d57d6ae0; implementation and F-01/F-02 acceptance remain pending.
See [approved CR-002](../04-planning/PROJECT_STATUS.md#cr-002) for exact contract. The baseline now includes 28 application tables plus four library tables; 46 Mudra REST operations unchanged. Library-owned hashing, token validation and sessions remain; controlled latest-only digest gate, atomic single-use claim, fail-closed ambiguous results, fixed same-origin confirmation and no raw-token logging. No new public payload contract or UI change approved. Historical counts and approvals remain historical. Verify issuance/consumption ordering, expiry, replay, account isolation, delivery, revocation and raw-route bypass before enabling recovery.

## DEL v0.1 — targeted acceptance candidate

Owner approved the account-deletion and account-bound recipient authorization direction in conversation, 2026-12-16 IST (2026-12-15 19:25:13 UTC). This approves product direction, not an exact technical contract revision, implementation acceptance or deployment. Identity stage: real disposable MySQL cleanup and rollback, password/Google-only/linked/unverified eligible proof, wrong subject, stale/replayed proof, CSRF, repeat/lost response, concurrent login/recovery/callback, old links after re-registration, all-device session revocation, cache clearing, accessible confirmation, restore replay and hosted proxy smoke. Document stage (mandatory before public activation): same/reassigned email fresh account cannot access old owned/received docs by list/count/direct endpoint; valid independent guest links remain scoped; newly activated assignment works; deletion during activation/upload/signing/finalization, owner-as-signer, shared marks/objects, ownerless expiry/retention and notification suppression. No historical reassociation feature. Existing F-01/F-02 acceptance remains historical; run affected regression tests, not unrelated successful manual checks. No tests executed here.
