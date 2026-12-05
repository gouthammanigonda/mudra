# Mudra — G3 readiness register

DOC-028 v0.2 · WP-0305 preparation · 2026-12-06 IST · G3 BLOCKED / not submitted for approval.

[Roadmap](../04-planning/MASTER_ROADMAP.md) · [Testing](TEST_STRATEGY.md) · [Deployment](DEPLOYMENT_STRATEGY.md) · [Security](security/SECURITY_CONSOLIDATION.md) · [API](API_CONTRACTS.md) · [Physical schema](database/PHYSICAL_SCHEMA.md)

Design baseline: G0–G2 approved; WP-0301/0302/0303 direction complete; 27 app tables plus generated auth tables, 46 REST operations, canonical 26 screens unchanged. WP-0304 test and deployment direction recorded; feasibility not closed. INR 0 budget explicitly owner-approved. Technical decisions since ADR-089 delegated, not individually owner-approved.

| ID | Required evidence | Status |
|---|---|---|
| F-01 | Pinned Better Auth MySQL schema, account linking, expiry/revocation and CSRF bootstrap | Pending |
| F-02 | Independent OpenAPI standards validation and exact role/error/payload reconciliation | Pending |
| F-03 | PDF.js geometry roundtrip, pdf-lib/fontkit render fidelity, bounded parser and mark fixtures | Partial reference evidence only; JS fixtures pending |
| F-04 | Verified free persistent host, private MySQL/worker/storage, cost caps and sender-domain/email compatibility | Pending |
| F-05 | Local AI field detection fixtures; external provider only if safe and genuinely free | Pending |
| F-06 | Independent purge ledger durability, recovery and key lifecycle feasibility | Partial reference evidence only; real durability and key lifecycle pending |

Existing structural inspection at 5d61ada: 46 operations, 49 schemas, no missing local refs, closed-object required keys, required path parameters or unknown security scheme refs found; not independent OpenAPI validation. No actual runtime tests, provider account, paid resources or production code.

Implementation slices after explicit G3: WP-0401 foundation and CI; 0402 identity; 0403 upload/private PDF; 0404 editor; 0405 request/lifecycle; 0406 signing/finalization; 0407 supporting dashboard/themes/AI; 0408 integration. Each requires corresponding acceptance evidence; no production implementation before G3. Runtime release checks remain separate from architecture feasibility. Do not mark G3 ready until blockers resolved or explicitly reviewed at gate without misrepresenting evidence. No intermediate owner approval required for delegated feasibility work.


[Reference feasibility evidence](FEASIBILITY_EVIDENCE.md): 160 affine roundtrips, AES-GCM roundtrip and three tamper rejections, synthetic purge replay model passed. Container lacks approved Node 24, MySQL, Docker and independent validator. G3 remains blocked.
