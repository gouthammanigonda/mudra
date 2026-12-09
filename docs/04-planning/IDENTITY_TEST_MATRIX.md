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
| AUTH-T17 | F-02 | CI independent OpenAPI validation; core-http, recovery-http, profile-http, google-claims-feasibility | Four specs: domain API, core identity, recovery, and Google. HTTP tests assert selected payloads, error envelopes, statuses, headers and redirects. | [Main CI #252](https://github.com/gouthammanigonda/mudra/actions/runs/48226129333) passed at `e926744ae218ec58790ac06a4f8711847d6ce339`. Deployed behavior and full operation-by-operation reconciliation remain open. |
| AUTH-T18 | SEC-01/06, GA-01–04, F-01 | google-oauth-feasibility, google-claims-feasibility | Google claim rejection, state and PKCE, callback replay, account collision, restricted mailbox verification and provider token minimization | [CI #232](https://github.com/gouthammanigonda/mudra/actions/runs/48136339416) passed with synthetic Google and mail responses. Live Google and inbox evidence remains open under AUTH-T20. |
| AUTH-T19 | SEC-02/03/05, F-01/F-02 | password-change-guard, password-change-http | Controlled password change, eligibility, concurrency/reset serialization, failure limits, ambiguity, exact contract | Integrated; combined CI passed; public identity acceptance open |
| AUTH-T20 | SEC-02/04/06, F-01/F-02 | [Live identity acceptance](#live-identity-acceptance) | Live email, full browser auth, deployment/proxy/cache/CSRF acceptance | Blocked on an authorized HTTPS test origin, Google test configuration and real inbox delivery access. |
| AUTH-T21 | PROFILE-01/02, SA-01–03, F-02 | profile-http | Owned profile scope, explicit name-only update, CSRF and same-origin, session expiry after lock wait, no update to session clocks, rate limit | [CI #241](https://github.com/gouthammanigonda/mudra/actions/runs/48154624455) passed; exact tested tree merged in PR #31. Production activation remains gated. |
| AUTH-T22 | LINK-01A–05, F-01/F-02 | google-claims-feasibility | Verified credential, same-session callback, provider collision, expiry, reset race, session rotation and rollback, replay and idempotent retry | [CI #247](https://github.com/gouthammanigonda/mudra/actions/runs/48160284972) passed; exact tested tree merged in PR #32. Live provider and inbox open. |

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

Mailbox candidate [combined CI](https://github.com/gouthammanigonda/mudra/actions/runs/48128297376) passed at `206c2b7e725c12e90491ac56920594e331f2b954` including restricted third-party login, existing recovery bridge verification/replay, domain match, all seven invalid claims, stable subject/collision and zero advisories. Owner corrected stopping point 2026-12-08 IST (18:20:25 UTC, conversation): sequential execution only through WP-0402, not WP-0403. GA-01–05 approval retained; no new public routes or WP-0403 work. Next GA-04 isolated retention probe and GA-02 changed-email/profile preservation: use supported account create hook to clear nullable tokens, disable account update on sign-in and account cookie, use online access; reject changed provider mailbox by existing subject before account resolution. Verify returned DB rows contain null credentials and stable local profile, preserve prior mailbox/claims tests. Runtime and pinned preflight pending; no production activation. Explicit linking and profile public contracts still require their own review if material decisions are necessary.

GA-04 retention and GA-02 mailbox-change regression [full CI](https://github.com/gouthammanigonda/mudra/actions/runs/48129291615) passed on `1f7c9e22b6d3da7ad251ee3cb429280f2d0a6f16`: 66 Vitest, 27 identity scripts, three OpenAPI checks, graph 246/1173, zero reported advisories; all synthetic provider tokens cleared, returning profile stable, changed mailbox rejected. Next approved implementation GA-01/02/04: extract the verified provider configuration into internal google-provider.ts, optional explicit credentials in createIdentity, preserve pinned claim and retention regression through the real application identity factory. Exact subject comparison on returning identities, no incremental scopes, online access. No production configuration, public route or new dependency; GA-03 HTTP boundary not yet implemented. Test-only formatter scoped to changed files, remove before integration. F-01/F-02 remain open, stop at WP-0402.

GA-01–04 candidate extends AUTH-T18 with the controlled Express start/callback, fixed redirects, existing-session denial, signed state and concurrent replay, restricted mailbox re-entry, initial synthetic verification delivery and confirmation, and durable start admission. [Exact Google OpenAPI](../03-architecture/auth-google.openapi.json). Runtime, live Google and explicit linking disposition still pending at this checkpoint.

[Combined CI #232](https://github.com/gouthammanigonda/mudra/actions/runs/48136339416) passed at `a9b689197883e1084574cb9dea363d63aae7fa3f`, with the same tree on main merge `b12d6c5190b307b9c8f25192c7024db1023dd2d8`. Covers AUTH-T18 in the isolated composition and all prior identity regressions. The nine rejected claims include missing expiry and wrong authorized party. Initial verification was delivered to a synthetic mailbox and confirmed via the real application boundary. F-01/F-02, live provider/browser behavior and profile acceptance remain open.

## Live identity acceptance

Use the [approved WP-0402 acceptance scope](PROJECT_STATUS.md#wp-0402-google-link-contract-v01) on an authorized HTTPS test origin with the controlled identity routes. Register `<test-origin>/api/auth/callback/google` on the Google test project. Use test accounts, a controlled inbox and the approved mail transport. Supply provider secrets through the test environment's secret configuration.

| Check | Evidence to record |
| --- | --- |
| Google sign-in and cancellation | Browser returns from Google to the approved same-origin destination. A verified account reaches `/dashboard`, a restricted account reaches `/verify-email`, and cancellation uses the fixed failure redirect. |
| Explicit Google linking | Start with a verified password account, complete Google authorization in the initiating browser session and observe session rotation. Confirm that Google re-entry resolves to the same account. Check the approved failure redirect and absence of account changes when linking is cancelled. |
| Live mail | Record arrival and successful browser completion of verification and password reset using the controlled inbox. Opening a link alone must leave the account unchanged. |
| Deployed HTTP contract | Record applicable status codes, redirect paths, cookie attributes, cache policy and Origin/CSRF behavior through the test proxy. Review deployed logging for accidental credential or token capture. Keep only redacted evidence. |

Record the tested commit, browser, route and outcome for each check. Keep AUTH-T20 and F-01/F-02 open until the remaining acceptance evidence is recorded and reviewed.

### Run the backend checks on local HTTPS

The [loopback runner](../../apps/server/tests/manual/identity-acceptance.ts) serves the approved backend routes on `127.0.0.1` and restricts mail delivery to one inbox. Use a disposable, migrated MySQL 8.4 database named `mudra_test`. Keep the runner and database on the same machine as the test browser. Each runner restart creates new identity keys, so use a fresh database and browser session for a new acceptance run. A hosted reverse proxy still needs its own acceptance evidence.

1. In a Google OAuth test project, create a **Web application** client with the exact redirect URI `https://127.0.0.1:3443/api/auth/callback/google`. Add the controlled Google account as a test user. [Google OAuth configuration](https://developers.google.com/identity/protocols/oauth2/web-server)
2. Use a sending-only Resend key with the account's own controlled inbox. The runner uses `onboarding@resend.dev`, which Resend limits to the address associated with that account. Use the same address for the password account and the Google identity in the linking test. [Resend test sender restriction](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain)
3. Use a browser-trusted local certificate with IP subject alternative name `127.0.0.1`. Keep the certificate key and private env file outside the repository. Set `PORT=3443`, `DB_HOST=127.0.0.1`, `DB_NAME=mudra_test`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `MUDRA_TEST_TLS_CERT`, `MUDRA_TEST_TLS_KEY`, `MUDRA_TEST_GOOGLE_ID`, `MUDRA_TEST_GOOGLE_SECRET`, `MUDRA_TEST_RESEND_KEY` and `MUDRA_TEST_INBOX`. The TLS variables are paths to PEM files.
4. With Node 24 and the pinned dependencies installed, run from `apps/server`. Substitute your private env file path.

   ```sh
   pnpm build
   node --env-file=/absolute/path/to/test.env dist/entrypoints/migrate.js
   node --env-file=/absolute/path/to/test.env --import tsx tests/manual/identity-acceptance.ts
   ```

5. Open `https://127.0.0.1:3443/api/v1/health/ready` in the test browser and use same-origin requests from that tab. For JSON POSTs set `Content-Type: application/json` and `X-Mudra-CSRF: bootstrap` unless the endpoint requires the active session proof. Use the [core](../03-architecture/auth-core.openapi.json), [recovery](../03-architecture/auth-recovery.openapi.json) and [Google](../03-architecture/auth-google.openapi.json) contracts for exact outcomes. Callback destinations expose the approved redirect URL in the browser and may show the backend fallback response.

| Check | Local sequence |
| --- | --- |
| Sign-up and verification | POST `/api/auth/sign-up/email` with the controlled address, a name and a test password. Open the verification email in the same browser. Confirm the account is still unverified. Read `token` from the link fragment and POST `{token}` to `/api/auth/verification/confirm`. Verify the profile now reports `emailVerified: true`. |
| Link and re-enter | Read `data.csrfToken` from `GET /api/auth/get-session` with the bootstrap header, and use it as `X-Mudra-CSRF` on `POST /api/auth/google/link/start` with `{currentPassword}`. Navigate to `data.authorizationUrl`, consent, and inspect the profile for both sign-in methods. In a clean session, POST `{}` to `/api/auth/google/start`, follow the returned URL and confirm the profile has the same account ID. Repeat the start-and-callback sequence with consent cancelled and record the failure redirect. |
| Password reset | POST `{email}` to `/api/auth/recovery/request` and check the controlled inbox. POST `{token,newPassword}` to `/api/auth/recovery/confirm` using the token from the new link fragment. Verify the old password and existing sessions are rejected, then sign in with the new password. |

Use the browser network panel to check response metadata. Record only redacted outcomes and fixed redirect paths. The CI smoke starts the runner over HTTPS with synthetic settings and checks Google initiation and session-state cookie attributes. It does not contact Google or Resend.

### Credential-free local frontend integration (candidate)

This is a loopback-only development mode of the manual acceptance runner, not a production entry point. It uses the real identity router and MySQL, preserves HTTPS cookies, exact Origin checks, CSRF and rate limits, and never enables Google or sends mail. Use only synthetic accounts; email verification and recovery delivery cannot complete in this mode. Do not change a database row to simulate verification. Live acceptance above is still required.

Use a dedicated disposable `mudra_test` schema and a MySQL user granted privileges only on that schema. Do not point the runner at `mudra_dev` or production data. Run migrations with the same private environment file. On restart, the runner generates new keys; use a fresh disposable test database and browser session. Never drop a database containing work you want to preserve.

Set the private environment file as described above, with `MUDRA_TEST_MODE=local` and optional `MUDRA_TEST_WEB=1`. No Google or Resend secrets are required. `DB_PORT` is the local published Docker port (for example 3307); the container still listens on 3306. Use a browser-trusted certificate for 127.0.0.1 and keep the private key outside the repository.

From the repository root, build the frontend and backend with pinned dependencies:

```sh
pnpm --filter @mudra/web build
pnpm --filter @mudra/server build
cd apps/server
node --env-file=/absolute/path/to/test.env dist/entrypoints/migrate.js
node --env-file=/absolute/path/to/test.env --import tsx tests/manual/identity-acceptance.ts
```

With built-web mode enabled, open https://127.0.0.1:3443/ in the browser; relative /api requests share that HTTPS origin. Rebuild the frontend after changes (no Vite hot reload in this mode). Without built-web mode, the runner serves only the backend. Do not use the standard HTTP Vite proxy for secure-cookie acceptance.

Check readiness and signed-out session with certificate verification:

```sh
curl --cacert /absolute/path/to/cert.pem https://127.0.0.1:3443/api/v1/health/ready
curl --cacert /absolute/path/to/cert.pem -H 'X-Mudra-CSRF: bootstrap' https://127.0.0.1:3443/api/auth/get-session
```

Expect status OK and `{"data":null}` respectively. Use the approved sign-up/sign-in contracts with synthetic accounts; the account remains unverified and the applicable restricted UX must remain in force. Do not log cookie values, CSRF proofs or passwords. Candidate CI exercises the built web response, signup, password login, session lookup, disabled Google route and rejected cross-origin request. Actual CI and Mac browser results must be recorded separately; F-01/F-02 and AUTH-T20 remain open.

#### Local CLI evidence — 2026-12-09 IST

[PR #37](https://github.com/gouthammanigonda/mudra/pull/37) integrated at `4e09c1524fe64779d5b13fb41aa5be9d2fa0dab7`; the four changed files match the tested candidate. [Candidate CI #262](https://github.com/gouthammanigonda/mudra/actions/runs/48242271636) and [main engineering CI](https://github.com/gouthammanigonda/mudra/actions/runs/48244187168) completed successfully, including pinned preflight and the credential-free HTTPS smoke.

Owner-reported Mac CLI checks (not independently executed by the engineering agent; local git SHA not explicitly reported): disposable MySQL 8.4 schema migrated with six migrations; HTTPS signed-out session returned `{"data":null}`; synthetic signup returned a user with unverified email; password login and cookie-backed session read returned the same account, seven-day absolute expiry and a session-bound CSRF proof; missing logout CSRF returned 403 CSRF_INVALID; owner confirmed successful logout and old-cookie session lookup returning null. No credential, cookie, user ID or CSRF value retained in this record. The incorrect-password check has not been confirmed locally. Browser trust/UI behavior, live Google sign-in/linking/cancellation, live inbox verification/reset and deployment proxy acceptance remain unverified. F-01/F-02 and AUTH-T20 remain open.

#### Live provider evidence — 2026-12-09 IST

Owner reported browser-based loopback HTTPS acceptance with the configured Resend test inbox and Google test account: verification mail arrived, confirmation returned 200 and session reported verified email; recovery request returned the contracted 202, reset mail arrived, confirmation using the latest reset link returned 200, pre-reset browser session became unauthenticated, old password returned 401 and new password returned 200. A prior 422 resulted when the confirmation code was run in the wrong link tab; this is not evidence of expired-token or same-password rejection. Owner reported explicit Google linking redirected to /settings/profile?google=linked, logout succeeded, Google re-entry redirected to /dashboard, and the account ID matched the post-link stored ID with verified email. These are owner-reported manual observations; no provider credentials, tokens, account identifiers or private mail retained. Exact local git SHA and browser version not independently collected. Pre-link versus post-link ID comparison, cookie/session rotation evidence, cancellation, replay, read-only link opening, response headers, log inspection, frontend and deployment proxy acceptance remain outstanding; F-01/F-02 and AUTH-T20 remain open.

**Live Google cancellation follow-up — 2026-12-09 IST.** Owner removed the prior Google consent, repeated sign-in and cancelled authorization. Browser returned to the approved `/sign-in?error=google_sign_in_failed` destination; subsequent session read returned `data: null`. Live sign-in cancellation is confirmed by owner report. Linking cancellation and account/session preservation, live cookie/rotation/replay evidence, frontend and deployed proxy checks remain unverified.

**Loopback browser security follow-up — 2026-12-09 IST.** Owner reported repeated Google linking failure redirect (`/settings/profile?google=failed`) with same account, same session and continued authentication; this was an already-linked account and does not demonstrate first-time cancellation or first-link rotation. Previously confirmed verification link returned 422 on reuse within its nominal 24-hour lifetime. Previously confirmed reset link also returned 422, but the elapsed time may exceed its 30-minute lifetime: rejection is confirmed, not independent proof of consumption before expiry. An earlier reset confirmation attempt on the Google failure screen returned 400 with no fragment token; not a replay failure. Owner inspected the browser session cookie and confirmed HttpOnly, Secure, SameSite=Lax, Path=/ and host 127.0.0.1. These are owner-reported observations, not independently executed checks; exact local commit/browser version remain to be collected. No secret values retained. Next: cross-origin HTTP rejection, response headers and safe logging; outstanding live rotation and read-only link evidence, frontend and hosted proxy acceptance remain open. F-01/F-02 and AUTH-T20 remain open.

**Origin and response metadata follow-up — 2026-12-09 IST.** Owner reported loopback curl POST `/api/auth/sign-out` with `Origin: https://untrusted.example`, bootstrap header and no session cookie returned 403 INVALID_ORIGIN, generic message, request ID and JSON. Authenticated browser GET `/api/auth/get-session` returned 200 and non-null data. Both responses had `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, JSON media type and request ID. This is local owner-reported evidence for these two routes only, not a credentialed cross-origin browser attempt or hosted proxy check. No token or request ID values retained. Response field projection and log inspection remain pending.

**Session projection follow-up — 2026-12-09 IST.** Owner confirmed authenticated GET `/api/auth/get-session` exposes exactly data keys user, session and csrfToken, user keys id, name, email and emailVerified, and session key expiresAt. Only field names were inspected/reported; no raw credential fields or values were recorded. This confirms the expected field projection for this response, not a comprehensive leak scan. Local terminal log inspection and deployment logging acceptance remain open.

**Fresh reset lifecycle follow-up — 2026-12-09 IST (corrected after owner rechecked Network).** Owner reported no request logs visible in the running local server terminal; source inspection confirms no general request-access logging in the runner. No observed leak, but production log redaction remains unverified. Owner reported authenticated session read 200 after opening a reset link. Owner initially reported first confirmation 200 but explicitly corrected this to 422 LINK_UNAVAILABLE; the immediate replay request was not executed by the supplied script. Successful fresh-link consumption, read-only non-consumption and immediate replay are therefore not demonstrated by this attempt. Whether the link was actually the newly issued link is unverified. Earlier successful reset and session revocation evidence remains valid. Initial verification-link opening, first-time Google link rotation/cancellation, local SHA/browser identification and frontend/hosted proxy acceptance remain outstanding. Owner-reported local observations only; no credentials or tokens retained. F-01/F-02 and AUTH-T20 remain open.

**Reset diagnostic — 2026-12-09 IST.** Owner confirmed latest reset email received around 16:31 IST and correct fragment present (length 24; value not retained). Read-only disposable MySQL query showed a RESET_PASSWORD gate issued 11:01:49 UTC, expiry 11:31:49 UTC, consumed 11:05:40 UTC; at 11:15:16 UTC it was consumed but not expired. The database metadata does not prove the particular browser token matched the gate, nor that the subsequent password mutation committed. Both attempted new and previous passwords returned 401 AUTHENTICATION_FAILED. Exact initial reset response and password update remain unresolved; inspect credential modification metadata and session count without exposing identifiers, hashes or secrets. No destructive repair, new reset request or login retries recommended pending diagnosis. AUTH-T20 and F-01/F-02 remain open.
