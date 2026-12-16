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

## DEL v0.2 — exact identity release candidate (PROPOSED)

Owner approved the DEL-C01–06 direction as presented at PR #92 commit 902e27128ec7a08a8910bc7fe2b8d0f14a153cd1 on 2026-12-16 IST (2026-12-15 19:31:20 UTC, conversation). This is not approval of the newly specified v0.2 contract or the Google confirmation adjustment below.

Reviewed develop 70be7ff0a5a71c8c6f9f37c46d3adbb69e986799: Better Auth 1.7.29 generated user/account/session/verification schema; identity_token_gate FK RESTRICT; shared recovery lock; configuration-operator password verification; Google callback state and account locks; runtime configuration history actor_user_id without FK. Feature branch based on e19b2b2; synchronize current develop and preserve concurrent WP-0403 changes before implementation/integration.

### DEL-P01 — confirmation methods

Google's official [Security bundle](https://developers.google.com/identity/siwg/security-bundle) states Google Account reauth requests are unsupported; [OIDC reference](https://developers.google.com/identity/openid-connect/reference) documents select_account, not guaranteed fresh credential entry. Do not treat account selection or newly issued ID token as fresh proof.

Propose password-only and linked credential accounts use current password verified via existing internal Better Auth verifyPassword on a pinned connection (never expose the internal endpoint); Google-only accounts use a fresh purpose-bound email challenge to the stored account mailbox via existing Resend, in addition to a valid original account session. No Google provider change or new domain. For unverified Google-only identities, challenge to the existing stored mailbox proves current control for this deletion only; must not mark email verified, grant access, merge identity or create account. If the user cannot access that mailbox, retain the existing reviewed manual support route; no document-status restriction. This is a material confirmation-method change requiring owner approval. Mailbox takeover plus active session remains a residual risk.

### DEL-P02 — API and challenge contract

- POST /api/v1/me/deletion/confirmation, strict JSON {}, authenticated account context and existing session-bound CSRF, explicit Origin, no-store. Eligible Google-only account only. Return 202 {data:{status:"accepted"}} for admitted issue; no delivery claim. Rate limit proposed 3 admitted issues/account/15min, 10/account/24h, 30/IP/15min. Use existing durable admission counter; Retry-After on 429. No caller-supplied address. Generate uniformly random 8-digit code including leading zeros; persist HMAC-SHA256 domain-separated from other purposes using existing gate secret, account ID, session ID and random challenge ID; no raw code persistence/logs/caches. One active challenge/account; new issue invalidates old; 10 minutes from DB issuance, max five failed attempts per challenge, durable account failure limit 5/15min independent of reissue. Send only after committed issuance; provider failure invalidates that exact challenge, not a newer one. Mail says never share code; no magic GET mutation. Confirm provider template and bounded delivery before release.
- DELETE /api/v1/me with strict discriminated body {method:"password",currentPassword:string,confirmation:"DELETE"} or {method:"emailCode",code:string,confirmation:"DELETE"}; existing currentPassword schema; code exactly eight ASCII digits. Session-derived account ID only. Existing origin, CSRF, request size and content-type rules; explicit DELETE allowlist and fixed safe log labels. Method must match server-side credential eligibility. Password proof and deletion share transaction/fence; email challenge must match original session, current account, current method eligibility, expiry and remaining attempts, and be consumed once. Wrong proof is generic 403; unauthenticated 401; malformed 400; stale/competing action 409; rate 429; transient unavailable 503; existing error envelope. Use 204 only after durable deletion confirmed; 202 {data:{status:"pending"}} only when durable irrevocable intent exists and cleanup is incomplete. No claim of success on timeout. Clear account cookie on accepted irrevocable intent or completed deletion; no guest cookie modification. Do not retry destructive calls automatically. On uncertain outcome, discard sensitive input, resolve session and show neutral status; support can verify pending intent using private maintenance path. No public status lookup by email or old account ID.

### DEL-P03 — identity data and durable recovery

Proposed single new identity_delete_challenge table: user_id exact library user.id type/collation PK, session_id exact session.id type, challenge_id CHAR(36) ASCII binary UUID, code_digest BINARY(32), expires_at DATETIME(3) UTC, failed_attempts TINYINT UNSIGNED CHECK 0..5, issued_at DATETIME(3), FK user_id RESTRICT; index expiry for bounded cleanup. No FK session requirement; challenge is checked against fresh session. Delete rows on completion/session invalidation; verify schema and migration names before runtime. No modification of library-generated schema.

