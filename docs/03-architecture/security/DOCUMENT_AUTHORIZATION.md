# Mudra — Document Authorization and Guest Access

> Canonical visual references: [Design system](../../../design-reference/design-system.html) · [26 screens](../../../design-reference/index.html).
- ID: DOC-022
- Revision: v0.1
- Work package: WP-0303 Batch 02
- Approval: Approved — exact v0.1, owner, 2026-12-02 IST
- Execution: Done (direction only; verification pending)
- Accountable: Product owner
- Updated: 2026-12-02 IST
- Governing: [Business rules](../../01-product/BUSINESS_RULES.md), [PRD](../../01-product/PRD.md), [Identity security](IDENTITY_AND_SESSIONS.md), [API contracts](../API_CONTRACTS.md), [Physical schema](../database/PHYSICAL_SCHEMA.md), [Consistency](../database/CONSISTENCY_CONTRACTS.md).

## AUTHZ-01 — Actor resolution and deny-by-default policy
Resolve explicit context before any document lookup: owner-management uses verified registered user ID; account-recipient uses current verified normalized email matching exactly one assigned recipient in requested document; guest-recipient uses separate server-side session bound to document, recipient, grant and purpose. Never combine account and guest permissions or fall back automatically after denied account access. Explicit recipient context selection proposed when both cookies exist; guest takes no account privileges and uses Light; account-recipient uses personal theme. Owner-as-signer is separate context even with same account; self-only starts via account signing, no self-invitation. No platform admin. Validate IDs and scoped composite relationships before reading content, before counts/filter/pagination and on every mutation; recheck state/time/access under document/recipient lock per DOC-018. Use explicit action names, role/state guards and allowlisted projections, not arbitrary role or status updates. Worker service privileges separate from browser actors. Conceal inaccessible resource IDs with uniform 404; 403 only when resource visibility established and action forbidden. Invalid/missing session 401; known eligible actor but stale revision/state 409; no sensitive error details.

## AUTHZ-02 — Permission matrix
| Action | Owner management | Assigned signer active unsigned | Assigned signer submitted, access valid | Viewer, access valid | Final-only grant |
|---|---|---|---|---|---|
| Dashboard/settings | Registered account only | Registered account only | Registered account only | Registered account only | No |
| Owner details/activity | Yes | No | No | No | No |
| Edit/activate draft | Draft only | No | No | No | No |
| Original rendering | Retained owner access | Yes | Yes before completion | Yes before completion | No |
| Field configuration | Owner definitions, no submitted values | Assigned fields + others' placeholders | Own submitted values + others' placeholders | No overlays | No |
| Save own values/create mark/submit | No (switch to signer context) | Yes, strictly before deadline | No | No | No |
| Retrieve own applied mark | No | Yes | Read-only while authorized before completion | No | No |
| Cancel/resend/retry/archive/duplicate/delete | Eligibility per approved lifecycle | No | No | No | No |
| Final view/download | Completed, retained | Completed with valid account context or final grant | Same | Same | Completed only, retained |

Unrelated users denied all document access. A registered recipient with verified matching email retains access independently of expired/replaced guest link, subject to lifecycle/retention. Cancelled/expired received account projection minimal title/status (no content or access action). Guest cancelled/expired denied entirely. Draft recipient access none. Finalizing/failure: no writes, no expiry transition; authorized submitted signer own values and placeholders, viewer original only; invitation read scope bounded by its issuance expiry (proposed: active request deadline also caps invitation-derived read access, even if finalization continues; registered access can continue). Completion terminates invitation scope, switches recipients to final account access or separate final grant; owner management preview never exposes other raw signing values. No unfinished download API for recipients, rendering is not DRM. Archive doesn't affect recipient access. Purge denies all access immediately. Full per-operation matrix and OpenAPI reconciliation before G3.

## AUTHZ-03 — Invitation generation, exchange and browser transport
Proposed opaque 32 random bytes generated with Node crypto.randomBytes, base64url encoding; no embedded recipient/email/role claims, no JWT needed. Persist SHA-256 digest (32 bytes, unique), generation, purpose, issued/expires/revoked metadata, current slot; compare exact digest lookup and validate grant/resource/recipient. High entropy makes offline guessing impractical; digest is not a password hash. Never accept raw token as ordinary API authorization or return it to owner. Generate grant in transaction with durable notification intent, but raw delivery secret requires encrypted restricted payload with short retention, exact key management Batch 03. Do not put raw token in generic job JSON. Email link candidate same-origin fragment /access#token=... (verify mail-client/provider compatibility, disable link tracking); no raw token in server request URL. Browser bootstrap extracts fragment to memory, immediately replaceState to clean URL, no analytics or external resources; explicit user Continue invokes POST /recipient/access/exchange with token in body and strict same-origin/CSRF bootstrap checks. GET does not create session, consume link or record viewed event. Link scanners may run JS; explicit action reduces but does not eliminate risk. Never echo token, log body, save in browser storage or expose in error. If fragment delivery incompatible, reopen transport decision with redaction/no-referrer and tested safe alternative.

