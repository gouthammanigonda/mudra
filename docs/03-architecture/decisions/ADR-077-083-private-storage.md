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

<a id="adr-083"></a>
## ADR-083 — STOR-07 — Storage and privacy verification

Require negative tests, recovery fixtures and provider checks. Record actual results before release.
