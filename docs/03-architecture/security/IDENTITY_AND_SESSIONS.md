# Mudra — Identity, Authentication and Session Security

> Canonical visual references: [Design system](../../../design-reference/design-system.html) · [26 screens](../../../design-reference/index.html).
- ID: DOC-021
- Revision: v0.2
- Work package: WP-0303 Batch 01
- Approval: Approved — v0.1, owner, 2026-12-02 IST; v0.2 SA-01–03, owner, 2026-12-08 IST
- Execution: Done (direction only; verification pending)
- Accountable: Product owner
- Updated: 2026-12-08 IST
- Governing: [Business rules](../../01-product/BUSINESS_RULES.md), [PRD](../../01-product/PRD.md), [Backend](../BACKEND_ARCHITECTURE.md), [API](../API_CONTRACTS.md), [Physical schema](../database/PHYSICAL_SCHEMA.md), [Consistency](../database/CONSISTENCY_CONTRACTS.md).

## Scope and sequence
Batch 01 identity/auth/session; Batch 02 document authorization and guest grant lifecycle; Batch 03 private storage, PDF/mark safety, provider data and retention; Batch 04 threat model and consolidated security review. WP-0304 tests/deployment; G3 pending. No code or provider configuration. Existing approved Better Auth, Node/MySQL, same-origin, Resend, and verification deadlines unchanged. Library-specific settings require pinned-version verification; no assertion that defaults implement these policies.

## SEC-01 Registered account authentication
Better Auth self-hosted; library-owned password hashing, sessions, verification and reset, Google OAuth with verified provider identity. Custom Mudra React UI, no homemade password crypto or access JWT scheme. Use supported library password hash (review actual algorithm, parameters, safe max input and denial-of-service bounds against pinned release). Proposed password policy minimum 12 characters, maximum 128 Unicode characters subject to safe byte limit/library support; permit spaces, paste and password managers; no forced complexity or periodic rotation. Reject known compromised passwords where feasible using privacy-preserving check; exact provider decision pending. Never log passwords or credentials. Google OAuth server-side provider configuration, exact redirect allowlist, state and PKCE/nonce protections where supported; validate provider issuer/audience/verified email through library, never trust browser-submitted email. No auto-link on unverified email. For existing password account require explicit authenticated linking with recent reauthentication and verified matching provider email; if supported library config cannot enforce, disable auto-link and design safe explicit flow. Avoid new product account-linking UI beyond approved scope unless reviewed. No platform admin.

## SEC-02 Email verification and recovery
Verification link 24h, reset 30m; random high-entropy single-use library tokens, replace/revoke prior token when reissued if supported (verify actual library behavior, otherwise controlled adapter). Reset does not verify email by itself. Unverified user may manage own profile/settings and verification/recovery, cannot create documents or use account-based recipient match. Guest access independent. Generic recovery response and comparable observable behavior for existing/unknown accounts; do not expose account existence. Password reset and password change revoke other registered sessions; reset requires new sign-in, current password change may retain freshly rotated current session after reauthentication. Do not automatically revoke unrelated guest grants. Verification/reset links only same-origin safe return destinations; no user-provided arbitrary callback. Email delivery via Resend; no raw tokens in logs/jobs. Exact library token storage, reissue, hooks and revocation tested before G3. If library cannot provide guarantees, reopen decision rather than fake success.

## SEC-03 Registered session transport
Propose server-side opaque session identifiers in Secure, HttpOnly, SameSite=Lax host-only cookies, Path=/, no Domain attribute; exact names/library cookie prefixes pending pinned integration. HTTPS only production, local dev exception isolated. No tokens in localStorage/sessionStorage, no browser-readable bearer. Proposed 7-day absolute session age and 24h inactivity cap, no rolling extension past absolute cap; if unsupported configure equivalent server checks and document tested behavior. Rotate session on login and sensitive identity change; validate session server-side on every protected action, disable or bound cookie-cache optimization so revocation effective immediately for writes and protected reads. Logout revokes session server-side, clears cookie and account query cache/theme/objects; logout cannot be guaranteed if request fails, UI distinguish local clearing vs confirmed revocation. Per-account/session cache isolation; do not trust cached identity for authorization. Session inventory UI not added. Recent reauthentication candidate 10 minutes for password change/linking; exact library enforcement pending. Separate guest cookie, no privilege promotion or implicit merge; guest-session details Batch 02.