Reuse existing pinned physical connection/transaction and recovery lock; account deletion must coordinate with Google global account lock before per-user recovery lock (consistent with existing Google link callback), and with password login, signup, recovery issuance/consumption, explicit linking and all session creation. Inventory all entrypoints; do not assume existing locks cover login. Design an account fence checked at final authority write/read; stale operations must fail after deletion linearization. No broad table lock during mail/network calls. Keep transaction short; no external provider calls under DB locks. Compare exact user IDs with binary checks.

Known actual data inventory: user row; all account/session rows by exact userId; identity_token_gate by user_id before parent; reset verification records with reset-password: identifier and exact stored userId value (prove library format); explicit Google link records with mudra:google-link: identifiers and validated embedded userId/sessionId; opaque OAuth state and signed verification tokens must be invalidated or rendered unusable even after same-email registration. Never delete verification records using ambiguous substring matching or blanket email deletion. Expired unbound OAuth state remains bounded only if proven unable to resurrect identity. Rate counters contain abuse-control keys, not automatically removable user rows; retain only bounded security records. Preserve runtime config history safe actor ID and ensure deleted configuration operator's privileges cannot be inherited by new account ID. Operator reassignment remains existing private deployment configuration process; no admin UI.

Deletion ledger must survive restoration of an older database. Proposed independently retained private append-only intent record keyed by immutable user UUID, intent UUID and UTC timestamp (no email/password/token); retain until every relevant backup/export expires or is verified sanitized. Before irreversible cleanup, durably record accepted intent outside the database restore domain, then fence access and complete idempotent transactional cleanup; process crash after intent must resume rather than restore access. Reapply outstanding and completed intents before restored system serves traffic. No success until cleanup confirmed; external ledger/DB coordination is an implementation and operational feasibility gate, not assumed atomic. Verify actual backup/export inventory and zero-cost durable ledger location, authentication, integrity, fsync/recovery, availability and retention before public release. Manual support remains until operational acceptance. No provider deletion promise beyond verified policy.

### DEL-P04 — recipient authorization (mandatory future document gate)

Candidate recipient fields: linked_user_id nullable exact library AID with RESTRICT FK and account_binding_state enum NEVER_LINKED/LINKED/DETACHED; LINKED iff non-null. At activation bind only current verified matching account under lock; owner-as-signer binds owner's exact ID; otherwise NEVER_LINKED guest. To minimize release scope, candidate NEVER_LINKED remains guest-only for already issued request (no automatic claim on later registration); new requests bind normally. DETACHED never automatically links, including resend. On deletion clear linked_user_id and set DETACHED atomically. Authorization requires verified current account ID equal linked_user_id AND state LINKED, plus existing role/lifecycle/retention; apply to all lists/counts/direct access. Independent guest grants unaffected; no email fallback. Exact future DDL and ordinary guest-registration UX change require approval. No document schema migration in identity batch.

### DEL-P05 — ownership and evidence (mandatory future document gate)

Candidate nullable document.owner_id only for activated retained requests (DRAFT requires live owner); safe immutable actor snapshot/reference where needed, no cascade. Detach owner management, suppress owner-only notifications; preserve recipient notifications, immutable submissions and document-bound marks, worker finalization/expiry/purge. Drafts and uploads fenced and cleaned with reference accounting; existing 30/90 day retention unchanged. Review all user FKs and quotas, including activity actor IDs, storage references and owner-as-signer. No document status blocker or replacement owner. If ownerless failed finalization, automatic retry policy remains; bounded failure retention handles exhausted attempts. No document runtime scope here.

### DEL-P06 — acceptance and release

UI-009 minimal destructive action and accessible confirmation; password or email-code controls selected from server-supported sign-in methods; no raw secret retained in React Query, URL, persistent cache or logs. Clear account-scoped state and navigate sign-in only after confirmed deletion; pending/unknown states explicit. Amend canonical HTML only for reviewed Profile delta. Test password/linked/Google-only/unverified paths, wrong/expired/replayed code, original session binding, cross-origin, quotas, old links/callback, multiple devices, same-email fresh registration, concurrent login/signup/delete, rollback before accepted intent, crash/resume after intent, restore replay, operator isolation, lost response, no raw secrets and accessible FE. Real MySQL, pinned provider behavior, affected CI/preflight, hosted proxy allowlist and targeted browser smoke required. Document-specific DEL-P04/05 tests deferred until respective implementation but mandatory before document activation; no public deployment authorized.