Invitation links reusable until expiry/revocation; not one-time password reset tokens. Exchange creates opaque independent guest session, random 32 bytes, store digest only, separate Secure HttpOnly SameSite=Lax host-only cookie; proposed one active guest context per browser cookie, opening another invitation replaces browser context and invalidates prior session in that browser without revoking grant or other devices. Explicit switch notice if unsaved edits; no account cookie overwrite. Guest session expiry no later than grant expiry, proposed 24h inactivity with no extension beyond grant; re-open valid link to resume confirmed values. Cookie name and CSRF token bootstrap/rotation pending exact contract; no localStorage/sessionStorage bearer. Multiple devices may exchange same valid grant; all derived sessions revocable. Guest logout revokes only current guest session and clears guest cache; registered logout independent; account switching never silently grants guest access. Invitation possession is bearer access, not proof of legal identity or nonrepudiation.

## AUTHZ-04 — Time and revocation rules
14-day signing deadline from activation. Invitation expires 7 days from issue, earlier active signing deadline/cancellation; no extension by exchange or resend. At now >= deadline deny active writes even before sweeper; last submission and cancellation use same lock. Finalizing/failure no new signature writes, final artifact not accessible until Completed. Proposed invitation read cutoff min(issue+7d, request deadline) until completion; no new signing resends outside active status. Separate final link expires 7 days from issue or purge earlier, read-only completed artifact; does not inherit signing deadline. Registered verified recipient final access retained until purge. Owner final-link reissue eligible expired final access, same recipient, Completed only. No automatic reminders. Guest grant and session checked against current generation, revoked flags, expiry, document lifecycle, purge and role on every authorized request, including range/mark requests. Revocation effective for new requests after commit; cannot recall delivered bytes, screenshot or guarantee interruption of already-open stream; proposed bounded stream size/duration and abort on detected revocation in Batch 03.

Resend transaction: lock document then recipient, verify owner, active eligible role/status, 60s cooldown and max 5 committed manual resends per recipient rolling 24h; allocate new grant generation, deactivate/revoke previous grant, revoke derived sessions logically through generation check (optional explicit timestamps), queue new delivery and activity atomically. Old sessions fail immediately on next action; saved signing draft and immutable submission unchanged. Signed signer replacement read-only; viewer remains viewer. Final reissue separate purpose/quota, same limits. Provider retry uses same grant generation/link and logical notification key, not new grant or extra owner quota; skip stale notification before send, already-dispatched obsolete email harmless because grant revoked. Cancellation/expiry/purge revoke all unfinished recipient access; completion closes invitation and produces separate final grants as part of publication/notification transaction. Guest link cannot be upgraded to final access. Use safe idempotent replay under current authority; do not return raw link.

## AUTHZ-05 — Schema and API reconciliation candidates
Existing recipient_grant/recipient_session support digest, generation and scope. Propose recipient_session.last_activity_at plus optional revoked_at reason code; grant current slot and generation enforced under document lock; session FK ties recipient and grant. Cookie selector and explicit context header/route contract to reconcile with current OpenAPI placeholder schemes, add guest logout/context selection endpoints only after review (do not silently change 45-operation inventory). Session exchange must distinguish invalid/expired/unavailable with generic external message, no enumeration. Require origin and approved CSRF bootstrap for exchange and logout, strict content type, request-size limits, rate limits from DOC-021; context header is selector not authority. Verify normalized email matching for Better Auth verified identities; no matching from editable PDF Email field. Exact email normalization policy and library account-link behavior tested. Document token digest/index and high-entropy generation, scope-dedup and logging redaction required. Protected image and original streams use server-authorized adapter, no public object URL; storage policy Batch 03.

## AUTHZ-06 — Mandatory verification
Test owner-as-signer and mixed roles, guest/account coexistence, verified/unverified email match, guessed or cross-document IDs for every API family, wrong field/mark/file ID, cancelled/expired minimal projection, submitted read-only, link expiry exact boundary, replacement and multiple derived sessions, final grant separation, active deadline races, purge and cache isolation, scanner GET no exchange/viewed side effect, fragment scrub and no token logs/referrers, idempotent resend and quota race, lost response, provider retries and obsolete email. Test access during Finalizing/failure and completion transition, protected streams/ranges and revocation limits. No actual security tests or token generation executed. Exact per-endpoint role/state/error matrix, generated Better Auth configuration, OpenAPI security and provider/storage details before G3. No runtime security claim.