## SEC-04 Same-origin browser protection
Single HTTPS origin for SPA/API; no permissive CORS. Reject cross-origin unsafe requests via strict Origin allowlist and CSRF protection for cookie-authenticated state changes (library origin checks for auth endpoints; explicit application CSRF design: same-origin custom header + Origin validation and session-bound CSRF token candidate, including multipart and logout). SameSite alone insufficient. Safe GET/HEAD never mutate domain state; viewed/download activity handled only in approved authorized semantics, no link scanner consuming grants. Webhook route exempt from browser CSRF only after provider raw signature verification, not unauthenticated mutation. CSP restrictive self-hosted scripts/fonts, nonce/hash where needed, no unsafe-inline script or eval baseline; test AntD styles/PDF.js worker compatibility, strict frame-ancestors none, nosniff, Referrer-Policy no-referrer on sensitive routes, HSTS after HTTPS deployment validated. Prevent open redirects; no third-party analytics on recipient/auth/PDF routes. Treat displayed text as text, sanitize any required markup; no raw HTML from user/AI. Protected responses private/no-store, no shared caching/service-worker persistence; validate content type and attachment behavior. Exact CSP/range/stream details Batch 03.

## SEC-05 Abuse prevention and safe configuration
Proposed initial testing limits, not approved production capacity: sign-in failed attempts 5 per normalized account/IP pair per 15 minutes, additional IP-wide 30 attempts per 15 minutes; recovery/verification requests 3 per address and 20 per IP per hour; token exchange candidate 10 failures per IP per 15 minutes. Use bounded durable MySQL counters or equivalent reviewed mechanism; privacy-aware key digests, expiry cleanup, no permanent account lockout, generic 429 Retry-After; account existence must not change observable responses. Review NAT/shared-network false positives, distributed abuse, proxy trust configuration, spoofed forwarding headers, provider throttling and demo limits. Existing document resend/retry 60s/5 per rolling day unchanged. Secrets environment/secret manager, separate dev/test/prod; never frontend env bundles or Git; rotate keys with explicit session/recovery compatibility plan. Least privilege service roles, no raw logs, no public DB. Real security provider and storage configuration subsequent batches.

## SEC-06 Verification and open items
Test unverified vs verified account, Google verified/unverified email and existing-account collision, invalid OAuth state/redirect, expiry boundaries, reset reuse and reissue, session fixation/rotation, logout and reset revocation, CSRF including multipart, cache isolation, cookie scope, generic recovery and throttling. Better Auth pinned release and generated migration, exact session fields/options, library token behavior and provider setup still open. Do not claim tested security. Before G3 verify chosen mechanisms against actual supported library APIs, reconcile schema/OpenAPI placeholders and threat model. Actual integration tests after G3. No paid provisioning.

## Decision request
SEC-01 library-owned authentication, password policy and explicit safe Google linking; SEC-02 single-use verification/reset and revocation; SEC-03 opaque cookie sessions with provisional lifetime/reauth settings; SEC-04 same-origin CSRF and browser defenses; SEC-05 abuse prevention and secrets with provisional rate limits; SEC-06 verification requirements and no production claim. Approval of these directions does not approve unverified Better Auth options. Next Batch 02 document authorization and guest access.


Owner approved SEC-01–06 without changes at `1db7c16d950a6eedd642dbe3756ddde127d58b61`. [ADR-065–070](../decisions/ADR-065-070-identity-security.md). Next [DOC-022](DOCUMENT_AUTHORIZATION.md).


## Current reconciliation
[DOC-025](SECURITY_CONSOLIDATION.md) and ADR-089–093 govern current delegated security contracts, including 27 tables and 46 operations. Prior provisional implementation details remain conditional; no runtime verification.

<!-- mudra-graph
[
  {
    "id": "DOC-021",
    "type": "document",
    "title": "Identity and session security",
    "edges": [
      {
        "to": "DOC-008",
        "type": "depends_on"
      },
      {
        "to": "DOC-009",
        "type": "depends_on"
      },
      {
        "to": "DOC-015",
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
        "to": "DOC-020",
        "type": "depends_on"
      },
      {
        "to": "REQ-001",
        "type": "relates_to"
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
        "to": "REQ-022",
        "type": "relates_to"
      },
      {
        "to": "REQ-026",
        "type": "relates_to"
      }
    ]
  }
]
-->


