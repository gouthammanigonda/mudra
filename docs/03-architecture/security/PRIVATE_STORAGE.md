# Mudra — Private Storage and Data Protection

> Canonical visuals: [Design system](../../../design-reference/design-system.html) · [26 screens](../../../design-reference/index.html).
- ID: DOC-023
- Revision: v0.1
- Work package: WP-0303 Batch 03
- Approval: Approved by product owner, 2026-12-06 IST, STOR-01–07 at `544baa32ee747409f34fd1533f1c9ec363af8214`
- Execution: Done (design only, verification pending)
- Accountable: Product owner
- Updated: 2026-12-06 IST
- Governing: [Business rules](../../01-product/BUSINESS_RULES.md), [PRD](../../01-product/PRD.md), [Backend](../BACKEND_ARCHITECTURE.md), [Physical schema](../database/PHYSICAL_SCHEMA.md), [Consistency](../database/CONSISTENCY_CONTRACTS.md), [API](../API_CONTRACTS.md), [Identity](IDENTITY_AND_SESSIONS.md), [Authorization](DOCUMENT_AUTHORIZATION.md).

## STOR-01 — Storage boundary and provider
Private S3-compatible bucket via AWS SDK v3 adapter; Cloudflare R2 remains preferred candidate subject to current pricing, region/jurisdiction, encryption, deletion, credential scope, API compatibility and deployment review in WP-0304. No public bucket, r2.dev endpoint, public custom domain, browser storage credentials or permanent public URL. Separate production/staging/dev buckets and credentials; least privilege API read/stage, worker process read/stage/finalize and cleanup deletion role where supported; verify actual provider permission granularity, do not assume key-prefix restrictions. Use unique opaque object keys e.g. v1/original/{objectUuid}, v1/mark/{objectUuid}, v1/final/{objectUuid}; no email, name, filename, token or document title. Metadata in MySQL; object bytes never in DB except restricted encrypted token payloads. TLS in transit, provider encryption at rest and encrypted database/backups required; no claim of end-to-end encryption. Server can read files for rendering/finalization. No cross-account content dedup; independent duplicate references within authorized owner workflow only. SHA-256 checksums verified from bytes, not ETag assumption. Provider review and actual provisioning deferred.

## STOR-02 — Authorized delivery
Prefer application-proxied streams over presigned browser URLs because current authorization and revocation must be evaluated for every new request. Browser requests opaque document/file/page/mark IDs; API resolves actor/context then policy then verified object metadata, never arbitrary object key supplied by client. Owner original, recipient original rendering, own applied image mark, completed final download are distinct authorization projections; final-only grant cannot read originals or marks. Stream with bounded memory, backpressure, cancellation and resource ceilings; support single byte range if needed by tested PDF.js transport, correct 206/416, validate range and total length, cap concurrent requests and timeouts; no multipart-range requirement. Private,no-store, nosniff, no-referrer; controlled Content-Type and sanitized Content-Disposition, no user-controlled headers; avoid shared CDN caching/service-worker persistence. Protected PDF rendering may transmit original bytes to authorized browser, cannot prevent extraction/screenshots. Page-resource format and whole-file range alternative need feasibility and API reconciliation; no pre-completion download action/endpoint. New requests denied immediately after revocation commit; already delivered bytes cannot be recalled, in-flight streams best-effort abort with bounded duration. No bearer in ordinary URLs; fragment bootstrap pending compatibility. Clear object URLs/canvases and query caches on logout/context change. Test range authorization on every request and filename header injection.

## STOR-03 — Safe PDF and mark ingestion
Reserve owner/document quota in MySQL before staging; 25,000,000 total bytes, 10 PDFs, 50 pages, 10 recipients; first valid acceptance creates draft. Enforce streaming byte count regardless of client metadata; limit multipart parts, request duration and concurrent reservations. File extension/MIME alone insufficient; verify signature and independent parser, page tree, effective boxes, encryption and supported geometry; reject malformed, password-protected, active JavaScript/actions, embedded executable/attachment content or unsafe external references under conservative supported-PDF policy. Existing forms/annotations and benign content preservation need fixture review; do not silently strip content or claim sanitizer. Isolate untrusted parsing/rendering in bounded process/container without network, least privilege temporary directory, memory/CPU/time caps; library patches and vulnerability review; evaluate malware scanner as defense in depth, not proof safe. PDF.js browser configuration disables scripting/external actions and unnecessary eval where supported; CSP compatibility tested. Worker finalizer separately validates generated output and original visible content, checksum and geometry. No unsafe input accepted based on a magic-byte check alone.
Marks PNG/JPEG only, max 2,000,000 bytes; proposed decoded maximum 2048x2048 and 4,194,304 pixels, reject malformed/blank/unsupported and animated inputs, decode in bounded process, re-encode to canonical PNG or JPEG with metadata removed, preserve appearance/transparency and orientation; test color/EXIF fidelity. Typed marks store curated font, text and ink; proposed max 120 Unicode code points for signature/initial text (review legibility and product scope), no arbitrary font or SVG input. Drawn marks converted to validated raster, black/blue only for typed/drawn. No unconfirmed reusable library. Applied marks immutable, scoped to recipient/request/type, own preview route only while authorized; staged unreferenced marks cleaned; no external AI access to marks. Proposed bounds require approval and fixture tests.

