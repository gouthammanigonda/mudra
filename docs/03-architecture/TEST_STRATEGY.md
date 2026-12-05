# Mudra — Testing and verification strategy

DOC-026 v0.1 · WP-0304 · Accepted direction under delegated technical authority · 2026-12-06 IST · design only

[PRD](../01-product/PRD.md) · [Threat model](security/THREAT_MODEL.md) · [Security reconciliation](security/SECURITY_CONSOLIDATION.md) · [Design system](../../design-reference/design-system.html) · [26 screens](../../design-reference/index.html)

## QA-01 — Test layers
Vitest for pure domain invariants, geometry, token derivation and state transitions; React Testing Library for component interactions and accessible behavior; real MySQL 8.4 integration for migrations, constraints, concurrent transactions, leases and idempotency; Playwright browser E2E for actual owner/guest flows and theme isolation; axe automated accessibility plus manual keyboard/focus/contrast checks. Storybook for component states and visual evidence, not replacement for behavior tests. Use synthetic PDFs and fake email/storage adapters for deterministic tests, separate provider smoke tests. No real recipient information. Avoid arbitrary global coverage target; critical branches and all 26 requirement IDs must have evidence or explicit release-blocking gaps.

## QA-02 — Acceptance matrix
All 46 REST operations: positive and negative actor, role, lifecycle, validation, revision and error cases; Better Auth and worker independently. REQ-001–003 identity/access; 004–009 upload/editor/activation; 010–015 signer/viewer/marks; 016–021 lifecycle/finalization/management/retention/activity; 022–026 themes. Cover all 26 canonical screens and responsive widths 320/390/768/1024/1280/1440, manual review for PDF workspace constraints. Golden synthetic fixtures: rotations, crop origins, UserUnit, mixed page sizes, field types, fonts, marks, output fidelity; independent parser and render comparisons with documented tolerances. No screenshot-only geometry proof. Cross-tab autosave, cancellation vs submit, stale worker, purge vs duplicate, restore/replay and provider uncertain-delivery races mandatory.

## QA-03 — CI and evidence
PR/branch checks: format/lint, typecheck, unit/component, OpenAPI/graph validation, build, migration integration and critical browser smoke; full E2E/security/visual/restore suite before release. Pin Node/pnpm and action versions, lockfile frozen, minimal workflow permissions, no production secrets in untrusted PR workflows. Separate staging provider credentials, synthetic fixtures and sanitized failure artifacts; no token/mark/PDF leakage. Evidence record includes requirement/operation/test ID, fixture, commit, environment, command, expected and actual outcome, artifact link, owner and disposition. Flaky tests investigated, not silently disabled. No CI workflows created pre-G3.

## QA-04 — Pre-G3 feasibility blockers
Pinned Better Auth capabilities and generated schema, cookie/session expiry/revocation/account linking and CSRF; independent OpenAPI validation and error/schema checks; PDF.js/interact.js/pdf-lib/fontkit geometry/render fidelity; bounded untrusted processing and supported input policy; storage/email provider capabilities, privacy/cost and fragment delivery; independent purge ledger recovery protocol and key management; local-first AI feasibility, external provider optional only if consent/privacy/cost verified. Use isolated disposable feasibility experiments if permitted; no production implementation or paid provisioning. Evidence pending, G3 not ready. Provider evaluation and deployment/rollback plan next. Runtime implementation acceptance tests belong to PHASE-004/005, not falsely required as already passing before code exists.

## QA-05 — Release criteria
No critical/high defects involving unauthorized access, invalid signing, corrupt finalization, data loss, secrets or accessibility-blocking core flow; all P0 acceptance scenarios pass, agreed P1 scope verified, deferred P2 explicit. Restore and rollback drills, staging smoke, cost/abuse caps and monitoring verified. G3 separate from release gate. No test executed by this specification.

## Deployment constraint
[DOC-027](DEPLOYMENT_STRATEGY.md) governs INR 0 recurring cost, isolated local/temporary staging and no paid CI overages. [DOC-028](ARCHITECTURE_READINESS.md) tracks pre-G3 feasibility; no tests executed by this amendment.

Reference-only evidence: [feasibility experiments](FEASIBILITY_EVIDENCE.md). These do not replace pinned stack integration or independent standards validation.

<a id="g3-01"></a>
## G3-01 — Owner approved 2026-12-06 IST
Exact baseline 148dacac0a0313742e54b35c0e93c39c1b750870. Approved: isolated free CI; prioritize authentication/API/PDF proofs; evaluate zero-cost hosting without purchases; place implementation-level tests in respective phases without removing architecture-critical security checks. F-01 retains schema and mechanisms proof (full auth matrix WP-0402); F-02 independent spec validation and contract reconciliation; F-03 native geometry and representative output proof (full renderer/hostile-input matrix WP-0403/0404/0406); F-04 credible free topology and cost/sender compatibility, actual live verification WP-0601/0602; F-05 local algorithm plausibility before G3, full detection tests WP-0407; F-06 credible independent ledger and key lifecycle design before G3, real restore drills WP-0502/0601. No waived requirements. [CI probe](../../.github/workflows/pre-g3-feasibility.yml) is isolated, synthetic only, no production code. Results pending observed execution; no implied pass. Exact direct candidate dependency versions are probe-only, not final stack pins; transitive lockfile, container digest and exact Node patch not yet frozen.