Exact approval requested: DEL-P01–06 v0.2, particularly Google-only email confirmation and the NEVER_LINKED guest-only simplification; approve direction to implement identity stage after schema/ledger and provider feasibility checks, with unresolved technical blockers surfaced rather than bypassed. No code or tests executed in this document checkpoint.

## DEL v0.2 — exact approval and isolated batch 01

Owner explicitly approved DEL v0.2, DEL-P01–06 at `7dd09817f21e615cb82eb7d9b593af81bda2a054` on 2026-12-16 IST (2026-12-15 19:42:03 UTC, conversation). Prior proposal status superseded by exact direction approval; implementation and release acceptance remain separate.

DEL-P01/02 code candidate: strict request schemas and domain-separated session/account/challenge-bound HMAC, eight digits, exact ten-minute expiry and five-failure check. Only pure primitives and unit-test cases; no proof consumption, persistence, rate admission or mail issuance implemented. DEL-P03 unregistered challenge DDL candidate matches reviewed identity ID types. No DB migration, route, provider request or deletion executed. Next: independent restore ledger and fail-closed admission/fence including OAuth and all session creation; real MySQL migration rehearsal and durable challenge service. Production manual workflow remains active.

## DEL v0.2 — approved fence-first recovery amendment

Owner explicitly approved the fence-first execution and shared recovery-ledger direction in conversation on 2026-12-16 IST (00:40:58 UTC), against the review of DEL v0.2 and DOC-018 at PR #92 head `8400f8dcfeb4a010134bc81c2dc8609ed5c6ccd3`. This amendment supersedes the prior DEL-P03 ordering only; DEL-P01/02/04/05/06, UP-S05, RET-02 and existing gates remain binding.

1. Under the existing ordered account authority locks, validate current session and deletion proof, consume the proof as applicable, and commit a persistent preparatory account fence tied to an opaque unique intent ID. Deny account access and session creation, revoke existing account sessions, and deny conflicting mutations. Independent guest contexts remain unchanged. A fence is not a permanent soft-deleted profile.
2. Release database locks. Persist the minimal independent intent record (immutable account ID, intent ID, UTC timestamp, distinguishable account-deletion record type) idempotently using the shared recovery-ledger infrastructure under REC-02. Do not perform irreversible cleanup or acknowledge accepted deletion before durable intent is verified. A preparatory fence is not proof that an independent intent exists. On unavailable or uncertain ledger writes, keep the account blocked and reconcile the same intent; do not automatically clear the fence or generate a replacement intent.
3. Once the independent intent is confirmed, retain the fence and resume idempotent cleanup: remove personal data and drafts/reservations, detach retained sent-document ownership and recipient account bindings, preserve independent grants and immutable document evidence, and suppress owner-only notifications. Check shared object references before external deletion. Remove the user and dependent identity rows permanently in the approved guarded order. Bounded cleanup and external IO must not prolong authority locks.
4. Retain minimal recovery evidence only through the verified backup/export horizon and recovery margin. On restore, isolate the service, verify ledger completeness/integrity and replay accepted deletion intents, reconcile surviving pending fences and deny traffic if required evidence is missing or uncertain. A restore predating an unrecorded preparatory fence cannot infer that request from the restored database. Never represent a pre-ledger request as durably accepted or completed; do not promise recovery of an unacknowledged request if all its records are lost. Restore procedure must address uncertain recovery boundaries explicitly before release.

Existing DEL-P02 response meanings remain unchanged: 202 pending only after durable irrevocable intent; 204 only after confirmed required cleanup. Before independent confirmation, use the existing transient/unknown-outcome semantics, no automatic destructive retry, no success claim. Reconcile browser access via existing session handling. No public status endpoint or new API response shape approved.

Use one shared authority-guard contract across all account-bound entrypoints; no separate microservice, broker, permanent profile tombstone or ownership transfer. Reuse the existing planned independent purge-ledger storage boundary with distinct record kinds; no provider selected or paid provisioning approved. Exact fence schema, write/confirmation/replay integrity, backup inventory, provider durability and session-hook feasibility must be reviewed and tested before conflicting writes or public deletion release. Preserve all current approval boundaries.

