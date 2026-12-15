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

<a id="hosted-feasibility-2026-12-11"></a>
## Hosted feasibility supplement — 2026-12-11 IST (evidence and proposed next batch)
Owner-reported interactive infrastructure evidence, not release approval: AMD Micro with 945 MiB usable physical RAM after removing crash kernel reservation, separate private MySQL.Free with 8 GiB RAM/50 GiB storage, TCP reachability and certificate-verified TLS 1.3 through an SSH tunnel. Custom imported private-CA server certificate has a private DNS identity and IP SAN, one-year validity; CA signing key remains offline, server key uploaded only through OCI certificate import. Restricted certificate IAM configuration and attachment reported successful. Record renewal and key custody procedure before release. No secrets in repository. Automatic DNF metadata refresh disabled after confirmed earlier OOM events; retain security updates under controlled maintenance, monitoring and bounded persistent logs. Stability during actual workload remains unproven. Managed MySQL reports 26.10.0-cloud, not approved local MySQL 8.4 baseline; treat as compatibility candidate only.

Proposed next review (not approved implementation): hosted/staging database TLS configuration in shared mysql2 factory and validated server environment; trusted CA supplied by external read-only file, mandatory certificate chain and hostname validation in hosted mode, reject invalid/missing configuration, no insecure fallback; preserve explicit local-only development compatibility. No public API/schema change. Separate migration and runtime accounts with narrow schema grants, mandatory TLS and host restriction; runtime DDL denial and non-TLS rejection to be verified. Use existing six reviewed migrations only on isolated staging after TLS verification, repeat-run no-op and schema equality, real driver authentication and transaction/identity tests; no destructive rollback. Keep migration secrets separate from runtime. Verify private ingress scope and server identity from actual deployment, not only Mac tunnel. Managed version upgrades, free-tier eligibility, backups/purge ledger and restore, resource admission and hosting stability remain open. No change to F-01/F-02 or WP-0403 entry gate. See [checkpoint](../04-planning/PROJECT_STATUS.md#hosted-infrastructure-feasibility-checkpoint--2026-12-11-ist).

<a id="db-tls-batch"></a>
## DB-TLS-01–06 — approved staging integration supplement v0.1
Owner explicitly approved DB-TLS-01–06, resource-limited staging preparation, persistent bounded logging/server recovery preparation and controlled stability testing before public release on 2026-12-11 IST (15:51:32 UTC), against checkpoint `2f06cdb4f40730654f1411caddee89088e81dedd`. Preserve zero recurring expenditure, security and existing gates. Authorization is for staging feasibility and implementation, not public activation or release.
- DB-TLS-01: validated centralized connection settings, explicit local-only exception, fail closed on missing or invalid hosted TLS inputs.
- DB-TLS-02: external trusted CA, certificate and DNS identity verification in pinned mysql2; no insecure fallback. Use DNS identity rather than IP for hosted connections; confirm actual driver positive and negative handshake results before acceptance.
- DB-TLS-03: preserve local/CI MySQL 8.4, shared factory across API/worker/migrations, no dependency changes.
- DB-TLS-04: separate staging runtime and migration credentials, mandatory encrypted sessions, verify least privilege and rejected unencrypted/incorrect-identity connections. Never use administrator at runtime.
- DB-TLS-05: controlled existing six forward migrations on isolated staging only after secure connectivity; repeat-run no-op and schema equality.
- DB-TLS-06: real managed-version and identity regression tests; record actual evidence, no baseline upgrade implied.
Resource-limited staging preparation: bounded persistent logs, controlled package maintenance, prebuilt images, explicit memory/CPU budgets based on measured headroom, restart/recovery and admission tests; exact operational limits remain measurement-driven. No public endpoints before F-01/F-02, no WP-0403 transition or production release. Retain private networking and no-cost restrictions. Existing backup and purge-ledger release blockers remain.

<a id="hosted-tls-execution"></a>
## Hosted TLS and resilience execution checklist — 2026-12-11 IST
DB-TLS-01–03 shared factory integrated through PR #49; synthetic real-MySQL verification passed. Remaining DB-TLS-04–06: use a clean local checkout of tested revision and existing loopback SSH tunnel, production-mode config with certificate DNS hostname, absolute trusted CA path, separate runtime/migration credentials entered locally without disclosure. Start with existing worker entrypoint (SELECT 1 only, no jobs or DDL); check both identities and TLS session cipher, verify wrong identity/CA and plaintext denials and actual grants. Never use administrator as app credentials. Then run the existing migration entrypoint only with migrator against confirmed empty isolated staging schema; review six migration results, rerun no-op, compare schema, verify app DDL denial with safe isolated probe and run managed-version identity compatibility tests. No manual table creation or destructive rollback. Existing loopback-only identity test runner uses separate pools; reconcile its TLS configuration and isolation before hosted identity acceptance; public routes stay unmounted. Do not put cloud secrets in CI or tracked env files.
Host recovery preparation (approved operational scope, not yet applied): configure a dedicated journald drop-in with persistent storage, SystemMaxUse=128M, SystemKeepFree=2G, RuntimeMaxUse=32M; inspect existing configuration before applying, preserve audit/security logging, restart journald and flush, check effective configuration and disk use. Values are initial tuning decisions, not measured limits; journal rotation applies to archived files and does not cap other logging services. Verify previous-boot evidence after a planned reboot, not by provoking a host-wide OOM. Keep controlled package security maintenance, monitor idle and peak memory/CPU/swap/disk, use prebuilt images and measured cgroup budgets before starting services. Document restart, failure and overload results. No paid resources or production deployment. Existing private networking, backup/purge recovery, post-trial eligibility, F-01/F-02 and MICRO-07 acceptance remain mandatory.

### Host recovery checkpoint — 2026-12-11 IST
Approved initial journald settings applied by owner: persistent storage, compression, 128 MiB SystemMaxUse, 2 GiB SystemKeepFree, 32 MiB RuntimeMaxUse. Owner-provided journal output verified persistent and runtime budgets and successful flush. Controlled reboot followed by SSH recovery, previous boot listing and retrieval of pre-reboot marker passed. Does not prove crash-time durability or application stability. Before reboot 393 MiB available of 945 MiB RAM; 118 MiB swap occupied but no active swapping in four measured intervals. Post-reboot memory and DB reachability recheck pending. [Status evidence](../04-planning/PROJECT_STATUS.md#host-persistent-journal-and-controlled-reboot-evidence--2026-12-11-ist). Second AMD Micro for separate background worker is an alternative for investigation, not an approved deployment change; confirm free eligibility, quota, private networking, account isolation and actual workload feasibility before selection. No new provisioning or gate closure.

Post-reboot checkpoint update: owner reported 380 MiB available RAM, zero swap occupied and successful private MySQL TCP reachability. Integration CI and graph publication passed at 0cc39a9. Ampere capacity request sent by owner; decision deferred pending response. Existing Micro remains the staging feasibility candidate; execute local read-only driver checks over SSH before any hosted migrations. No additional compute or paid provisioning approved.

<a id="managed-staging-migration-evidence"></a>
### Managed staging migration evidence — 2026-12-12 IST
Owner-provided local terminal results through the SSH tunnel: runtime CLI and shared mysql2/Kysely connection passed, migrator CLI TLS cipher TLS_AES_128_GCM_SHA256 and shared worker connectivity passed. Runtime grants limited to data operations; unauthorized CREATE rejected with 1142, empty staging confirmed before migration. CLI incorrect hostname and unrelated CA rejected with 2026. Existing migration entrypoint applied 6; second execution applied 0; runtime inventory matched all six identity tables plus two Kysely metadata tables. No application code or dependency changes. See [status](../04-planning/PROJECT_STATUS.md#wp-0402-managed-staging-migration-evidence--2026-12-12-ist). DB-TLS-04–06 not fully accepted: full schema equality, hosted driver-specific rejection/mandatory encryption evidence, direct compute DNS/TLS, managed identity/transaction regression remain. Do not duplicate established platform CLI tests; use isolated automated acceptance for remaining integration checks and never send real credentials in plaintext. No relaxation of security or acceptance criteria. Next prepare prebuilt private staging deployment and reviewed isolated identity composition, then measure resource usage and proxy/log behavior. No on-host build, public release, paid service, or WP-0403 transition authorized.

<a id="cost-01"></a>
## COST-01 v0.1 — approved conditional existing-tenancy amendment (2026-12-15 IST)

DEP-01 and ADR-094 retain the owner-approved INR 0 recurring target and prohibition on paid
provisioning or consumption. The G3-02 non-upgraded Oracle account direction is the approved
baseline. The actual account is PAYG as of 2026-12-09, per the owner-supplied subscription
screen. That screen supersedes the earlier Free Trial banner interpretation. The owner supplied
Cost Analysis showing SGD 0.00 through December 14 UTC and a console Always Free label for
the DB. The new ARM instance, aggregate storage and backups, home-region allowance, and cost
after delayed usage posts still need readback. The owner confirmed setting a monthly SGD 1
actual-spend alert. Its scope and delivery are unverified. OCI treats budgets as soft limits,
with periodic evaluation.

**Owner-approved decision.** Continue using only the existing eligible resources on PAYG after
explicitly accepting the tenancy difference and verifying aggregate usage fits free allowances.
Keep the budget notification as a detection measure, review actual service usage after billing
latency, and hold public exposure for unverified eligibility or any cost. If that risk is
unacceptable, retain the non-upgraded baseline and hold exposure. Either outcome retains the
INR 0 target and requires a separate owner decision before any paid use. The earlier alert confirmation alone did not constitute approval.

Owner explicitly approved finalization of the homepage, privacy policy and terms, COST-01, and publication of the information-only pages on 2026-12-15 IST (2026-12-14 21:52:20 UTC, conversation), against PR #56 review head `806226704a64853792a968ea67ec339fa9b9ff48`. COST-01 Option: retain existing PAYG only within verified free allowances. This explicitly supersedes the non-upgraded-account restriction in G3-02 for the existing tenancy only. No paid use, new paid provisioning, or waiver of usage/eligibility verification is authorized.

[Billing and budget evidence](https://github.com/gouthammanigonda/mudra/blob/c6c4636be6830999f22fa499667a5fa52008695a/docs/04-planning/WP_0402_ACCEPTANCE.md#oci-billing-correction--2026-12-15-ist) ·
[OCI Always Free resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) ·
[OCI budget behavior](https://docs.oracle.com/en-us/iaas/Content/Billing/Concepts/budgetsoverview.htm)

### COST-01 post-activation checkpoint — 2026-12-15 IST

The [approved public identity preview evidence](../../deploy/preview/RELEASE.md#public-deployment-evidence--2026-12-15-ist) records owner approval at `10180f6e69d2347da428e61335d155e9c237fd60`, verified existing home-region compute/storage allocations within published free allowances, pre-release posted cost SGD 0.00, root SGD 1 actual-spend budget alert, and public smoke passed at 19:19:48 IST. No paid provisioning or upgrade was reported. The alert is a soft detection control, delivery untested. Billing lag means the release window is not yet verified in posted usage. Review from 2026-12-16 19:20 IST and repeat only if necessary to cover that window. Any charge or ineligible usage must trigger the existing COST-01 hold/review procedure. No guarantee of future zero charges, new provider or budget change, broader release or security waiver.

## DEP-AUTO v0.1 — proposed repeatable deployment batch (2026-12-15 IST)

**Status: APPROVED direction; implementation and verification pending.** Owner requested release first, automation afterward, and authorized proceeding with the post-release closeout and next review. REL-AUTH-01 is live and documented in PR #60. This proposal does not authorize a host change, new dependency, route exposure, credential grant, paid resource, or automatic public release. Current reference is main `74dc6efa00754d255343a73cb2cf21ffde478450`. WP-0403 proceeds independently under its approved entry/activation requirements; coordinate with the separate PR #62 and do not overwrite its work.

Retain the owner-approved incremental hosted FE/BE delivery direction (2026-12-15 10:51:38 UTC, [historical PR #58](https://github.com/gouthammanigonda/mudra/pull/58)): verified approved backend contract → eligible same-origin hosted APIs after release approval → frontend integration → verified hosted frontend → deployed revision and review URL. Local/private work may proceed concurrently. PR #58 predates public activation; do not merge its stale status text. Reconcile its approved delivery direction into the current governing records after this review.

### Existing foundation and gap

The [identity preview workflow](../../.github/workflows/identity-preview.yml) builds architecture-specific images, exercises synthetic TLS MySQL and browser flows, then packages a checksummed archive with source/PR identity and one-day artifact retention. The [Dockerfile](../../deploy/staging/Dockerfile) identity-preview target currently includes both server code and the frontend artifact. The public Nginx service serves staged static files and forwards the permitted API routes to the guarded loopback backend. The current root package has preflight/build commands but no public deploy command. Reuse these foundations. Do not assume the current private health-only staging target is the public runtime. No builds on Oracle. No new registry or always-on CI runner.

### Consolidated decisions for review

| ID | Proposed direction (recommended) | Alternative / trade-off |
| --- | --- | --- |
| DA-01 | Start with an operator-triggered local CLI using existing SSH identity and pinned CI artifacts; prepare, dry-run and apply are distinct. No automatic deploy on merge. | GitHub Actions remote deployment requires a reviewed secret/runner trust boundary and adds operational risk; defer. |
| DA-02 | One release manifest identifies approved exact source, CI workflow/run, archive SHA-256, platform, image identity, frontend file-manifest digest, API compatibility, migration plan, approved route list and rollback target. Fail closed on mismatch or expired/unavailable artifact. | Floating tags or building on host are simpler but lose reproducibility and exceed resource assumptions; reject. |
| DA-03 | Plan three entry points for FE, BE and combined changes, backed by one orchestrator. First prove combined artifact deployment; FE-only is allowed only for verified frontend/API compatibility and independently identifiable static files. BE-only must retain the compatible active frontend. | Always replace both is simpler and an acceptable initial implementation; separate build pipelines or duplicate tooling are unnecessary until justified. |
| DA-04 | Use the current restricted SSH/operator path, guarded loopback service, existing TLS/DNS, Nginx and private DB. Verify effective unit/container identity, ARM architecture, config file paths and migration state before any mutation. Serialize releases with a lock; use private temporary staging, explicit paths and bounded disk/resource checks. | Changing topology, opening internal ports, uploading secrets to CI or adding an admin deployment endpoint are out of scope. |
| DA-05 | Keep explicit exact-revision owner release authorization; run the applicable CI, cost and feature/security gates first. Stage and check artifacts, activate only allowed changes, perform focused health/route/browser smoke, persist on success. Roll back only where compatible; halt and use approved recovery when schema changes are not reversible. | Unconditional rollback or implicit deployment on every merge is unsafe. A short bounded restart window is acceptable only when documented in the release plan; no zero-downtime promise. |
| DA-06 | Record sanitized release evidence, previous/current component identities, result, rollback outcome and public URL. Reuse Playwright synthetic tests; do not run destructive production suites, record credentials or send repeated provider emails. Maintain COST-01 post-billing check and stop on ineligible usage. | Manual evidence-only handoff is a fallback when automation cannot prove safety; no fabricated green status. |

### Proposed operator experience (not implemented)

```text
pnpm deploy:plan --revision <approved-source> --component all
pnpm deploy:all  --revision <approved-source> --approval <release-record>
pnpm deploy:fe   --revision <approved-source> --approval <release-record>
pnpm deploy:be   --revision <approved-source> --approval <release-record>
```

Names and flags are illustrative until the implementation review. Dry-run must not mutate the host; apply must refuse absent or stale approval, wrong host, incompatible component, missing artifact, changed guard, unsafe schema transition, insufficient resources or unverified cost eligibility. Commands must not accept secrets as command-line arguments. Obtain current host unit/container/volume paths via sanitized readback; do not assume earlier private-runner UID or config paths match the live public release. Keep the retained information-only fallback and the exact prior compatible application revision.

### Implementation and verification order

1. Inventory current live runtime and documented handoff with read-only host checks; define manifest and local dry-run, fixture-only tests for revision/approval/digest/platform/compatibility and unsafe-path refusal. No live changes.
2. Implement shared transfer/verification and serialized staged apply in an isolated candidate. Rehearse using a disposable target and synthetic data; exercise failed checks, interrupted transfer, stale lock, startup failure, and compatible rollback. Confirm no credential leakage; run repository-pinned full preflight and CI.
3. Review exact candidate and eligible release manifest with owner; only then use the existing authorized host path. Verify bounded readiness, public sign-in/anonymous session and approved route denials; use one provider check only if relevant and authorized. Record deployed revision and URL.
4. Add separate FE/BE execution only when manifest compatibility and rollback tests prove it safe. Consider a manually triggered GitHub workflow later under a separate security review. No new paid infrastructure, auto-deploy or production runner in this batch.

Acceptance: deterministic dry-run and rejection tests; exact artifact/host identities; immutable prior release record; serialized activation; failed activation restores compatible known-good release or safely halts; no public DB/health/internal or unpublished endpoint exposure; successful approved public smoke; repeatable sanitized evidence. Live deployment rehearsal remains unverified until executed in authorized local/host environment. Existing Playwright coverage and local/protected OpenAPI viewer improvement are separate follow-on tasks, not new release gates.

**Approval recorded:** DA-01–06 as one batch at DEP-AUTO v0.1. Direction and isolated implementation only, not public activation. Existing conditional G3, F-01–06, product/API/schema review, exact release approvals and INR 0 constraints remain unchanged. No graph declaration change.

### Owner approval — 2026-12-15 IST

Owner explicitly approved DEP-AUTO v0.1 DA-01–06 on 2026-12-15 IST (14:29:47 UTC, conversation), exact proposal `f91dfc75f9387fc0df3073a6dbc030bf910bffbc`, [PR #64](https://github.com/gouthammanigonda/mudra/pull/64). Approved direction and isolated implementation only; each actual public release still requires exact approval, applicable CI/security/feature checks, verified COST-01 and host rehearsal. No public activation, provider change, paid resource, new credential grant or gate waiver authorized. First batch: local manifest validation and non-mutating planner; do not claim host verification or working apply commands.

### Isolated planner candidate — 2026-12-15 IST

Added `scripts/deployment/plan.mjs`, fixture tests and `pnpm deploy:plan` / `pnpm test:deployment` in PR #64. The existing engineering CI runs the fixtures. No network, shell/SSH, Docker extraction, transfer or apply path exists in the planner. A successful plan reports `LOCAL_INPUTS_CONSISTENT` and explicitly sets `activationAllowed: false`. It checks exact local revision, manifest/approval digest binding and time window, fixed five-entry CI checksum inventory, actual streamed archive and metadata digests, source/PR/image metadata, supported platform, unchanged route/API contract digest claims and a no-migration combined plan. Rejects symlink paths, unexpected fields, missing inputs, mismatches, FE/BE-only plans and migrations in this first iteration. These are local consistency checks, not authenticated owner approval, trusted CI provenance, actual image architecture/layer/frontend digest verification or host compatibility proof. The local records and private artifact directory must be supplied by the authorized operator and separately verified before any future apply; an arbitrary JSON approval file is not authorization. The planner never outputs raw private paths or input contents on CLI failure.

Usage (all files local, synthetic or independently verified; no host changes):

```sh
pnpm deploy:plan --revision <40-hex-CI-source> --component all --manifest <manifest.json> --approval <approval.json> --artifact-dir <verified-archive-directory>
pnpm test:deployment
```

Manifest v1 exact keys: version (1), component (all), sourceCommit and prHead (40 lowercase hex), ciRun (decimal string), platform (linux/arm64), archiveSha256, archiveImageId (sha256: digest), frontendManifestSha256, apiContractSha256, routeConfigSha256 (lowercase hex digests), migrationPlan (none), rollback (sourceCommit, imageId, frontendManifestSha256, apiContractSha256, routeConfigSha256). Rollback API and route digests must match the candidate. Approval v1 exact keys: version (1), sourceCommit, manifestSha256 (hash of exact manifest bytes), approvalRecord (REL- identifier), approvedAt and expiresAt (UTC ISO 8601 with milliseconds). File size bounds: 64 KiB per small record and 2 GiB compressed archive; this is a planner input limit, not a host capacity claim. Artifact directory contains the five files and SHA256SUMS produced by current CI. Use canonical local paths without symlinks. No real deployment record or provider credentials committed.

Current artifact upload is restricted to same-repository PRs from `deploy/identity-preview`; workflow_dispatch builds but does not export a deployable archive. Next batch must establish authorized current-revision artifact export/provenance without broadening untrusted PR secret access, then inventory the actual host and rehearse transfer/rollback. Retain one-day artifact expiry behavior; an unavailable archive blocks rather than builds on Oracle. No scripts for deploy:fe/be/all yet. Fresh CI and host evidence pending.

### Exact-main artifact export and provenance candidate — 2026-12-15 IST

Initial isolated planner candidate `8d0e9c1551601a882e3514baf550d6870f94d43f` passed engineering CI [49564118473](https://github.com/gouthammanigonda/mudra/actions/runs/49564118473), including its dedicated local safety fixture step, markdown paths and graph checks; private staging image [49564118425](https://github.com/gouthammanigonda/mudra/actions/runs/49564118425) and authentication preview rehearsal [49564118382](https://github.com/gouthammanigonda/mudra/actions/runs/49564118382) also passed. These are isolated candidate checks, not hosted deployment evidence.

Next candidate extends the existing authentication preview workflow: manual dispatch requires the exact 40-character main revision, the canonical repository and first run attempt. A failed dispatch precheck blocks image and Nginx jobs. Verify checked-out source before build; publish only the ARM64 archive for manual main dispatch after existing synthetic runtime checks. Keep existing same-repository legacy preview PR export and one-day retention unchanged. Build only on GitHub CI, not Oracle. No secrets, deployment permissions, remote runner, route changes or automatic deployment. A rerun is not an eligible provenance source; create a fresh dispatch instead. The actual dispatch must be exercised after the workflow reaches main. CI on a PR cannot prove the main-only export path.

For manual main dispatch the existing five-file archive format is preserved; `pr-head.txt`/manifest `prHead` equal the source revision (there is no PR merge SHA). Use the existing authenticated GitHub CLI (read-only Actions API access) and Python 3 standard library on the operator machine. No npm dependency or cloud credential. Obtain the run ID and exact artifact ID through GitHub, download the **original ZIP**, and keep it intact; a repacked ZIP is not equivalent. The proposed operator commands, available only once integrated:

```sh
gh workflow run identity-preview.yml --ref main -f expected_revision=<exact-main-sha>
gh api --hostname github.com repos/gouthammanigonda/mudra/actions/runs/<run-id>/artifacts
gh api --hostname github.com repos/gouthammanigonda/mudra/actions/artifacts/<artifact-id>/zip > artifact.zip
pnpm deploy:verify-artifact --manifest <manifest.json> --artifact-id <artifact-id> --zip <artifact.zip>
```

The verifier queries GitHub directly through `gh api` (no supplied metadata accepted by the CLI), requires successful first-attempt main dispatch of the expected workflow and canonical repository, checks exact linked artifact identity, name, revision, expiry, ZIP size and SHA-256 digest from GitHub, and streams the bounded archive members against the five-entry checksum inventory and the manifest archive digest. It also verifies source, legacy PR-head metadata, image ID and base image format. Reject missing/expired metadata, wrong run or source, changed bytes, duplicate/unexpected ZIP entries and symlinks. Never extract, execute or upload artifact bytes in this step. Reference: [GitHub Actions artifact API](https://docs.github.com/en/rest/actions/artifacts). The verifier's result binds its manifest bytes via SHA-256 for comparison with the local planner result; use the same verified manifest and independently validated extracted files. It intentionally reports `activationAllowed: false`.

This is provenance and byte-integrity verification, not attestation of the actual image architecture, layers, frontend digest, contract semantics, owner approval, other applicable CI or live host. Synthetic tests mock the GitHub readback; real metadata/ZIP integration remains unverified until a fresh main dispatch. Python test fixtures run in existing engineering CI; no separate provider testing or repeat of completed hosted auth acceptance. Existing COST-01 billing review and separate WP-0403 scope remain binding. Next: exact-head CI, integration, actual artifact dispatch/readback, image/layer and frontend-manifest verification and read-only Oracle inventory; then isolated transfer/rollback rehearsal. No apply command exists yet.

### Permanent develop integration — 2026-12-15 IST

Owner directed a permanent `develop` integration branch on 2026-12-15 IST (15:45:11 UTC, conversation), initialized from the verified DEP-AUTO PR #64 merge `62508d6339c5a397d5bd861253c76f84b3f5ec81`. Keep `main` as the default stable release branch and `develop` as the permanent FE/BE integration branch. New feature branches start from `develop`, target `develop` for integration and pass applicable tests. Promote a tested, coherent integration revision through a `develop` → `main` release PR (merge commit, preserving ancestry). Test the release PR against current main and verify post-merge main before an exact-revision authorized deployment. Never delete, force-push or directly commit feature changes to either permanent branch. Deployment/tooling-only changes may target main in dedicated reviewed PRs, then merge main back into develop before the next promotion. Keep active feature branches synchronized with develop; preserve existing stacked PR relationships. No auto-deploy, new environment, provider change, public-route activation, paid use or waiver of existing gates.

Owner enabled [ruleset 29598361](https://github.com/gouthammanigonda/mudra/rules/29598361) on 2026-12-15 IST. Exact API readback confirmed active enforcement for `refs/heads/main` and `refs/heads/develop`, empty bypass actors, deletion and non-fast-forward restrictions, PR-only merge method, zero required approvals, conversation resolution and strict `foundation` check from GitHub Actions. Both permanent branches remain writable through compliant PRs; no direct pushes or bypass. PR #71 passed engineering and frontend CI and merged at `ad89d2f0d967e7179da81c0775a6f6386b7f0df5`. Synchronization PR #73 targets develop. Path-filtered checks remain applicable release requirements.

Engineering foundation and path-filtered frontend CI run on develop pushes as well as main; applicable PR checks remain. Foundation CI rejects direct main PRs changing `apps/` or `packages/` unless the head is the canonical repository's develop branch. Tooling/documentation changes may go through dedicated main PRs. This is a scoped code-path guard, not proof of all release readiness. Exact-main artifact export remains main-only and explicitly dispatched; merging is not deployment.

### Local component readback candidate — 2026-12-15 IST

DEP-AUTO planner/provenance PR #64 merged at `62508d6339c5a397d5bd861253c76f84b3f5ec81`; deployment governance PR #71 merged at `ad89d2f0d967e7179da81c0775a6f6386b7f0df5`. Continue tooling on dedicated main-targeted PRs; FE/BE features integrate on develop. No actual main dispatch or Oracle change performed.

Added `scripts/deployment/component_readback.py` and synthetic fixtures. Given the already provenance-verified archive, same local manifest, filtered Docker image-inspect JSON and copied frontend directory, verify archive digest, exact tag and config identity, Linux ARM64, nonroot preview runtime command and workdir, ordered RootFS diff IDs, and canonical frontend file digest. Docker stores may expose a config digest or an OCI manifest digest. Accept a differing OCI identity only where the archive contains that exact manifest with matching config and ordered layer descriptors; reject unexplained loaded ID mismatches rather than treating layer counts as proof. The tool checks archive metadata and local readback, not each uncompressed layer's bytes independently. It never loads, runs or extracts the image itself. No claim that user-supplied inspect JSON is independently authenticated. No activation path.

Rehearsal on the existing ARM64 CI job: save the actual built image, create a disposable stopped container, copy its static frontend files, calculate an independent digest with GNU SHA-256 tools, capture only selected image inspect fields, and run the component verifier. Clean up the temporary container and files. Upload remains restricted to the previously approved exact-main dispatch and legacy preview branch; normal PRs do not upload. The CI result proves the archive matches the build-side readback, not a separately loaded Oracle image. No additional cloud runner or external dependency. Fresh combined CI required; unsupported Docker archive formats or real image-ID variation must fail closed and be resolved using actual evidence.

Local operator sequence after verified original GitHub ZIP and manifest: use a disposable authorized local Docker environment to load the verified archive (never on Oracle for this test). Capture the selected fields using the format in [CI rehearsal](../../scripts/deployment/rehearse-component-readback.sh), copy frontend files from a stopped container, and run:

```sh
pnpm deploy:verify-components --manifest <manifest.json> --archive <mudra-preview.tar.gz> --inspect-json <inspect.json> --frontend-dir <copied-web-directory>
```

Frontend digest convention: regular files sorted by UTF-8 path bytes, relative paths with `./` prefix, SHA-256 lines in GNU checksum format, hash the resulting lines. Reject symlinks, hardlinks, unsafe names and oversized input. Verify the old release digest convention before comparing against historical evidence. The 2 GiB compressed archive, 8 GiB declared tar payload, 256 MiB static frontend and 4096-file bounds are local tool safeguards, not approved product or host capacity limits. Final results explicitly deny activation. Next: actual artifact dispatch after integration, original ZIP verification, authorized local load/copy evidence, and sanitized live Oracle inventory before any isolated transfer/rollback rehearsal. No migrations or new public routes.

### Isolated transfer and rollback rehearsal

`scripts/deployment/isolated_rehearsal.py` receives bounded stdin into an owner-only disposable directory. It serializes concurrent operations, checks capacity, length and SHA-256, and publishes the checked artifact by atomic rename. A short, oversized or changed stream leaves no final artifact. A stale lock file does not block progress after the owning process exits. `rehearse-transfer-ssh.sh` exercises this protocol over loopback to a disposable Linux Docker container with a forced receiver command, fresh fixture keys, strict host-key verification, and an external receiver hash check. The fixture image requires OpenSSH, Python 3 and a disposable `rehearsal` account. The harness uses only an existing local Docker context and removes the fixture container at exit. Do not use the Oracle identity or an Oracle destination with this harness.

The rollback fixture pairs both component identities, checks the existing active record against the expected previous release, requires unchanged API and route digests and refuses migrations. It restores the exact previous pointer after a failed startup check and separately checks prior readiness. The filesystem pointer models the service handoff in a private test directory. Verification of boot ordering, staged apply against systemd, deployed schema compatibility and recovery from an abrupt host crash remains outside this rehearsal. There is no public activation command.

### Durable combined activation model — 2026-12-15 IST

PR #80 merged at `df7acae6ada9d7627867d18caaed91db1b76a272` after [engineering CI](https://github.com/gouthammanigonda/mudra/actions/runs/49589577616) and [authentication rehearsal](https://github.com/gouthammanigonda/mudra/actions/runs/49589577180) passed. Exact-main artifact and isolated SSH/pointer rehearsal are recorded in project status; no Oracle transfer or activation. PR #81 synchronizes the tooling into develop.

The next isolated candidate adds `scripts/deployment/durable_activation.py`. Persist a private activation intent containing the previous exact pointer bytes and both compatible identities **before** switching. Atomically replace and fsync file and directory entries under the existing lock. Verify prior readiness before switching, candidate readiness before clearing intent. On failure or interrupted process, restore prior bytes and verify prior readiness before removing intent. A failed recovery leaves the journal and blocks subsequent activation. Unknown current identity, malformed intent, migration/contract mismatch and stale active record refuse to proceed. An interruption after candidate readiness but before intent removal conservatively restores the prior release. An interruption after intent removal preserves the committed candidate; no claim of uninterrupted availability.

The new tests include an actual spawned subprocess exiting immediately after the candidate pointer switch, then recovery in the parent with a newly acquired lock. Additional tests cover success, ordinary failure, failed recovery retry, unknown active record, incompatible/unready prior, and corrupt intent. These are filesystem fixtures, not a systemd or host crash proof. The current switch model uses a single atomic pointer, not independent live service actions. It cannot establish Oracle container recreation, guard or service ordering. It deliberately has no public CLI/apply path. Do not treat fixture JSON or callbacks as release authorization.

Next operator batch: obtain the sanitized effective API unit/launch definition and active container identity, exact private env-file/mount paths (never values), Nginx and guard configuration identities, and migration-ledger compatibility using the existing authorized host access. Implement a narrowly scoped real service adapter and stage it in a disposable Linux systemd environment. Test recovery at stop, recreate, static-file switch, start, readiness, and restart/recovery boundaries, with the prior service retained and no migration. No live Oracle mutation or public release before exact approval and COST-01. Only after this passes wire the combined command and consider component-only paths.

### Disposable systemd restart and recovery candidate — 2026-12-15 IST

Durable activation PR #82 merged at `fb772fc7a05bda1d7a1d69081e187ecd929131a6`; [engineering CI](https://github.com/gouthammanigonda/mudra/actions/runs/49599835472) and [authentication rehearsal](https://github.com/gouthammanigonda/mudra/actions/runs/49599835407) passed. This follow-up exercises actual systemd process lifecycle on the existing disposable GitHub-hosted Linux VM, not Oracle. The fixture installs one uniquely named runtime-only unit, with nonroot synthetic Python worker, private network, bounded memory/tasks, no secrets and private fixture files. It checks readiness against the real MainPID and both selected component identities, refuses stale readiness, injects failed process startup, exits the orchestration subprocess while the candidate service is running, restores the exact prior pointer and restarts the prior service, and tests forward/reverse activation. Cleanup removes only the generated unit and fixture files. The CI check is pending; no new runner or production dependency.

This is service-lifecycle rehearsal, not a production adapter: it does not recreate the real Docker container, switch Nginx static files independently, alter the ingress guard, read a live DB ledger, or handle host power failure. The effective launch definition and compatible actual host activation procedure must be supplied through existing authorized local/SSH access before implementing the real combined command. No new public deployment is authorized. Do not use this fixture on Oracle or a self-hosted runner.

### Oracle combined adapter and operator command — 2026-12-15 IST

`scripts/deployment/oracle_service.py` implements the Oracle auth preview topology. It pins reviewed unit and guard file digests, the effective guard, public route digest, the private runtime inputs and the six existing identity ledger entries. It reads only selected container metadata and compares the private env file to the live container in memory. Candidate creation uses an already verified immutable ARM64 image, the existing container restrictions, env-file path and read-only CA bind. It does not build on the host, recreate credentials, run a migration or change network rules.

The combined switch retains a stopped prior container and the prior static directory. It stops both BindsTo Nginx services before the API, renames the container and static slots separately under a lock, starts API before both proxies, then checks the guarded private readiness and same-origin HTTPS session bootstrap. A durable intent exists before the first service stop. Recovery recognizes only the three allowed slot states, restores both previous identities, and clears intent only after readiness and the read-only ledger check. Unresolved readiness, unexpected slot state or host drift blocks activation. A successful switch retains the prior slots, so another switch needs a separate reviewed disposition. There is no automatic boot recovery unit.

Operator commands for this review candidate:

```sh
pnpm deploy:all inventory --identity-file /absolute/path/to/existing/private-key
pnpm deploy:all prepare --revision <sha> --manifest <manifest.json> --approval <local-record.json> --artifact-dir <extracted-dir> --zip <original.zip> --artifact-id <id> --inspect-json <inspect.json> --frontend-dir <copied-web-dir>
pnpm deploy:all rehearse
```

`prepare` combines local planner, authenticated GitHub ZIP provenance and component checks on the same manifest and archive. Its result denies activation. `inventory` only reads pinned SSH host state. `rehearse --systemd` is limited to the existing disposable GitHub-hosted Linux CI runner and uses actual Docker names, filesystem renames and synthetic BindsTo systemd units without a public listener or database. No remote apply entry point is exposed in this candidate. A future operator apply path must bind independently confirmed exact release authority to fresh artifact evidence, a compatible host and a rollback plan. A local approval JSON alone is insufficient.

The Oracle adapter initially detected `NeedDaemonReload=yes` for the API, both Nginx units and guard. The owner [approved reconciliation only](https://github.com/gouthammanigonda/mudra/pull/86#issuecomment-7745574517). The 2026-12-16 IST maintenance cleared all four flags without restarting a service. The read-only migration ledger from the prior adapter review contains `0001` through `0006`. See [maintenance evidence](../04-planning/PROJECT_STATUS.md#dep-auto-oracle-systemd-reconciliation--2026-12-16-ist).

Next preparation uses the original ZIP from the [first-attempt exact-main export for `f3d7e26`](https://github.com/gouthammanigonda/mudra/actions/runs/49621331236). Verify the GitHub artifact and local loaded components before forming the release manifest. Bind the active rollback image and canonical frontend digest, the unchanged API and ingress digests, and `migrationPlan: none`. Keep preparation read-only on Oracle. The local planner's approval-shaped input remains a consistency check. Live apply still needs an independently verified exact owner approval, fresh host and COST-01 evidence, and an operator entry point that enforces those checks. The systemd maintenance approval does not authorize an application switch.

### Exact release authorization candidate — 2026-12-16 IST

Owner agreed to proceed with owner-confirmed exact-release authorization (2026-12-15 19:26:46 UTC, conversation). This is isolated implementation, **not** approval of a public release or key enrollment. Main `63418e2a129d4829d5ce990d8763572ad157e24c` includes the approved maintenance evidence from PR #90. Both main push checks passed. No new application release is necessary simply to exercise preparation.

A GitHub comment or locally generated JSON cannot distinguish an owner action from an assistant using the same GitHub account. Recommend an independently owner-controlled Ed25519 signing key, separate from existing host/CI credentials, pinned by a protected reviewed change. The owner must retain exclusive control of its private key; no key generation, secret sharing, new credential grant or enrollment is performed by this candidate. The trusted public key constant is deliberately unset; the operator CLI accepts no replacement key. Enrollment and revocation policy need exact owner review before real use. If the key is unavailable, fail closed rather than fall back to a comment or interactive agent confirmation.

`deploy:all authorize` repeats the combined preparation checks and verifies OpenSSH detached signatures in the fixed namespace `mudra-public-release-v1` and principal `mudra-release-owner`. The exact signed JSON v1 binds repository, target origin, public-combined scope, release ID, full source revision, manifest digest (including rollback identities, API/route digests and no-migration plan), archive digest, GitHub artifact/run IDs, host and cost evidence byte digests, approval time and expiration (maximum 24 hours; artifact must also remain unexpired). Duplicate/unknown fields, wrong scope, signer, signature, mismatch, expired/future approval, or changed evidence refuse. No new dependencies beyond existing OpenSSH. Nine synthetic tests use disposable fixture keys and real signature verification; CI pending. All successful outputs still report `activationAllowed: false`. A verified signature establishes the pinned key signed exact bytes, not the truth/freshness of the supplied host/cost evidence or release-gate eligibility. The local planner's existing approval-shaped JSON remains an input consistency check only.

Before real apply: owner-approved trust anchor enrollment, independent host/COST-01 verification, fresh artifact/CI checks, durable one-time approval consumption and revocation policy under the remote activation lock, verified operator/remote code identity and transfer, release-specific smoke and compatible rollback. No production apply path is exposed. The authorization signature cannot be used as an SSH login key grant. Do not store private keys or evidence containing secrets in Git.


### Isolated authorization receipt — 2026-12-16 IST

PR #99 source candidate `89efbff3079af313637bd8c0d04f4c04c33f73f5` passed [engineering foundation](https://github.com/gouthammanigonda/mudra/actions/runs/49643768313) and [authentication rehearsal](https://github.com/gouthammanigonda/mudra/actions/runs/49643768263). The fixture-only receipt uses the existing nonblocking filesystem lock, exclusive file creation and file/directory fsync. Existing partial receipts deny replay. The six test methods cover one-time consumption, concurrent processes, partial receipts, symlinks, invalid/expired inputs and non-fixture roots. This is not an actual signature-to-activation authority boundary: the fixture accepts a synthetic verification result. Production lock integration, fresh signature/time verification under that lock, revocation, real interruption rehearsal and host durability remain pending. No trust anchor enrollment, live apply, credential change or public release authorized. Fresh combined CI required after documentation reconciliation.


### DEP-AUTO owner signing trust policy v0.1 — APPROVED

CD-01 isolated receipt and real fixture signature integration merged via PR #99 at `09f63317250404ed8874f87ea6564e2a9ace778a`. Exact source `401cd0f69a924b9580ab2b0e39fab8e4d34bb252` passed [foundation](https://github.com/gouthammanigonda/mudra/actions/runs/49646832147) and [authentication rehearsal](https://github.com/gouthammanigonda/mudra/actions/runs/49646832181). The abrupt subprocess exit test covers post-persistence replay, not power failure. The fixture-only code does not authorize production.

Owner-approved decisions (DA-01–06 continuation):
- KEY-01: one dedicated passphrase-protected Ed25519 signing key generated and retained exclusively on the owner's device. Only the public key and fingerprint may enter the repository via an exact reviewed protected PR. Never reuse the SSH login key, share private bytes, or give CI signing access.
- KEY-02: one pinned public key at a time; no runtime override. Enrollment is a separate owner-approved revision; verify the fingerprint independently with the owner and verify a disposable challenge before accepting release signatures.
- KEY-03: revoke by disabling the trusted anchor through a protected reviewed change and disabling live apply until the exact updated remote verifier is independently read back. Rotation replaces the old key; previously signed approvals are invalid under the new anchor. Do not remove consumed receipts.
- KEY-04: production admission must check current trusted verifier identity, signature, evidence freshness, approval expiry and durable one-time receipt under the same activation lock before mutation. Stale or unverifiable trust state fails closed. Recovery of an interrupted already-authorized switch is a separate constrained operation, never a fresh activation.

Alternatives: GitHub comments or shared CI secrets cannot establish independent owner authority; multiple simultaneous signers add unnecessary management complexity. The proposed policy introduces no paid resource or new service. Exact trust distribution and emergency disable enforcement require further implementation and verification before live apply. No actual key enrollment, public deployment or release approval is granted by this policy.

Owner explicitly approved KEY-01–04 in trust policy v0.1 at exact proposal `d39aa0f427ca988c851220dd646c620543887c9d` on 2026-12-16 IST (2026-12-15 21:22:38 UTC, conversation). Implementation may proceed within the approved scope; actual trust anchor enrollment requires separate exact-revision approval. The anchor remains disabled.

### CD-03–10 protected deployment checkpoint

- **CD-03:** `pnpm deploy:all verify-tools --revision <current-main-sha> --identity-file <existing-ssh-key-path>` derives the fixed bundle digests from exact GitHub blobs. The pinned SSH readback probe checks root ownership and write permissions for the full path to `/opt/mudra/deployment/tools`, requires exact files, and imports no modules from that directory. It compares the returned digest map locally and checks that main has not advanced. Installation on Oracle remains a separate review item. The disposable execution probe runs Python in isolated mode from a private snapshot of the verified bytes. Production execution from an independently verified protected snapshot remains gated.
- **CD-04–07:** `pnpm deploy:all rehearse-pipeline` runs disposable fixtures through real detached signature verification, expiring host/cost fixture claims, under-lock anchor rechecks, bounded transfer and digest checks, durable receipt consumption and the existing paired activation/rollback state machine. A short transfer leaves no published archive. A completed transfer can be reused only after size and digest readback. Failed candidate readiness preserves the receipt and restores the previous pair. The combined fixtures substitute trusted GitHub/host evidence and service operations. Previous real SSH and systemd/Docker rehearsals remain separate evidence. The new command does not invoke a production service adapter.
- **CD-08:** The REL-AUTH-01 follow-up is due from 19:20 IST on 16 December and must cover posted usage after the release window. Attach sanitized account evidence covering free allowance, actual usage and charges. A budget or a local assertion cannot establish zero cost. Hold public apply on missing or ineligible evidence.
- **CD-09:** After review and integration, identify exact current main, completed applicable CI and the original unexpired ARM64 artifact. Pin an independently verified installed remote bundle and record the active rollback identities, unchanged API/route digests, no migrations, current Oracle preflight and posted COST-01 evidence. The owner separately approves enrollment and signs the exact release record locally with the dedicated key. The protected command must recheck current trust, evidence and expiration under the activation lock, persist the receipt, and run the focused release smoke or compatible rollback. Never retry a consumed approval or use a GitHub comment as signing authority. Until production staging and the protected entry point are proven, operator application remains unavailable.

After verifying those records, `pnpm --silent deploy:all signing-request` accepts the normal combined preparation inputs plus `--host-evidence`, `--cost-evidence`, `--release-id`, `--approved-at` and `--expires-at`. Redirect its stdout to a private file to preserve the exact unsigned bytes. Review the record, then use the owner's device for the separate signing operation. Preparing these bytes neither attests the host/cost claims nor enrolls or accesses a key. After enrollment, the existing `authorize` command verifies the detached signature and still denies activation.
- **CD-10:** Integrate the deployment candidate through protected `main` review, then synchronize `main` into `develop` through a protected PR. Keep application work on `develop`. No production key enrollment, upload, service change or permanent-branch bypass is part of this batch.
