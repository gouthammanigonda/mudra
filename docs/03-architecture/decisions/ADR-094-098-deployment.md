# Deployment decisions

Owner explicitly approved zero recurring cost on 2026-12-06 IST. Other design directions recorded under delegated authority, conditional on feasibility; no provider purchase or G3 approval. [DOC-027](../DEPLOYMENT_STRATEGY.md).

<a id="adr-094"></a>
## ADR-094 — DEP-01

Zero recurring cost boundary. See DOC-027 for alternatives, trade-offs and verification. Status: owner-approved budget.

<a id="adr-095"></a>
## ADR-095 — DEP-02

Free persistent compute and private storage topology. See DOC-027 for alternatives, trade-offs and verification. Status: delegated conditional direction.

<a id="adr-096"></a>
## ADR-096 — DEP-03

Free email and local-first AI. See DOC-027 for alternatives, trade-offs and verification. Status: delegated conditional direction.

<a id="adr-097"></a>
## ADR-097 — DEP-04

Isolated environments and controlled CI/CD. See DOC-027 for alternatives, trade-offs and verification. Status: delegated conditional direction.

<a id="adr-098"></a>
## ADR-098 — DEP-05

Backup, purge recovery and rollback. See DOC-027 for alternatives, trade-offs and verification. Status: delegated conditional direction.