## DEL-P02 persistent confirmation candidate — 2026-12-16 IST

Implemented internal MySQL challenge persistence under the existing pinned account authority transaction: database-clock issuance/expiry, atomic replacement, exact-account and challenge-ID invalidation, persisted failed attempts and single-use proof consumption in the fence transaction. A matched proof rolls back if the session expires before fencing. Added disposable MySQL cases for reissue, delayed delivery invalidation, digest-only persistence, five failures, session binding, rollback and successful single-use fence. These are authored regression cases, not verified results until candidate CI passes. Credential eligibility, durable account/IP issue and failure admission, actual email delivery, HTTP composition, independent recovery provider and cleanup remain pending. No schema or public contract change, mock work, provider calls, permanent migration or production activation.

## DEL-P01/02 guarded deletion service candidate — 2026-12-16 IST

The candidate derives confirmation eligibility from locked exact-account credential rows; password-only and linked accounts require current password, Google-only accounts require the stored-mailbox challenge, and ambiguous provider state is denied. Password proof uses pinned Better Auth, with explicit session/account equality before verification. Reuses the existing durable fixed-window counter for 30/IP/15min, 3/account/15min, 10/account/day issuance and 5/account/15min proof failures across reissues and IP changes. Partial denied issuance reservations are refunded when known; uncertain outcomes conservatively retain capacity. Admission occurs outside the authority transaction; eligibility is rechecked before issuance or consumption. The unmounted service sends codes only after committing issuance, invalidates the exact challenge on delivery failure, and settles the fence after confirmed proof without allowing refund errors to prevent recovery. Added policy unit cases and authored real MySQL Better Auth password proof cases. No real mail adapter, independent recovery provider, cleanup, HTTP mount, public API/schema amendment or production activation. Current develop is advancing independently; exact-head CI and real MySQL execution of the new cases remain pending. Mock cleanup is owned by another track, not part of this batch.

## DEL-P03 persisted fence reconciliation candidate — 2026-12-16 IST

Private bounded reconciliation reads persisted fences in immutable indexed intent-ID order (default 20, maximum 100), validates each page before external writes and reuses the existing append/readback/cleanup recovery service. Returns outcome counts and cursor for the caller; callers restart from the beginning after a sweep, retaining unconfirmed and pending fences. No public endpoint, automatic scheduler, provider selection, storage provisioning or production activation. Added disposable MySQL rehearsal for bounds, unavailable independent readback, recovery with the same intent IDs, pagination and repeated pending reconciliation. External adapter in the test remains synthetic. These new tests are authored, not executed successfully yet. Recovery provider durability, backup/export horizon, cleanup and full identity authority remain separate mandatory gates. The previous foundation run #759 failed formatting before executing new tests; simplified the offending assertion and retained strict preflight.

## DEL-P03 recovery and Google entrypoint candidate — 2026-12-16 IST

Reuse `lockUnfencedAccount` on the already pinned connection, rather than introducing another authority mechanism. In the controlled deletion composition, recovery issue and token claims check live account/fence inside a short transaction while retaining the existing per-account named lock; password rotation checks the same authority under its existing session-first transaction. Google link initiation and completion recheck authority in their existing transactions. For ordinary returning Google sign-in, validated provider subject resolution first takes the existing global Google lock, then the per-account recovery lock, checks the fence in a short transaction and retains the named locks through the library callback. No provider exchange under the new account transaction. Legacy compositions without deletion remain unchanged. Added real library-issued pre-fence reset/verification proof rejection cases and reused the existing signed synthetic Google claims fixture to exercise deletion winning during provider exchange and subsequent fenced callbacks; the extra fence DDL is confined to disposable local CI and removed afterward. These cases are authored, exact-head execution pending. The synthetic exchange is not live Google verification. Remaining acceptance includes signup and post-physical-deletion stale state/links, all account-bound entrypoints (including configuration and document handoff), deferred mail delivery race, both upload/delete commit orders, independent provider and recovery horizon, permanent cleanup, combined migration registration. No production change, new dependency, schema approval or release activation.

## DEL-P03 final identity-row cleanup slice — candidate 2026-12-16 IST