## CR-002 — owner-approved recovery gate amendment
CR-002 v0.1 RCV-01–03 approved by product owner (2026-12-07 IST, 2026-12-06 21:32:51 UTC, explicit go-ahead following review), proposal commit 485e60403e60aca77370abf281d77422d57d6ae0; implementation and F-01/F-02 acceptance remain pending.
See [approved CR-002](../../04-planning/PROJECT_STATUS.md#cr-002) for exact contract. The baseline now includes 28 application tables plus four library tables; 46 Mudra REST operations unchanged. Library-owned hashing, token validation and sessions remain; controlled latest-only digest gate, atomic single-use claim, fail-closed ambiguous results, fixed same-origin confirmation and no raw-token logging. No new public payload contract or UI change approved. Historical counts and approvals remain historical. Verify issuance/consumption ordering, expiry, replay, account isolation, delivery, revocation and raw-route bypass before enabling recovery.

## Approved recovery HTTP contract v0.1 — 2026-12-07 IST
Recovery HTTP contract v0.1 HTTP-REC-01–04 explicitly approved by product owner 2026-12-07 IST (2026-12-06 23:11:48 UTC), against proposal commit `f193340cf48f8f0c681f237698dc068122998d7e`. [Exact approved contract](../../04-planning/PROJECT_STATUS.md#recovery-http-contract-v01--f-02-review-approved). Four controlled /api/auth recovery/verification operations separate from unchanged 46 /api/v1 operations; token-only fragment, explicit POST confirmation, authenticated verification resend with session-bound CSRF, public bootstrap header and generic responses. No raw library bypass. No schema, scope, visual or paid provider change. Implementation and acceptance pending; F-01/F-02 remain binding.

## Approved core authentication HTTP contract v0.1 — 2026-12-07 IST
Core authentication HTTP contract v0.1 CORE-01–03 explicitly approved by product owner 2026-12-07 IST (2026-12-07 17:03:27 UTC), against proposal commit `50e7f00034914775a86caa219616723dcdf58da6`. [Exact approved contract](../../04-planning/PROJECT_STATUS.md#core-authentication-http-contract-v01--f-02-review-approved). Four controlled core operations, standard safe envelopes, session-bound CSRF bootstrap on existing session read and independent logout; Option A immediate registration/session with narrowly accepted residual duplicate-signup enumeration risk and provisional durable quotas. This exception is limited to signup; generic password recovery and login protections remain mandatory. Four recovery operations and 46 domain operations unchanged. Implementation/acceptance pending; F-01/F-02 remain binding.

<a id="sa-01-03"></a>
## Approved session activity amendment v0.2 — SA-01–03

Owner explicitly approved DOC-021 v0.2 SA-01–03 on 2026-12-08 IST (07:55:16 UTC, conversation). SA-01: explicit allowlist of qualifying session activities. SA-02: only admitted, authenticated verification resend extends inactivity in the current identity routes. SA-03: passive requests, rejected requests and background work never extend inactivity. No change to seven-day absolute or 24-hour inactivity limits, independent sessions, payloads, schema or UI.

Implementation: validate origin, CSRF and request first; admit rate/capacity before server-owned clock touch; lock and revalidate the same session at database time. Initial signup delivery, deferred dispatch and session reads remain passive. An accepted request does not guarantee delivery; a rejected clock check must not revive expiry. Verify positive touch, invalid CSRF/body, cross-session isolation, rate/capacity denial, shutdown, expiry and background no-touch. Future operations require their own classification. F-01/F-02 acceptance remains open.

## Approved sensitive-operation contract v0.1 — RA-01–04

Owner explicitly approved sensitive-operation contract v0.1 RA-01–04 exactly as proposed at `0434546832077d89a132dccd9013ceb0f091b998`, 2026-12-08 IST (08:56:34 UTC, conversation). Current-password proof for this operation, strict verified credential-account POST, rotation/revocation, shared per-user credential guard, safe errors and provisional durable limits. No Google linking approval, new UI, schema, dependency or paid resource. Implementation/acceptance pending; F-01/F-02 remain binding. [Exact approved contract](../../04-planning/PROJECT_STATUS.md#reauth-http-v01).

## Approved RT-01 reset-link invalidation v0.1

Owner explicitly approved RT-01 reset-link invalidation v0.1 exactly as proposed at `5a7ddd47a143a4b7ce96515da320ee4c35e4526b`, 2026-12-08 IST (14:52:39 UTC, conversation). Successful authenticated password change atomically consumes outstanding RESET_PASSWORD gate on same pinned credential transaction. Failed change or rollback preserves gate; unrelated accounts, verification purpose and guest grants unaffected; fresh reset remains possible. No schema/UI change; F-01/F-02 acceptance pending. [Exact approved amendment](../../04-planning/PROJECT_STATUS.md#identity-reset-link-amendment).

## Approved Google authentication contract v0.1 — GA-01–05

Owner explicitly approved Google authentication contract v0.1 GA-01–05 exactly as proposed at `f4f5e12e76c5983360074a786ea0821225c7cfdc`, 2026-12-08 IST (18:17:37 UTC, conversation). Guarded server authorization-code flow, independent verified claims, authoritative mailbox classification and restricted verification, controlled Google start/callback, minimal provider data, no implicit linking; explicit linking remains disabled until separately reviewed. Sequential execution through WP-0403 within approved scope, mandatory verification at each checkpoint; no public mount before acceptance, paid provisioning, new UI/schema/dependency or waiver of F-01/F-02/F-03. Implementation and verification pending. [Exact approved contract](../../04-planning/PROJECT_STATUS.md#google-auth-contract-v01).

### PROFILE-01/02 — approved passive profile access

The [profile v0.1 approval](../../04-planning/PROJECT_STATUS.md#wp-0402-profile-and-linking-review) confirms the exact active account cookie on reads and writes, with same-origin session-bound CSRF proof on writes. Both operations are passive under SA-01–03. Name changes hold the exact session through the mutation and recheck its deadline after lock waits. Verification and credentials are outside the profile update. The separate [linking contract](../../04-planning/PROJECT_STATUS.md#wp-0402-google-link-contract-v01) is proposed.

Owner approval — 2026-12-10 IST (2026-12-09 20:10:14 UTC). The product owner explicitly approved F-02 resolution v0.1 at `219803d8a9ef333512a8b2756a1bff28c1b00203`: F02-A02-P1 Option A, conditional on pinned Better Auth compatibility verification, and F02-A03-P1 safe unexpected logout error mapping. Preserve 12–128 Unicode code points for new credentials and 1–128 for current proof; no application normalization/trimming, no custom hash, no schema/dependency or raw route change. The conditional candidate uses shared Zod schemas and a library-internal 256 UTF-16 unit ceiling; not accepted until real pinned library/MySQL end-to-end and standard CI pass. Unexpected upstream logout errors after valid admission map to 503 TEMPORARY_UNAVAILABLE, except recognized 429; no cookie or claim of revocation. Public auth mount and F-01/F-02 acceptance remain gated. [Approved decision and evidence](../../04-planning/PROJECT_STATUS.md#f02-resolution-v01).

## DEL v0.1 — technical contract candidate

Owner approved the account-deletion and account-bound recipient authorization direction in conversation, 2026-12-16 IST (2026-12-15 19:25:13 UTC). This approves product direction, not an exact technical contract revision, implementation acceptance or deployment.

Proposed review items (not exact contract approval):

- DEL-C01: Use existing pinned Better Auth and Mudra account/session-CSRF boundary. Password proof verifies current stored credential; Google-only proof uses fresh provider authentication bound to current session, expected issuer/subject, nonce/state and deletion purpose; linked accounts may use an eligible method. No email-only proof, account creation, implicit linking or identity switch. Proof expires quickly, is single-use, cannot be replayed across sessions/accounts, and is not logged. Review actual library/provider support before deciding exact lifetime and callbacks.
- DEL-C02: Candidate DELETE /api/v1/me after proof; strict validation, same-origin CSRF, durable abuse control, no user ID parameter; no GET mutation. Inventory actual identity tables, verification/reset token keys, sessions, OAuth state, pending email work and configuration operator relationships. Remove/revoke only scoped data, avoid deleting another account's records, and reject stale auth operations at final guarded write. Never claim success on ambiguous response; establish safe retry/reconciliation semantics.
- DEL-C03: Account deletion is irreversible and independent of document status. Transactional identity cleanup and a durable minimal deletion record/fence for restore replay; separate retryable file cleanup where needed. Verify backup/provider retention and restrict ledger access; no indefinite personal identifier retention. Review operator-grant continuity without allowing former user access. Browser clears account state and protected cache on confirmed deletion or verified loss of session; independent guest authorization is not silently upgraded or revoked by account deletion.
- DEL-C04: Account-bound recipient authorization, not email-only access. Candidate bind existing verified account at activation; preserve recipient email for delivery. Detached former assignments cannot auto-bind after deletion; new account ID never reclaims ownership or old permissions. Exact ordinary never-linked guest registration behavior, race/locking and schema reviewed before document release. Resend remains guest-only for detached history; no extra reassociation UI.
- DEL-C05: Owned drafts/uploads and personal marks cleaned safely; sent document owner reference detached without cascading; document-scoped evidence, jobs and valid guest access continue. Owner-only management/notifications cease; expiry and retention unchanged. Review nullable FKs, immutable evidence and reference safety before any document activation. No separate domain or new dependency.
- DEL-C06: Minimal UI-009 change, accurate deletion warning and explicit confirmation. Identity-only incremental release requires real disposable MySQL, credential/provider reauth verification, old-link replay/race/restore tests, frontend/accessibility checks and approved proxy/host review. Public document release additionally requires document-specific tests for detached/reassigned email, direct access and list/count filtering, guest coexistence, owner deletion during finalization and shared object cleanup.

Review the exact endpoint/payload, schema, authentication proof and deletion ledger design before implementation. Manual support deletion remains the current production mechanism until separately approved public release. See [business rules](../../01-product/BUSINESS_RULES.md#del-v01--approved-account-lifecycle-amendment) and [recipient security](DOCUMENT_AUTHORIZATION.md#del-v01--recipient-authorization-amendment).