G3-02, owner-approved 2026-12-06 IST: ADR-095/096/098 conditional direction refined by [DOC-027 v0.2](../DEPLOYMENT_STRATEGY.md#g3-02). Oracle Always Free, DuckDNS/ACME, Brevo evaluation, independent recovery and zero-cost checks. No provider switch or deployment approved.


### ADR-095/097 supplement — CFG-01–10 (owner-approved direction, 2026-12-11 IST)
[Runtime product configuration direction](../DEPLOYMENT_STRATEGY.md#runtime-product-limits): persistent runtime product quotas, default JSON, scoped operator APIs, versioned audit and bounded caching; detailed contracts and safety ceilings pending. Existing deployment and recovery decisions unchanged.


### ADR-095/097/098 supplement — MICRO-01–07 (2026-12-11 IST)
[Micro resource and portability direction](../DEPLOYMENT_STRATEGY.md#micro-resource-portability): owner-approved FE direction, delegated BE resource tuning, prebuilt images, replaceable compute and measured capacity/recovery. No provider or release approval, no weakened security or numeric product-limit amendment.

### ADR-095/097 supplement — CFG-R01–05 and CR-003 Option A (2026-12-11 IST)
Owner explicitly approved DOC-029 v0.1 CFG-R01–05 and CR-003 v0.1 Option A on 2026-12-11 IST (06:31:05 UTC, conversation), against exact proposal commit `b2753ee00a0fbfc7d0606d0903632e008a6f0d46`. Authorizes isolated local backend prototype with disposable MySQL and synthetic identities only. Executable changes must remain outside main and staging until WP-0402 acceptance and WP-0403 entry. AUTH-T20 hosted proxy/log evidence, F-01/F-02 and applicable F-03 remain binding. No public mount, paid provisioning, numeric product-limit changes or deployment approval.
[Exact approved runtime configuration contract](../RUNTIME_CONFIGURATION.md). Existing architecture and resource constraints preserved.

<!-- mudra-graph
[
  {
    "id": "ADR-094",
    "type": "decision",
    "title": "Zero recurring cost boundary",
    "anchor": "adr-094",
    "edges": [
      {
        "to": "DOC-027",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-095",
    "type": "decision",
    "title": "Free persistent compute and private storage topology",
    "anchor": "adr-095",
    "edges": [
      {
        "to": "DOC-027",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-096",
    "type": "decision",
    "title": "Free email and local-first AI",
    "anchor": "adr-096",
    "edges": [
      {
        "to": "DOC-027",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-097",
    "type": "decision",
    "title": "Isolated environments and controlled CI/CD",
    "anchor": "adr-097",
    "edges": [
      {
        "to": "DOC-027",
        "type": "relates_to"
      },
      {
        "to": "WP-0601",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-098",
    "type": "decision",
    "title": "Backup, purge recovery and rollback",
    "anchor": "adr-098",
    "edges": [
      {
        "to": "DOC-027",
        "type": "relates_to"
      }
    ]
  }
]
-->

### ADR-097/098 implementation checkpoint — protected deployment

The [DEP-AUTO checkpoint](../DEPLOYMENT_STRATEGY.md#cd-0310-protected-deployment-checkpoint) records the protected readback and isolated signed transfer and rollback rehearsal under the approved KEY-01–04 trust policy. Production enrollment, verified remote execution, current cost evidence and exact live release authorization remain separate. Existing backup and rollback compatibility requirements still apply.

### ADR-095/097/098 supplement — approved DB-TLS-01–06 (2026-12-11 IST)
[DOC-027 staging integration supplement v0.1](../DEPLOYMENT_STRATEGY.md#db-tls-batch), owner approval at checkpoint 2f06cdb. Verified private TLS, separate accounts, managed-version compatibility candidate, bounded resource/log/recovery preparation. No public release approval, security waiver, baseline upgrade or work-package transition.

### ADR-094/095 supplement — COST-01 v0.1 owner-approved conditional direction (2026-12-15 IST)

[DOC-027 COST-01](../DEPLOYMENT_STRATEGY.md#cost-01) records the existing PAYG tenancy,
the continued INR 0 boundary and the approved limited amendment to G3-02. Owner explicitly approved finalization of the homepage, privacy policy and terms, COST-01, and publication of the information-only pages on 2026-12-15 IST (2026-12-14 21:52:20 UTC, conversation), against PR #56 review head `806226704a64853792a968ea67ec339fa9b9ff48`. Existing PAYG use is conditional on verified free eligibility and aggregate usage; the budget alert is not a cap. No paid use or release/security waiver. The approved budget and other architecture decisions remain in effect.


### ADR-097/098 implementation acceptance checkpoint — 2026-12-15 IST

Owner explicitly approved F-01 (private identity scope), F-02 (frontend contract and visual/accessibility parity), and WP-0402 closure on 2026-12-15 IST (08:50:52 UTC) at exact review revision `cd2f47bb922d8695568dcbe2b619193b4c4a1890`. [PR #57 approval](https://github.com/gouthammanigonda/mudra/pull/57#issuecomment-7729137767) and [merge into main](https://github.com/gouthammanigonda/mudra/commit/21abc6892660aba1a0cacb95985001110f52be2c) verified. Exact review CI: [foundation](https://github.com/gouthammanigonda/mudra/actions/runs/49496698978), [frontend](https://github.com/gouthammanigonda/mudra/actions/runs/49496699003), [private image](https://github.com/gouthammanigonda/mudra/actions/runs/49496699048), [preview rehearsal](https://github.com/gouthammanigonda/mudra/actions/runs/49496698982) all passed. Owner-operated private AUTH-T20, controlled rotation and credential readback retained; public log reopen regression passed in isolation. Prior six-screen visual disposition and VoiceOver remain owner-reported at recorded scope. Historical private log gap unrecoverable; no independent SSH, timer-scheduling or full workload proof.

REL-AUTH-01 remains proposed and unapproved. Before public application activation, resolve downstream collector/retention, effective staged proxy and artifact parity, missing hosted Resend application delivery delta, spam placement, manual deletion/retention and COST-01 free-usage disposition, staged rollback and release-path checks. Public listener remains information-only based on last evidence. No credential cleanup, paid provisioning, F-03 waiver, security exception or further feature scope approved. Conditional G3 remains unchanged. WP-0403 configuration foundation is next; reconcile approved CFG-R01–05/CR-003 review and isolated prototype PRs #47–48 against current main before integration, then implement under existing entry requirements. No document feature implementation or entry acceptance claimed.

### WP-0403 owner-approved entry — 2026-12-15 IST

Owner explicitly approved WP-0403 entry on 2026-12-15 IST (14:13:10 UTC, conversation), against exact main `eb32dad855d60b88ade3e70cc609e365c340a6b0`, under existing DOC-029 v0.1 CFG-R01–05 and CR-003 Option A, authorizing controlled configuration integration and frontend implementation while preserving all mandatory checks.

ADR-095/097 and DOC-029 unchanged. Controlled integration only, no public activation or security waiver.
