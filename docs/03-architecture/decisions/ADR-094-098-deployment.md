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
