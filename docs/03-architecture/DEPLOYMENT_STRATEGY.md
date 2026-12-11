# Mudra — Zero-cost deployment strategy

DOC-027 v0.2 · WP-0304 · 2026-12-06 IST · Budget and G3-02 conditional direction explicitly approved by owner; feasibility pending.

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

<a id="g3-02"></a>
## G3-02 — Owner-approved conditional infrastructure direction
Approved 2026-12-06 IST against 7e8bb6338c5bad03c21abe0294768a1e892ee5ea: (1) Oracle Always Free non-upgraded account as preferred compute candidate, (2) DuckDNS and free HTTPS (ACME/Let's Encrypt), (3) evaluate Brevo through existing email adapter, retaining Resend as alternative, (4) mandatory independent backups, private storage and zero-cost verification before release. No account creation, paid provisioning, provider switch or G3 approval implied. Compose topology on persistent VM: reverse proxy serving SPA/API same origin, private MySQL 8.4, worker, persistent private storage adapter. Actual VM availability, CPU architecture/image compatibility, quotas, sender activation, signature verification, link fragment compatibility, retention, independent backup/ledger storage and hard cost boundary remain release blockers. Use non-upgraded account only; no paid resources or overages. No public DB/storage. Candidate choice does not waive G3-01 architecture-critical feasibility checks. If provider cannot meet constraints, reopen decision rather than silently drop scope.


<a id="runtime-product-limits"></a>
## Owner-approved runtime product configuration direction — 2026-12-11 IST

Owner approved the centralized limits direction (CFG-01–10, conversation, 2026-12-11 IST) and requested documentation before implementation. Implementation planning baseline: main `692ef92194412102b6050ca5ce737bc93a8bf791`. Schedule as the first foundation batch of WP-0403 after WP-0402 acceptance; initially estimated 6–9.25 engineering hours (superseded for core foundation by the Micro supplement below) (rough planning range, not elapsed delivery time). No new gate or public administration feature. No management dashboard or new FE design now; only a shared frontend read hook and integration into applicable features as they are implemented.

- CFG-01/02: version-controlled JSON defaults and hard safety ceilings; MySQL-backed persistent active configuration. Validate with Zod, reject unknown keys and invalid/cross-field values. Centralize applicable configurable product quotas rather than duplicating literals. Existing approved product rules remain effective until a separate exact limits amendment is approved (including 3 versus 3.5 MB, file/page/mark/account quotas). The 1 GB Micro host is a feasibility candidate only.
- CFG-03/04: safe read projection for application consumers; owner-only update API and restricted change-history API. Candidate paths: GET /api/v1/config/limits, PATCH /api/v1/admin/config/limits, GET /api/v1/admin/config/history. Paths, payloads, status codes, exposure and exact OpenAPI contract require detailed review before implementation.
- CFG-05/06: existing React Query and centralized frontend API layer; backend in-process configuration service/cache, persistent MySQL source of truth, worker synchronization. No Redis or new infrastructure. Define coherent revision admission, cache invalidation, failure behavior and bounded synchronization; never enforce stale permissive limits silently. No per-component duplicated requests or hardcoded fallback that bypasses server limits.
- CFG-07: only the project owner may modify global product configuration or access its administrative history. This is narrowly scoped operator authorization, not a public feature or general platform-admin role. No cross-account document privileges. Candidate immutable account-ID binding through private deployment configuration, verified session, explicit CSRF and sensitive-operation proof; exact provisioning/recovery and authorization contract pending review. Deny by default; no self-grant via signup or profile changes.
- CFG-08: transactional version check, persistent change audit (actor, timestamp, previous/new allowed values), bounded history and atomic activation; prevent lost updates. Preserve admitted signing workflows and existing documents when reducing limits; define revision policy and race handling before implementation.
- CFG-09/10: dashboard deferred; no new visual design, login, role-management UI or public editing. Infrastructure settings (worker concurrency, memory, DB pools) and security controls/secrets remain deployment-controlled, not generic runtime API settings. No paid provisioning.

Approved detailed direction: [DOC-029 v0.1](RUNTIME_CONFIGURATION.md), including [CR-003 Option A](RUNTIME_CONFIGURATION.md#cr-003). Owner explicitly approved DOC-029 v0.1 CFG-R01–05 and CR-003 v0.1 Option A on 2026-12-11 IST (06:31:05 UTC, conversation), against exact proposal commit `b2753ee00a0fbfc7d0606d0903632e008a6f0d46`. Authorizes isolated local backend prototype with disposable MySQL and synthetic identities only. Executable changes must remain outside main and staging until WP-0402 acceptance and WP-0403 entry. AUTH-T20 hosted proxy/log evidence, F-01/F-02 and applicable F-03 remain binding. No public mount, paid provisioning, numeric product-limit changes or deployment approval.

Acceptance before enabling: reviewed schema/migration and OpenAPI/authorization contract; exact default and ceiling approval; unit and real MySQL tests for persistence, validation, concurrent revisions, atomic audit and restart; deny ordinary/guest/unauthenticated callers, CSRF and privilege escalation tests; FE/BE/worker consistency and stale-client tests; quota boundary and concurrent reservation tests; existing workflow preservation; measured Micro resource impact and standard repository preflight/CI. Existing F-01/F-02/F-03 and release requirements unchanged. No implementation, endpoint, table or test completion claimed.


<a id="micro-resource-portability"></a>
## Micro resource and portability direction — 2026-12-11 IST

Owner explicitly approved the discussed frontend optimizations and delegated backend resource-optimization technical decisions to the engineering lead (conversation, 2026-12-11 IST). This is scoped delegation for resource-conscious implementation and portability, not approval of unrelated scope, paid services, public release, security exceptions or unreviewed product/API/schema changes. Preserve the approved feature set, canonical HTML and mandatory acceptance gates. The 1 GB RAM Oracle instance is a candidate, not a verified production capacity; expected audience about ten users is a planning assumption, not an enforced global user cap.

- MICRO-01 (owner-approved FE): PDF.js browser rendering; schedule visible/nearby pages, cancel and dispose unused rendering resources; lazy-load heavy routes. Compress/crop uploaded or drawn marks client-side with explicit preview, preserve legibility, appearance and transparency; independently validate on server. Never transfer authoritative signing/finalization or security validation to the browser. No new optimization dependency without evidence.
- MICRO-02 (delegated BE): stream uploads/downloads with bounded buffers, byte counts, timeouts, backpressure, cancellation and private staging; transactional quota reservation and cleanup. Maintain independent bounded PDF and image validation; reject unsafe inputs without weakening checks.
- MICRO-03 (delegated BE): initially admit at most one expensive PDF/mark/AI processing operation across API and worker combined; enforce a shared admission mechanism, bounded queue/wait, process isolation, memory/CPU/time bounds, cleanup and durable lease/fencing as applicable. Preserve email and lifecycle work, prevent starvation, and fail safely under overload. Exact coordination and limits to be designed/tested at relevant work packages, not assumed implemented. Do not run heavyweight processing in the request event loop.
- MICRO-04 (delegated BE/operations): tune MySQL buffer/cache and connection limits, bounded API/worker pools and request queues; measure actual RSS and host memory, including native allocations, database, proxy and OS. Keep durability and authentication strength unchanged. Deployment-controlled settings, not public runtime API knobs. Swap is an optional measured fallback, not extra RAM or proof of capacity.
- MICRO-05 (deployment): build/test immutable architecture-compatible images in CI; deploy prebuilt images using existing Compose topology. Maintain provider-independent private storage, encrypted off-host recovery and purge ledger. No build on constrained host, provider-specific application branching, or new infrastructure dependency solely for Micro. Measure registry/CI cost controls.
- MICRO-06 (portability): separate product quotas (CFG-01–10) from deployment resource budgets and security invariants; centralize configurable values and validate at startup/update. Upgrading within tested ceilings should require only configuration changes/redeployment and, if changing hosts, verified migration; not feature-code rewrites. Raising ceilings or concurrency requires capacity verification. Exact Micro PDF/mark/account values remain pending separate approval; current approved numeric rules unchanged.
- MICRO-07 (verification): measure idle/peak memory, CPU, swap, latency, queue age, disk and process restarts on representative 1 GB environment; exercise authentication plus upload, rendering, signing, finalization, concurrent requests, malicious/complex fixtures, restart/recovery and overload. Record actual results and resource ceilings. No OOM/restart or data-integrity failure in accepted workload, no security weakening; if infeasible, report blocker and prefer better instance rather than endless optimization. Establish concrete latency and capacity acceptance thresholds before release.

Apply within existing work packages: WP-0403 upload/config/rendering, WP-0404 editor cleanup, WP-0406 marks/finalization, WP-050x integration/security/performance and WP-0601/0602 deployment/recovery. WP-0402 remains current and F-01/F-02/F-03 remain binding. No separate optimization phase. Configuration foundation planning estimate revised from 6–9.25 to 3–4 focused engineering hours for the core implementation assuming existing foundations reusable; additional contract review, CI remediation and host acceptance may extend effort. Not a delivery commitment.

<!-- mudra-graph
[
  {
    "id": "DOC-027",
    "type": "document",
    "title": "Zero-cost deployment strategy",
    "edges": [
      {
        "to": "DOC-029",
        "type": "contains"
      },
      {
        "to": "DOC-026",
        "type": "depends_on"
      },
      {
        "to": "DOC-025",
        "type": "depends_on"
      },
      {
        "to": "DOC-013",
        "type": "depends_on"
      }
    ]
  },
  {
    "id": "G3-02",
    "type": "decision",
    "title": "Conditional zero-cost infrastructure",
    "anchor": "g3-02",
    "edges": [
      {
        "to": "DOC-027",
        "type": "relates_to"
      },
      {
        "to": "DOC-028",
        "type": "relates_to"
      }
    ]
  }
]
-->
