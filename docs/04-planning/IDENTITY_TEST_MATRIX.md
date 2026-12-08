# WP-0402 — Identity test traceability matrix

Revision v0.1 — evidence register, 2026-12-08 IST. Not a new governing requirement or final acceptance. [DOC-021](../03-architecture/security/IDENTITY_AND_SESSIONS.md), [DOC-028](../03-architecture/ARCHITECTURE_READINESS.md), approved core/recovery contracts and [CI workflow](../../.github/workflows/ci.yml) govern. IDs below are local traceability labels, not new graph nodes. Test paths relative to `apps/server/tests/integration/`. Evidence: [session security main](https://github.com/gouthammanigonda/mudra/actions/runs/48016311343); [reauth candidate](https://github.com/gouthammanigonda/mudra/actions/runs/48017195436). Results apply only to those revisions. Reconciled candidate CI passed at 0434546832077d89a132dccd9013ceb0f091b998 (run 48020289780); PR #22 merged, main verification pending.

| ID | Requirement / decision | Script(s) | Assertion / expected behavior | Evidence |
| --- | --- | --- | --- | --- |
| AUTH-T01 | SEC-01/03 | identity-schema, identity-core | Reviewed schema, registration, valid/invalid login, cookie scope, expiry, logout | Main passed |
| AUTH-T02 | SEC-03, CORE-01–03 | core-http | Existing cookie cannot authenticate failed login or be reused by successful login; distinct session ID/token digest; independent logout | Main passed |
| AUTH-T03 | SEC-03 | session-clock | 7-day absolute, 24-hour idle, inconsistent timestamp denial, passive reads, eight concurrent touches | Main passed |
| AUTH-T04 | SEC-03 | session-clock | Expiry and revocation during real row-lock wait cannot revive session; other session unchanged | Main passed |
| AUTH-T05 | SA-01–03 | verification-resend | Admitted resend touches exact session; createdAt/expiresAt unchanged; invalid, limited, capacity/shutdown/expired requests and dispatch do not touch | Main passed |
| AUTH-T06 | SEC-04 | account-csrf, core-http | Session-bound proof, cross-session/user/origin rejection, key rotation, no passive touch | Main passed |
| AUTH-T07 | SEC-04/05 | identity-boundary, identity-transport, recovery-transport | Allowed routes only, request/header/encoding/body validation, no raw bypass, trusted peer | Main passed |
| AUTH-T08 | SEC-05 | rate-limit, login-admission | Durable concurrency, quotas, restart, cleanup, one-time success refund | Main passed |
| AUTH-T09 | SEC-02, CR-002 | token-gate, recovery-bridge, recovery-expiry | Latest-only digest gate, expiry, one concurrent claim, replay/purpose/account isolation, reset revocation | Main passed |
| AUTH-T10 | SEC-02, CR-002 | recovery-security, recovery-lock-loss | Lock contention/loss, cross-account rejection, consumed claim retained, no stale password write | Main passed |
| AUTH-T11 | SEC-02/05 | recovery-request, recovery-capacity | Generic acknowledgement, bounded capacity, delayed provider, overrun and drain | Main passed; timing sample not production proof |
| AUTH-T12 | SEC-02, HTTP-REC-01–04 | recovery-delivery, recovery-http | Fixed fragment links, safe DTOs, recipient binding, scanner denial, confirmation limits, revocation | Main passed; fake transport |
| AUTH-T13 | SEC-02, CORE-01 | signup-verification | Initial bound delivery, shared quota, replacement, provider failure | Main passed; fake transport |
| AUTH-T14 | SEC-04/05 | identity-composition | Distinct keys, wiring and shutdown | Main passed |
| AUTH-T15 | SEC-01/02/03/06 | reauth-feasibility | Wrong password/cross-origin denied, password change, old and other sessions revoked, distinct replacement, unrelated account unchanged | Combined candidate passed; merged |
| AUTH-T16 | SEC-03/06 | reauth-feasibility | Observe aged session with correct current password; actual 200 | Prior candidate passed; policy RA-01 approved; implementation pending |
| AUTH-T17 | F-02 | CI independent OpenAPI validation | All three specs valid, selected real HTTP envelope/status assertions | Main passed; not exhaustive runtime schema compliance |
| AUTH-T18 | SEC-01/06, F-01 | google-oauth-feasibility, google-claims-feasibility (partial) | Google verified/unverified claims, state/redirect, collision and explicit link reauth | Open |
| AUTH-T19 | SEC-02/03/05, F-01/F-02 | password-change-guard, password-change-http | Controlled password change, eligibility, concurrency/reset serialization, failure limits, ambiguity, exact contract | Integrated; combined CI passed; public identity acceptance open |
| AUTH-T20 | SEC-02/04/06, F-01/F-02 | Not implemented | Live email, full browser auth, profile permissions, deployment/proxy/cache/CSRF acceptance | Open |

Each script has multiple assertions. No percentage coverage claim. Tests run in disposable MySQL 8.4 with synthetic fixtures; isolated library calls and local Express HTTP requests are not live deployment or independent penetration testing. Update evidence with exact commit/run when behavior changes; preserve failures and skipped cases. F-01/F-02 remain mandatory before identity acceptance.

Guard evidence (AUTH-T19 partial): [CI](https://github.com/gouthammanigonda/mudra/actions/runs/48027591845) passed eligibility, session binding, aged proof, rotation, reset serialization and physical lock-loss rollback at 3eacb958e8130743465ce0ae6d65d0365ff3d33b. HTTP, quota, reverse race and ambiguity acceptance remain open; combined CI pending.

HTTP evidence: [normal candidate CI](https://github.com/gouthammanigonda/mudra/actions/runs/48040560167) passed on 20a7b1f13b48d3e60ad9dd82d74996b25fe03ece; exact route, quota/refund, safe errors, rotation and shutdown covered. Additional final security regression pending; not public acceptance.

Final regression preflight failed only on HTTP test formatting (48084948373); added runtime cases not executed. Prior full preflight CI 48084709577 passed. RT-01 reset-link invalidation proposal and Google feasibility prerequisites in [project status](PROJECT_STATUS.md#identity-reset-link-amendment); no new acceptance claimed.

RT-01 approved at 5a7ddd47a143a4b7ce96515da320ee4c35e4526b; planned gate revocation, two race orderings, rollback, delivery and purpose/account isolation checks. Latest expanded regression retry 48085988281 failed formatting only, runtime not executed.

RT-01 final candidate [CI](https://github.com/gouthammanigonda/mudra/actions/runs/48087507769) passed on 539710a86dd6260fe652a391b620fde17368eba0; all added guard and HTTP assertions executed. Combined latest-main CI pending; no production or live provider claim.

PR #24 merged at `a09748cca078ec9b7075c4d5ce4849ead778e873` after [combined CI](https://github.com/gouthammanigonda/mudra/actions/runs/48089105656) passed on `f37de66bc1df8cc6929cd3538ab65f536b8ede15` (62 Vitest, 25 identity integration scripts, three OpenAPI validators, graph 246/1173, zero reported advisories). Verified merged tree has zero differences from tested candidate. RA-01–04 and RT-01 integrated, including preflight section 22; no public activation or F-01/F-02 closure. Post-merge main CI pending. Next Google OAuth feasibility PR #26, then safe linking/profile under approved scope.

AUTH-T18 initial Google probe [CI](https://github.com/gouthammanigonda/mudra/actions/runs/48089543390) passed authorization initiation/state/PKCE and direct ID-token denial; nonce absent, signed claim exchange and collision/linking tests open. Combined CI pending.

AUTH-T18 [raw callback CI](https://github.com/gouthammanigonda/mudra/actions/runs/48091578470) failed five invalid provider-claim cases; positive identity/replay/collision assertions reached/passed. Guarded getUserInfo with pinned exported verifyGoogleIdToken and strict profile validation under feasibility, all negative assertions retained. Runtime pending; F-01/F-02 open.

Guarded Google claim feasibility [full CI](https://github.com/gouthammanigonda/mudra/actions/runs/48092621996) passed on `5cbb1f0ced8c0fe0a964205b73b5bde320097971`: 62 Vitest, 27 identity integration scripts, all seven negative claims rejected, stable subject, replay and collision passed, three OpenAPI validators, graph 246/1173, zero advisories. Pinned formatter 48092607431 also passed; normal CI checked actual source, so no formatted-source substitution needed. Remove temporary workflow; exact tested TS unchanged. No live provider or production acceptance.
GA-01–05 proposed in [status](PROJECT_STATUS.md#google-auth-contract-v01); mailbox verification, token retention, public HTTP, explicit linking and live provider evidence remain open.

Owner explicitly approved Google authentication contract v0.1 GA-01–05 exactly as proposed at `f4f5e12e76c5983360074a786ea0821225c7cfdc`, 2026-12-08 IST (18:17:37 UTC, conversation). Guarded server authorization-code flow, independent verified claims, authoritative mailbox classification and restricted verification, controlled Google start/callback, minimal provider data, no implicit linking; explicit linking remains disabled until separately reviewed. Sequential execution through WP-0403 within approved scope, mandatory verification at each checkpoint; no public mount before acceptance, paid provisioning, new UI/schema/dependency or waiver of F-01/F-02/F-03. Implementation and verification pending.