## STOR-04 — Secrets and sensitive database records
Opaque invitation and session digests as approved. Raw invitation needed only for durable email delivery: propose separate restricted notification_secret record keyed to notification/grant, AES-256-GCM authenticated encryption with fresh unique 96-bit nonce, key version and AAD binding notification/grant/purpose/generation; use vetted Node crypto or managed envelope encryption, no homemade algorithm. Key stored outside DB, separate from Better Auth secret, HMAC and storage credentials; key rotation retains old decrypt key only while legitimate ciphertext pending, documented recovery and rotation tests. API encrypts within activation/resend/publication transaction; worker decrypts only current eligible grant for send; provider accepted/terminal outcome or grant invalidation deletes encrypted payload, uncertain delivery keeps bounded retry window (proposed max 24h or grant expiry, whichever earlier); no blind retry beyond provider idempotency window. Never raw token in job metadata, logs, activity, exception, webhook or owner DTO. Resend provider receives token necessarily; disable link tracking where supported, review provider retention and region. Account verification/reset library delivery hooks must meet same secret constraints or explicitly documented safe alternative. Proposed additional table means previous 25 count becomes at least 26 if approved and reconciled; exact DDL, grants, rate-limit records and key storage pending Batch 04. DB and backups encrypted; field-level encryption of sensitive signing values/mark text candidate for threat-model review, not silently adopted; limit SQL access and redact logs. No legal nonrepudiation claim.

## STOR-05 — AI privacy and provider boundaries
Explicit owner scan only selected draft PDFs, deterministic local text/layout extraction first. External provider only after consent describing data, destination, purpose, retention and costs; synthetic fixtures only for evaluation/public demo. Prefer minimal page geometry/text fragments with identifiers removed; if raw page image required, disclose and obtain explicit consent before sending, never send recipient details, signing values, marks, credentials or final artifacts. No automatic scan, no training/retention assurance absent verified provider terms and configuration. Treat all provider text as untrusted data; strict candidate schema, validate page/type/rectangle, no tool execution, no instructions from document text, no recipient assignment or automatic application. Revision-scoped run, reject stale results, cancel best effort and discard response after cancellation; no persist raw provider document copies. Candidate provider comparison, actual cost caps, contractual data handling and accuracy on representative synthetic fixtures before G3; no vendor selected or call made.

## STOR-06 — Retention and deletion
Preserve approved draft 30-day inactivity, terminal/failed 90 days, failure notice seven days prior; archive doesn't extend retention. Owner draft delete and automatic purge first establish durable fence and deny access, revoke grants and sessions, stop/reject obsolete jobs and suppress pending emails; ordered bounded cleanup with durable progress. Keep object reference metadata until no live references across duplicate files, marks, reservations, attempts and final artifacts. Object lock and DELETING state prevent new references; physical delete outside transaction, retry/verify absence, then metadata cleanup; never remove retained duplicate bytes. Unique attempt keys and reconciliation after crashes; candidate staging expiration 24h after abandonment, active reservations/leases protected, sweep at least hourly subject to load; do not delete in-progress work. No indefinite orphan records; periodic reconciliation between object inventory and DB using bounded pages. Backup retention candidate maximum 30 days encrypted rolling backups, restore isolated and replay durable purge ledger before service exposure; exact provider deletion/versioning/backup capability and ledger design pending WP-0304, no instant physical erasure guarantee. Account deletion UI not approved; define operator procedure respecting document ownership, recipients and retention before G3, no broad cascade. Provider mail/AI retention separate, disclose limitations. Public demo synthetic content only, clear warnings and resource quotas; no real confidential documents.