The private candidate rechecks exact independent intent readback before acquiring locks; uses the existing Google-global, per-account, session/user/fence transaction; requires explicit same-transaction domain and OAuth readiness; and removes only exact account-bound session, pinned password-reset verification, token-gate, challenge, credential/provider association, fence and user rows atomically. The database RESTRICT constraints remain a rollback backstop. The result is deliberately identity-rows-removed, not overall deletion complete or authority to return HTTP 204. Restore of a live account requires the confirmed fence to be reapplied first. No production readiness callback, provider, public composition, migration registration or document cleanup implementation is supplied. Old ordinary OAuth state after physical deletion, explicit-link proof/state sanitation, domain references and configuration-operator continuity require further review; the test fixture's readiness flag is not production evidence. Disposable tests exercise unavailable/mismatched intent, readiness denial, FK rollback, repeat cleanup, same-mailbox registration with new account ID and stale recovery proofs; exact candidate CI is pending.

## DEL-P03-OAUTH v0.2 — owner-confirmed account-specific ordering

Owner clarified the desired behavior at 14:22:02 UTC (19:52:02 IST), 2026-12-16, and confirmed the examples at 14:33:38 UTC. Review basis: PR #128 revision `599c40912c29537a38a1b41d93d789652108a64c`, [recorded clarification](https://github.com/gouthammanigonda/mudra/pull/92#issuecomment-7773974162). The v0.1 global temporary marker proposal is rejected, not implemented. This supersedes the proposed denial of an ordinary authenticated Google callback solely because its start preceded completed physical identity removal; retain all other DEL v0.2 and fence-first obligations.

- Login resolves the original identity first: subsequent deletion fences that exact account and revokes every old session, including the newly created session.
- Fence commits first but physical removal is incomplete: deny authority on the fenced old account. No success before verified durable intent; no bypass, automatic unfencing or destructive retry.
- Physical removal commits first: an otherwise valid ordinary Google callback may create a new immutable account ID, even if initiated earlier. No inherited owner data, sessions or account-bound authorization. Old recovery/link/session proofs and stale work remain tied to the original ID and denied. Repeated old-ID cleanup cannot remove the replacement account.
- Unrelated users' valid Google attempts and existing sessions remain unaffected. No global state invalidation, temporary admission markers, deleted provider/email fingerprint, global generation or additional deletion delay for this purpose. Preserve existing standard OAuth state, PKCE, claim validation and no implicit linking.
- Order by successful server/database operations under the existing authority lock, not device click time. External IO remains outside database transactions.

The isolated candidate revises the signed synthetic Google/MySQL regression to assert both commit orders and unrelated-user login during deletion. The prior v0.1 regression is superseded by owner direction, not waived. Tests use the unmounted identity-row cleanup, synthetic readback and fixture-only readiness; no actual REC-02 provider or domain cleanup is verified. Separate explicit-link proof sanitation and full old-ID document/guest/config isolation remain mandatory. No new public API, schema, provider, migration key, deployment or gate waiver.

### DEL-P03 account-bound link proof cleanup candidate — 2026-12-16 IST

The unmounted identity cleanup now sanitizes existing Mudra explicit Google-link proof payloads only when the exact namespace and JSON userId match the deleted immutable ID. Preserve the already-established consumed value `null` and expiry so a stale link callback cannot fall through to ordinary sign-in. Do not invalidate ordinary OAuth starts or other accounts' link proofs. The query runs in the existing cleanup transaction; remaining RESTRICT references roll it back. Added signed synthetic provider/MySQL cases for removal of an old pending link proof, denial with a replacement account cookie, preservation and successful completion of an unrelated account's link, and no provider exchange on denial. This is candidate evidence only; exact-head CI and bounded SQL/expiry review remain required. Library-owned state retention and other cross-domain prerequisites are not claimed complete. The existing failure at foundation CI 49822943556 was formatting in the Google fixture; simplified the long call without relaxing checks. Owner's 14:44:53 UTC refinement limits prominent warnings to business-critical issues, not ordinary development failures. No global admission marker, schema, public route or production changes.

### DEL-P03 configuration operator authority — 2026-12-16 IST

