# Mudra — Zero-cost deployment strategy

DOC-027 v0.1 · WP-0304 · 2026-12-06 IST · Budget explicitly approved by owner; technical direction under delegation; feasibility pending.

[Testing](TEST_STRATEGY.md) · [Security](security/SECURITY_CONSOLIDATION.md) · [Architecture](HLD.md)

## DEP-01 — Budget
Owner explicitly approved INR 0 recurring expenditure, no paid compute/database/storage/email/domain/AI/monitoring/staging. No trial that silently converts to paid service, no paid provisioning, no assumption that usage allowances constitute hard spending caps. Reject providers without verifiable cost controls or require separate owner approval before any expenditure. Existing paid VPS estimate superseded. Free subdomain and HTTPS; no custom domain purchase. Accept limited capacity and availability. No weakening authorization or PDF integrity; synthetic demo only.

## DEP-02 — Topology and candidates
Retain same-origin React SPA/API, private worker, MySQL 8.4 and private storage adapter. Prefer a free persistent Linux compute environment running separate Docker Compose services, with TLS reverse proxy. Self-host on existing hardware as fallback only if owner has suitable hardware, connectivity and secure public ingress; electricity/network are not literally free and must be disclosed. No assumption of availability. Free PaaS may lack persistent disk, private worker or always-on jobs; do not choose it until these constraints are verified. No publicly exposed MySQL. R2 free allowance candidate only if billing exposure can be prevented; private filesystem or compatible local S3 adapter possible if durable, isolated and recoverable, subject to ADR-003 storage boundary and feasibility; no ephemeral filesystem for retained PDFs. Do not replace MySQL or weaken lifecycle to fit a provider silently.

## DEP-03 — Email and AI
Resend free tier candidate; verify domain/sender restrictions, external recipient delivery, no-cost sender identity, quota and link compatibility. Free subdomain does not automatically grant DNS/mail sending rights. Local test mailbox can prove workflow locally but cannot substitute for real public email acceptance. If no zero-cost sender available, document release blocker and revisit with owner at G3, not silently remove invitations. Deterministic local PDF text/layout suggestions first; external AI disabled unless verified genuinely free, privacy-safe and explicitly consented. No paid API or automatic fallback.

## DEP-04 — Environments and delivery
Local and CI use disposable MySQL, synthetic files, fake mail/storage; staging local or temporary free isolated environment, never share production secrets/data. GitHub Actions within free allowance; no paid overages. Pin dependencies/actions, least privilege, immutable images, controlled single migration step, staging smoke and manual authorized release. No public database port; TLS, private network, restricted secrets, safe logs, bounded worker concurrency and timeouts. Free-tier sleep may delay jobs; durable queue resumes safely, no deadline extension. Reject topology if jobs cannot run reliably enough for approved workflow. Health/queue/expiry/failure/disk monitoring, cost and quota guards; stop admission before limits; no sensitive logs.

## DEP-05 — Recovery and rollback
Daily encrypted off-host backups target RPO 24h/RTO 4h, maximum 30-day backup retention candidate; not measured guarantees. Independent purge ledger must survive rollback: append opaque document/generation/time record durably before irreversible deletion, verify completeness and replay before access resumes. Fail closed if missing; do not rely solely on same disk or database snapshot. Free durable independent destination and key recovery must be verified. Roll back application image only when migration compatible; otherwise controlled recovery. Restore drill verifies object references, revocation, purges, secrets and final hashes. Do not promise production availability or disaster recovery until tested.

## Feasibility
No specific free host selected, no account provisioned, no actual cost guarantee. Verify provider current terms, eligibility, region, persistent disk, CPU/memory, worker runtime, outbound SMTP/API, TLS/subdomain, database encryption, backups, object credentials, sender-domain and cost controls before G3. If no candidate meets all requirements at INR 0, report conflict rather than silently weaken product scope or charge user. [G3 readiness](ARCHITECTURE_READINESS.md).
