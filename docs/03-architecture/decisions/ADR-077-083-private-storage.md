# Private storage and data protection decisions

[Design system](../../../design-reference/design-system.html) · [26 screens](../../../design-reference/index.html)

The product owner approved [DOC-023 v0.1](../security/PRIVATE_STORAGE.md) at `544baa32ee747409f34fd1533f1c9ec363af8214` on 2026-12-06 IST without changes. Each decision is v0.1, approved for design only, with no supersession. The corresponding STOR section supplies rationale, trade-offs and remaining checks. No provider purchase, migration or implementation authorized.

<a id="adr-077"></a>
## ADR-077 — STOR-01 — Private object storage and provider evaluation

Use private S3-compatible storage with separate environment credentials and opaque keys. R2 remains conditional on provider review.

<a id="adr-078"></a>
## ADR-078 — STOR-02 — Authorized proxy delivery

Reauthorize each stream and range through the API. Previously delivered bytes cannot be revoked.

<a id="adr-079"></a>
## ADR-079 — STOR-03 — Bounded PDF and mark ingestion

Enforce upload quotas and isolate parsing. Verify PDF fidelity and mark bounds with synthetic fixtures.

<a id="adr-080"></a>
## ADR-080 — STOR-04 — Encrypted notification secrets

Use restricted encrypted notification_secret records for retryable mail. Reconcile the 25-table baseline before migration.

<a id="adr-081"></a>
## ADR-081 — STOR-05 — Consent and AI data minimization

Require owner initiation and consent for external processing. Validate suggestions against the current draft revision.

<a id="adr-082"></a>
## ADR-082 — STOR-06 — Fenced deletion and backup recovery

Fence access before deletion, protect shared references and replay purges before restored service resumes.

[BFR-02-SETTLE v0.1](../../04-planning/API_EXECUTION_PLAN.md#bfr-02-settle-development-approval) applies this decision to development-only cleanup retries. Worker absence evidence cannot authorize identity completion or live deletion.

<a id="adr-083"></a>
## ADR-083 — STOR-07 — Storage and privacy verification

Require negative tests, recovery fixtures and provider checks. Record actual results before release.

<!-- mudra-graph
[
  {
    "id": "ADR-077",
    "type": "decision",
    "title": "Private object storage and provider evaluation",
    "anchor": "adr-077",
    "edges": [
      {
        "to": "DOC-023",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-078",
    "type": "decision",
    "title": "Authorized proxy delivery",
    "anchor": "adr-078",
    "edges": [
      {
        "to": "DOC-023",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-079",
    "type": "decision",
    "title": "Bounded PDF and mark ingestion",
    "anchor": "adr-079",
    "edges": [
      {
        "to": "DOC-023",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-080",
    "type": "decision",
    "title": "Encrypted notification secrets",
    "anchor": "adr-080",
    "edges": [
      {
        "to": "DOC-023",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-081",
    "type": "decision",
    "title": "Consent and AI data minimization",
    "anchor": "adr-081",
    "edges": [
      {
        "to": "DOC-023",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-082",
    "type": "decision",
    "title": "Fenced deletion and backup recovery",
    "anchor": "adr-082",
    "edges": [
      {
        "to": "DOC-023",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-083",
    "type": "decision",
    "title": "Storage and privacy verification",
    "anchor": "adr-083",
    "edges": [
      {
        "to": "DOC-023",
        "type": "relates_to"
      }
    ]
  }
]
-->

## STOR-SDK-01 v0.1 — approved conditional implementation

Owner explicitly approved STOR-SDK-01 v0.1 on 2026-12-16 IST (14:43:22 UTC, conversation), exactly at `35e13e4076975452726bb91a65a73d089220b12f`. Authorizes pinned `@aws-sdk/client-s3` 3.1191.0 in the server workspace and development adapter verification only. Conditional create-once, known-length streams, independent stored-byte SHA-256, safe uncertainty/cancellation and all existing provider, security, shared authority and release conditions remain binding. No R2 provisioning, production activation, exact operational budget, public API/schema change or paid resource approved.