PR #128 exact candidate `6b17a97400ce6c06e69bab75f19c8b255aa51f2e` passed engineering foundation 49823937219 (including both fresh and upgraded disposable MySQL cleanup tests), staging 49823936892 and auth rehearsal 49823937073. Merged into the deletion feature at `f9cc84e3c99513914d13f00e2d054d5e55482b74` with identical tested tree. Ordinary OAuth ordering and account-specific explicit-link proof sanitation are verified in rehearsal, not deployed.

The next candidate reuses `lockUnfencedAccount` under the existing per-account lock and transaction in configuration operator password authorization when deletion is enabled. The configured server passes the same deletion-enabled condition through the existing configuration composition; the standalone prototype also uses the guarded CSRF resolver when enabled. Existing non-deletion compositions and explicit immutable operator-ID binding remain unchanged. No new owner assignment mechanism, user-facing configuration behavior, schema, endpoint or provider. A disposable fixture checks an eligible verified operator before the fence, denial even with a reintroduced library session after the fence, and denial of the replacement account by exact old-ID binding after physical cleanup. The fixture callback tests authority, not a real configuration mutation. Exact-head CI and full configured-server integration acceptance remain pending. Private operator reassignment remains the existing deployment process; no automatic regrant. REC-02, cross-domain cleanup, shared migration registration and release gates remain binding.

### DEL-P03 integration and deferred recovery delivery — 2026-12-16 IST

PR #133 exact `78656f99ad13cdd9573fa7802b2e97c6469f03b1` passed all three workflows; foundation 49833574401 emitted DELETION_CONFIGURATION_OPERATOR_AUTHORITY_PASS on both disposable MySQL histories. PR #134 exact `9da643bd6af73beb2dfdd18eb2eb7492472c3e78` passed all three workflows; foundation 49834803701 emitted DELETION_RESTORE_IDENTITY_REPLAY_PASS on both histories. Both integrated into feature/account-deletion at `4e881a92b8995f1fa59a880a8a9d6d8d818b3df0` with exact changed-file readback and coordinator #130 changes preserved. Combined-head verification remains pending; tests do not establish live backup recovery, provider durability or actual configuration mutations.

The deferred recovery delivery candidate adds the existing committed fence condition to the internal token-gate delivery target lookup only when deletion is enabled. It preserves normal live-account dispatch and existing password-reset/verification token checks. No provider IO under database locks, global cancellation, waiting for mail delivery, or guarantee of recall of a message already admitted to provider delivery. Such previously issued links cannot grant authority after fencing. Regression uses real pre-fence tokens and confirms no transport invocation when lookup follows fencing. No schema, public API or dependency change. Exact candidate CI pending. REC-02 and DEL-P04/05 remain separate acceptance obligations.

### DEL-P03 HTTP completion acceptance and BE-A handoff — 2026-12-16 IST

PR #140 exact `69a29418d9d9254a7c05da3b672b17b295a488de` passed all three workflows. Foundation 49856463619 (job 153629413627) emitted DELETION_DEFERRED_RECOVERY_DELIVERY_PASS, DELETION_CONFIGURATION_OPERATOR_AUTHORITY_PASS and DELETION_RESTORE_IDENTITY_REPLAY_PASS on both MySQL histories, plus migration-safety and ordinary OAuth regressions. Merged at `0c710a893913e6033f780c70018172d68bba6612` with identical tested tree. No actual provider or release change.

The next disposable HTTP rehearsal connects existing identity cleanup to the deletion recovery service for explicitly selected identity-only fixture accounts. Exact account document/reservation references block fixture readiness. Assert 204 empty body and account-only cookie clearing after real identity row removal and synthetic confirmed intent; a draft reference forces 202 and preserves the fence, and after test-only reference removal reconciliation removes the identity. No production readiness logic, document cleanup service, new API or schema change. Exact candidate CI pending. The fixture is not REC-02/F-06, DEL-P04/05 or full release acceptance.

For the shared document cleanup boundary, Track B owns deletion orchestration and exact old-ID authority; Track A owns document mutations and reference-safe storage lifecycle. Use existing account transaction/lock order, explicit document/reservation handling and reference metadata retention; no external I/O under locks. Coordinate a single implementation and both actual upload/delete commit orders before conflicting runtime writes; no ownerless draft, historical recipient reassociation, broad cascade or premature HTTP 204. No new migration keys. Recipient tables, later document lifecycle, real durable ledger and restore evidence remain gated.