## Decision request
AUTHZ-01 explicit actor contexts and deny-by-default; AUTHZ-02 permission matrix and scoped projections; AUTHZ-03 opaque digest-backed invitations and separate guest cookies, proposed fragment exchange and inactivity limit; AUTHZ-04 expiry/revocation, resend and final-only grants; AUTHZ-05 schema/API refinements pending reconciliation; AUTHZ-06 security verification. Next Batch 03 private storage and data protection. G3 pending.


Owner approved AUTHZ-01–06 without changes at `b1858ecb0a02758e824cfc5e42befa584c2559da`. [ADR-071–076](../decisions/ADR-071-076-document-authorization.md). Next [DOC-023](PRIVATE_STORAGE.md).


## Current reconciliation
[DOC-025](SECURITY_CONSOLIDATION.md) and ADR-089–093 govern current delegated security contracts, including 27 tables and 46 operations. Prior provisional implementation details remain conditional; no runtime verification.


## Narrow project-operator exception — CFG-07 (2026-12-11 IST)
Owner-approved direction: [CFG-01–10](../DEPLOYMENT_STRATEGY.md#runtime-product-limits) permits only the project owner to update global product limits and read their administrative history, subject to detailed authorization contract approval and tests. This is not general platform administration and grants no document access or cross-account privileges. Existing document actor policy remains unchanged. No endpoint enabled.

<!-- mudra-graph
[
  {
    "id": "DOC-022",
    "type": "document",
    "title": "Document authorization and guest access",
    "edges": [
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
        "to": "REQ-010",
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
        "to": "REQ-014",
        "type": "relates_to"
      },
      {
        "to": "REQ-015",
        "type": "relates_to"
      },
      {
        "to": "REQ-016",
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
      },
      {
        "to": "REQ-022",
        "type": "relates_to"
      }
    ]
  }
]
-->

## DEL v0.1 — recipient authorization amendment

Owner approved the account-deletion and account-bound recipient authorization direction in conversation, 2026-12-16 IST (2026-12-15 19:25:13 UTC). This approves product direction, not an exact technical contract revision, implementation acceptance or deployment. Supersedes verified-email-only account-recipient authorization in AUTHZ-01/02 and related lookup/test statements. Resolve verified account context, require exact persistent account-ID binding for requested recipient and document, then enforce existing role, lifecycle, revision and retention. Apply before counts, list filters and all direct reads/writes; never fall back to email-only access. Email remains delivery and initial identification data. On deletion detach former bindings, retain recipient records and document-bound evidence; re-registration never restores old rights. Candidate initial binding at activation to an already verified matching account; exact treatment of never-linked guests who later register remains proposed. Detached history remains guest-link-only; no automatic relink on resend. Guest grants, scopes, expiry and independent sessions unchanged; a current mailbox holder receiving a valid link remains a residual bearer-link risk. Ownerless sent requests have no owner-management actor; worker lifecycle processing continues. Same-origin architecture unchanged. Exact schema, association transitions and concurrency review pending.

## DEL v0.2 — proposed association transition refinement

Owner approved the DEL-C01–06 direction as presented at PR #92 commit 902e27128ec7a08a8910bc7fe2b8d0f14a153cd1 on 2026-12-16 IST (2026-12-15 19:31:20 UTC, conversation). This is not approval of the newly specified v0.2 contract or the Google confirmation adjustment below.

See DEL-P04/05 in [identity contract candidate](IDENTITY_AND_SESSIONS.md#del-v02--exact-identity-release-candidate-proposed). Bind existing verified recipient at activation, NEVER_LINKED remains guest-only for that request even if later registered, LINKED requires exact account ID, DETACHED remains guest-only after deletion. This simplifies historical and ordinary post-invitation account reassociation; it is a new explicit proposal, not an approved change to ordinary guest registration behavior. New invitations bind normally. No email fallback. Document-specific schema and ownerless handling required before activation.

## DEL v0.2 — exact approval

Owner explicitly approved DEL v0.2, DEL-P01–06 at `7dd09817f21e615cb82eb7d9b593af81bda2a054` on 2026-12-16 IST (2026-12-15 19:42:03 UTC, conversation). Prior proposal status superseded by exact direction approval; implementation and release acceptance remain separate. DEL-P04/05 association and ownerless lifecycle direction approved, including NEVER_LINKED guest-only for an existing request. No document migration or runtime access change in identity batch.