## STOR-07 — Verification and remaining decisions
Required fixtures: spoofed file types, oversized and concurrent uploads, malformed/encrypted/active PDFs, decompression/resource exhaustion, mixed boxes/rotations/forms/annotations, mark metadata/blank/oversized/transparent images, authorization on every stream/range and cross-document ID, revocation while streaming, no cache leakage, ciphertext tampering/AAD/key rotation, worker retry and obsolete grant, AI consent/stale/cancellation/prompt injection, shared object purge races, crash after deletion, backup restore and purge replay. Test actual provider API and independent PDF parser/render; validate cost/region/credential scopes and encryption claims from current provider documentation before selection. No PDF feasibility, provider provisioning, malware scan, crypto implementation, runtime tests or standards compliance claim here. Next Batch 04 threat model, per-operation security matrix, schema/OpenAPI reconciliation and review; WP-0304 deployment/testing and G3 still pending.

## Approved decision scope

The owner approved all seven decisions as written, including the proposed bounds and notification_secret design. Conditional evaluations remain open. See [ADR-077–083](../decisions/ADR-077-083-private-storage.md).

### Original request
STOR-01 private S3-compatible storage and conditional R2 candidate; STOR-02 authorized proxy streaming and no-store; STOR-03 bounded PDF/mark validation and isolation; STOR-04 encrypted short-lived delivery secrets and key management; STOR-05 consent/minimization/provider evaluation; STOR-06 fenced retention and backup cleanup; STOR-07 mandatory verification. Proposed operational bounds and new schema require explicit approval; no paid resource authorized.


## Current reconciliation
[DOC-025](SECURITY_CONSOLIDATION.md) and ADR-089–093 govern current delegated security contracts, including 27 tables and 46 operations. Prior provisional implementation details remain conditional; no runtime verification.

<!-- mudra-graph
[
  {
    "id": "DOC-023",
    "type": "document",
    "title": "Private storage and data protection",
    "edges": [
      {
        "to": "DOC-022",
        "type": "depends_on"
      },
      {
        "to": "DOC-021",
        "type": "depends_on"
      },
      {
        "to": "DOC-008",
        "type": "depends_on"
      },
      {
        "to": "DOC-009",
        "type": "depends_on"
      },
      {
        "to": "DOC-017",
        "type": "depends_on"
      },
      {
        "to": "DOC-018",
        "type": "depends_on"
      },
      {
        "to": "DOC-019",
        "type": "depends_on"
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
        "to": "REQ-007",
        "type": "relates_to"
      },
      {
        "to": "REQ-008",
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
        "to": "REQ-015",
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
      }
    ]
  }
]
-->

## PDF-VAL-01 v0.1 — approved conditional structural validation

Owner explicitly approved PDF-VAL-01 v0.1 on 2026-12-16 IST (11:40:11 UTC), exactly at `9a4f58266fb488eedf70f24f5e9a2d9f2e1025b2`. QPDF 12.4.3 is the conditional independent structural validation candidate; retain separate encryption/content and geometry gates, immutable original bytes, pinned provenance, security review, isolated non-root/no-network execution, shared admission and measured resource acceptance. No production installation or exact operational budget approval. P0 authority/migration prerequisites unchanged.
See [ADR-012](../decisions/ADR-006-016-technology-stack.md#adr-012) and [feasibility](../../04-planning/WP_0403_PDF_PARSER_PROBE.md). No sanitizer claim.

## STOR-SDK-01 v0.1 — approved conditional implementation

Owner explicitly approved STOR-SDK-01 v0.1 on 2026-12-16 IST (14:43:22 UTC, conversation), exactly at `35e13e4076975452726bb91a65a73d089220b12f`. Authorizes pinned `@aws-sdk/client-s3` 3.1191.0 in the server workspace and development adapter verification only. Conditional create-once, known-length streams, independent stored-byte SHA-256, safe uncertainty/cancellation and all existing provider, security, shared authority and release conditions remain binding. No R2 provisioning, production activation, exact operational budget, public API/schema change or paid resource approved.

### STOR-06 development worker

[Option A approval](../../04-planning/API_EXECUTION_PLAN.md#bfr-02-settle-development-approval) covers the isolated original-object worker. Require independent intent, an immutable attempt binding, locked complete reference checks and durable exclusion of new references before external deletion. Provider settlement and absence across versions must be authoritative. Separate cleanup capabilities from upload credentials. No production storage permissions are granted.
