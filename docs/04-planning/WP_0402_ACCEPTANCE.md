# WP-0402 identity acceptance review

Review date: 2026-12-13 IST. Status: **open for remaining evidence and owner acceptance**. PHASE-004, conditional G3 under [DOC-028 v0.4](../03-architecture/ARCHITECTURE_READINESS.md#g3-final).

| Item | Exact revision |
| --- | --- |
| Authoritative planning baseline | [main `f22d5c4b74dbe2494326558ec3dc7ff04427051c`](https://github.com/gouthammanigonda/mudra/commit/f22d5c4b74dbe2494326558ec3dc7ff04427051c) |
| Current private acceptance candidate | [Draft PR #52 `bea15b016def33365a5dec02b67fbd2f9f7b1b66`](https://github.com/gouthammanigonda/mudra/commit/bea15b016def33365a5dec02b67fbd2f9f7b1b66) |
| Historical Oracle head | [Draft PR #52 `cfe4856cacd288b1c0448eb6771257c0571e60ef`](https://github.com/gouthammanigonda/mudra/commit/cfe4856cacd288b1c0448eb6771257c0571e60ef) |
| CI-tested merge and Oracle fixture image | [`53c1a55580d173347b28f630030d064cfaacb7e9`](https://github.com/gouthammanigonda/mudra/commit/53c1a55580d173347b28f630030d064cfaacb7e9) |
| Predecessor private backend image | [PR #51 `919eb6e180aaa39e2c0542b266c6873e3aeba3b9`](https://github.com/gouthammanigonda/mudra/commit/919eb6e180aaa39e2c0542b266c6873e3aeba3b9) |

## Integrated Oracle result and wrapper

The owner reported both `Integrated fixture disposal: PASS` and `INTEGRATED_ORACLE_IDENTITY_AND_CLEANUP_PASS` for the integrated image. The saved workstation wrapper matches the previously recorded SHA-256 `8f8f4864399c85ef085f2fbe7218596f464c79152dc5053025ed8f6489711c75`. Its SSH match receives the script on stdin. Inside the quoted remote command, `cat > "$script"` saves that stream and the subsequent `bash "$script" ... </dev/null` receives an empty stdin. This keeps Compose from consuming the script stream. The previous status incorrectly attached that redirect to the remote `cat`.

The extracted wrapper branch passed offline for **start, verify and stop** using a local stand-in for SSH. All three supplied scripts ran with the expected action arguments and no interactive stdin. The saved wrapper requires the inner integrated marker and verifies host teardown, baseline readiness, auth 404 and disposable database/account absence. Its outer success marker also requires a successful final exit and closure of the private database tunnel. The reported Oracle result is therefore consistent with the reviewed wrapper and remains owner-reported evidence for the pinned image. The offline check did not connect to Oracle. Preserve this result and the earlier managed MySQL and backend proxy evidence without repeating those suites.

## Proxy and logging reconciliation

Reviewed [the intended deployment requirements](../03-architecture/DEPLOYMENT_STRATEGY.md), [identity controls](../03-architecture/security/IDENTITY_AND_SESSIONS.md), [the private proxy](https://github.com/gouthammanigonda/mudra/blob/bea15b016def33365a5dec02b67fbd2f9f7b1b66/deploy/staging/hosted-identity.nginx.conf), the identity request boundary, and runtime logging. The repository still lacks an effective production identity vhost and downstream log configuration. The current standard staging image only exposes the private health service.

| Control | Private candidate evidence | Required for production AUTH-T20 |
| --- | --- | --- |
| TLS, host and upstream | Certificate-verified loopback HTTPS on 3443 with TLS 1.2/1.3 and loopback upstream on 3444. The proxy rejects a noncanonical Host with 421 and pins the upstream Host. The normal staging service has retained its auth 404. | Verify the effective hostname/certificate chain, listener and upstream access in a private rehearsal with the intended config. |
| Forwarding, origin and peer identity | The proxy replaces host, protocol and address forwarding, clears `Forwarded` and `X-Real-IP`, and the forged-forwarding foreign-Origin request returned 403. The application rate-limit key uses the socket peer. | Record the intended topology and quota behavior for clients sharing a proxy. A loopback hop gives all clients the same direct peer. Evaluate the approved anonymous quotas with two isolated browser sessions; trusted client-IP handling would need separate owner review. |
| Cache and cookies | Proxy caching is disabled. The private browser evidence covers secure cookies and the API supplies private no-store, no-referrer and nosniff for identity responses. The manual web runner's shell also applies no-store, no-referrer and nosniff. | Verify session cookie attributes and no cached or cross-user response through the effective ingress and any other cache layer. Keep only status, fixed route labels and attribute names in evidence. |
| Sensitive request data | Baseline Nginx logged a synthetic arbitrary path verbatim. The corrected fixture maps methods and routes to fixed labels and logs status. Request-specific raw Nginx error output is suppressed at the private vhost. The separate process log is retained. Checked query, path, method, Cookie, Authorization, CSRF and body canaries across allowed, refused and forced 502 requests. None appeared in the proxy or app logs. | Review effective access, error, application and downstream log destinations and retention. Apply the same synthetic canaries to ordinary requests and a controlled rejection and upstream failure. Preserve bounded operational logs and security/audit logging. |
| Application logging | Reviewed current entrypoints for Pino logging and the identity/recovery library logger settings. Startup and database results use fixed messages and migration counts. The library logger is disabled on both compositions. The private check inspected stdout/stderr alongside both Nginx streams. | Review effective runtime sinks for exceptions and request capture, as well as host journal and any collection layer. Retain sanitized verdicts only. |

**Private AUTH-T20 delta PASS locally. Production AUTH-T20 remains open.** The targeted local check used Nginx 1.26.3, the real isolated identity fixture and MySQL 8.4.9 with synthetic local data. The four React acceptance tests passed through this HTTPS proxy, and fixture listeners were closed after the run. The proxy recorded ready 204, wrong Host 421, foreign Origin 403, malformed authorization 400, unrecognized route 404, unrecognized method 400 and upstream unavailable 502. The separate React loopback smoke verified six fresh migrations, exact opt-in and port guards, TLS readiness, the built SPA and its asset, Host rejection, security response headers and Google start issuing a Secure state cookie. That smoke did not leave the private origin to contact a provider.

## Canonical HTML comparison

The canonical HTML files match between the planning baseline and PR #52. Compared the rendered candidate and [canonical screen reference](../../design-reference/index.html) at **1440 px and 390 px** using the pinned Chromium browser. The comparison used a fresh isolated React build, synthetic account/session responses, and locally pinned Archivo Black and Inter for the reference. Inspected all 12 side-by-side comparisons. Prototype review controls, labels and simulated actions were considered separately from product behavior.

| Screen | Observed alignment | Differences requiring disposition |
| --- | --- | --- |
| UI-001 Sign in | Split layout on desktop, single column on mobile, Mudra artwork, Google-first option, email/password fields and recovery link. | Shared hero spacing differs. Required-field labels and a separate password reveal control are visible. The primary CTA has no arrow. |
| UI-002 Register | Canonical heading, Google and four fields in the approved order, with the matching account navigation. | Separate reveal buttons, required markers and an inline password-policy hint change control placement and spacing. |
| UI-003 Verify email | Canonical title and mail panel, account email, 24-hour guidance and resend on an eligible session. | Smaller mail icon, white card and narrower resend treatment. Real confirmation and server-verified continuation replace the prototype's preview shortcut, and the label reflects the current verification state. |
| UI-004 Forgot password | Canonical reset title, email field, request CTA and return path. | Shortened helper text and no arrow treatments. The product confirms the request with the approved generic acknowledgement. |
| UI-005 Reset password | Canonical title and 30-minute copy, password and confirmation fields, and reset CTA. | Separate reveal buttons, password-policy hint, empty input placeholders and additional return link. Token-dependent invalid and expired states use approved runtime feedback. |
| UI-009 Profile | Settings layout, Profile/Appearance navigation, avatar, read-only email, verification status, save and change-password surface. | Current-tab styling and panel padding differ. The idle save action is disabled until an edit, sign-in methods replace the prototype password prompt, Appearance stays deferred and the documents sidebar destination is outside the isolated identity slice. |

**Owner visual disposition — APPROVED, 2026-12-13 IST (2026-12-12 23:19:18 UTC).** The product owner explicitly stated: “I approve the documented six-screen visual differences at bea15b0.” This approval applies only to the six documented rows above, on candidate `bea15b016def33365a5dec02b67fbd2f9f7b1b66` and this review's prior revision `03322c20121f2de6a0cde18600bc1bff1d153214`. The canonical HTML references remain unchanged; no new visual redesign, accessibility waiver, F-01/F-02 acceptance, WP-0402 closure or public activation is authorized. Material subsequent differences require review.

## Owner manual acceptance on private HTTPS

The 12 existing Chromium keyboard, accessibility-tree and reflow checks and the profile dialog Enter/Escape/focus-return check passed. VoiceOver spoken output and actual Google and email journeys through React remain to be observed. Run the following batch once. Use Safari with VoiceOver on a Mac and reuse the authorized test Google client and sending-only Resend account. Record PASS, FAIL or BLOCKED by item, the exact commit, the browser and macOS versions, and a short observation. Record only fixed paths, statuses and outcomes.

### Start the isolated React runner

1. Check out the current candidate as a separate worktree from your existing Mudra checkout and build using Node 24 and the pinned pnpm. The test endpoints are reachable only from the workstation running the browser.
   ```sh
   git fetch origin refs/pull/52/head
   git worktree add --detach ../mudra-wp0402-review bea15b016def33365a5dec02b67fbd2f9f7b1b66
   cd ../mudra-wp0402-review
   git rev-parse HEAD
   pnpm install --frozen-lockfile
   pnpm --filter @mudra/web build --mode identity-acceptance
   pnpm --filter @mudra/server build
   ```
2. Use a fresh disposable local MySQL 8.4 database called `mudra_test`. For a new Docker fixture, create a local 0600 file with `MYSQL_DATABASE=mudra_test`, a fixture-only `MYSQL_USER`, a disposable `MYSQL_PASSWORD` and a different disposable `MYSQL_ROOT_PASSWORD`. Keep the file outside the repo. The following publishes the database on workstation loopback only. If 3314 or the container name is in use, use an unused local port/name and update the runner settings. Preserve the existing staging and development databases.
   ```sh
   docker run -d --rm --name mudra-wp0402-owner-acceptance \
     --env-file /absolute/private/path/mysql-acceptance.env \
     -p 127.0.0.1:3314:3306 mysql:8.4
   ```
3. In the private runner environment file, use `PORT=3443`, `DB_HOST=127.0.0.1`, `DB_PORT=3314`, `DB_NAME=mudra_test`, the matching fixture `DB_USER` and `DB_PASSWORD`, `MUDRA_TEST_MODE=live` and `MUDRA_TEST_WEB=1`. Set `MUDRA_TEST_TLS_CERT` and `MUDRA_TEST_TLS_KEY` to paths for a locally trusted certificate with IP SAN `127.0.0.1`. Add the existing `MUDRA_TEST_GOOGLE_ID`, `MUDRA_TEST_GOOGLE_SECRET`, `MUDRA_TEST_RESEND_KEY` and `MUDRA_TEST_INBOX`. Use the existing Google Web application client with the exact redirect `https://127.0.0.1:3443/api/auth/callback/google`. The runner only sends to the configured controlled inbox. Keep the file and certificate key outside Git with mode 0600. Use the browser's normal certificate validation.
4. Once the local database starts, migrate it and run the test server. Open [private readiness](https://127.0.0.1:3443/api/v1/health/ready), then [Sign in](https://127.0.0.1:3443/sign-in). Pause if readiness fails or the browser reports a TLS error. At the end, stop the runner with Ctrl+C, stop only the fixture container created above, and close the disposable browser profiles.
   ```sh
   cd apps/server
   node --env-file=/absolute/private/path/identity-acceptance.env dist/entrypoints/migrate.js
   node --env-file=/absolute/private/path/identity-acceptance.env --import tsx tests/manual/identity-acceptance.ts
   ```

### Manual test sequence

| Check | Actions and expected result |
| --- | --- |
| Live Google cancellation and completion | Start at `/sign-in` in a clean browser profile. Select **Continue with Google** once and complete provider cancellation if Google offers a return to Mudra. Confirm `/sign-in?error=google_sign_in_failed` with no session. Re-enter and consent with the controlled test account. The existing mailbox rules determine whether `/dashboard` or restricted `/verify-email` is expected. Confirm one application session by checking the resulting destination and profile or restriction. If the provider has no cancellation return, record that outcome and retain the prior controlled backend cancellation evidence. Use a separate Google mailbox from the email/password test, or use a second fresh local fixture for the password flows to avoid account collision. |
| Live email verification | Register the configured controlled inbox. Confirm the app lands on `/verify-email` with the account still restricted. Open the newest delivered link in the same browser profile. Before clicking **Verify email**, check in a separate tab that the account is still restricted and the opened address no longer shows a fragment. Click **Verify email** and expect **Email verified** and **Continue to dashboard**. Record delivery and these outcomes only. |
| Live password recovery | Keep an authenticated test tab and open **Forgot password?** in another browser profile. Request a link for the controlled inbox and compare the on-screen response with a structurally valid synthetic unknown address. Both should show the same acknowledgement. Open the real delivered link and check the fragment is gone and the existing authenticated session still works. Enter a mismatched confirmation first for the accessibility observation, then use matching new test credentials and submit. Expect **Password reset**, the old authenticated tab to require sign-in after reload, the old password to fail and the new one to work. |
| VoiceOver and keyboard | Enable VoiceOver with Command+F5 or Accessibility settings. Use Control+Option+Right/Left to read the flow, Control+Option+Space to activate, and Tab/Shift+Tab for keyboard order. On UI-001 and UI-002, hear each field's name and required state, the reveal control, and a validation error when submitting incomplete fields. On UI-003 listen for explicit confirmation and the verified status. On UI-004 hear the generic acknowledgement. On UI-005 hear the confirmation mismatch and verify focus moves to that field, then hear the successful reset announcement. On UI-009 check the read-only email label and verification state. Open **Change password** with Enter, confirm the dialog name, check Tab and Shift+Tab stay inside, then press Escape and verify focus returns to **Change password**. Use the live journeys above to reach each real state. |
| Visual disposition | Complete: owner approved the six documented deviations at `bea15b0` on 2026-12-13 IST. Re-review only material subsequent changes. |
| Intended ingress and logs | Supply the intended effective proxy configuration and log sink details through an authorized private channel, with credentials and identifiers removed, or make them available in an authorized private rehearsal. Confirm the shared-peer quota posture or request a separately reviewed client-IP trust proposal if it fails. Public identity remains gated. |

Back-end Google linking, expiry and replay regressions and the previous Oracle identity and cleanup batch are already in the evidence register. The remaining client check uses only the approved identity surface. Send the exact revision, pass/fail results and applicable fixed paths only. Keep provider codes, email link URLs, account identifiers, cookies, tokens and other credentials private.

## Staging migrator TLS

**PASS, owner verified.** The [owner's recorded read-only verdict](https://github.com/gouthammanigonda/mudra/pull/53#issuecomment-7660933891) is `STAGING_MIGRATOR_TLS_PASS` for the existing staging migrator account through the authorized CA- and hostname-verified TLS tunnel. The check confirmed principal, negotiated TLS and the SSL account requirement. No repeated staging probe is needed.

## Owner live-client and accessibility disposition — 2026-12-13 IST

On candidate `bea15b016def33365a5dec02b67fbd2f9f7b1b66`, retain the [owner live React report](https://github.com/gouthammanigonda/mudra/pull/53#issuecomment-7661809100). The owner subsequently explicitly reported that VoiceOver is working (2026-12-12 23:22:43 UTC), superseding the earlier [ambiguous accessibility failure report](https://github.com/gouthammanigonda/mudra/pull/53#issuecomment-7661855475). Record native VoiceOver as **owner-reported working**, not independently executed or detailed per-screen acceptance evidence. The owner reports the live flows working and requests immediate public FE/BE deployment. Do not repeat successful journeys simply to collect redundant evidence; retain the outstanding individual assertions and provider cancellation limitation from the earlier report, and reconcile against existing tests. Browser/AT version and individual spoken-output observations were not supplied.

The owner authorizes prioritizing an authentication-only public preview deployment. This request does not establish that effective production ingress/logging, public provider configuration, deployment-specific safety prerequisites or F-01/F-02 acceptance have been verified. The private runner remains a test fixture, not a production entrypoint. Prepare a narrowly scoped same-origin preview release with real production configuration and existing zero-cost constraints; preserve the approved gates, document any required sequencing amendment and obtain the applicable exact-revision closure/release disposition before public activation. No deployment performed by this documentation change.

## Deployment-first sequencing request — 2026-12-13 IST

Owner direction (2026-12-12 23:32:39 UTC): pause Codex and resume the next session with resolution of the Oracle instance/deployment infrastructure, public domain and trusted HTTPS, then public FE/BE authentication preview. Prioritize initial authenticated app shell/dashboard screens and real API integration; resume FE/BE work in parallel and defer nonblocking acceptance follow-up rather than repeatedly interrupting infrastructure work. Upload/PDF preparation/editor remain the subsequent major feature slice. Owner intends to test authentication on the deployed environment.

**Requested sequencing change, not a gate closure.** Treat WP-0402 feature implementation as the reviewed candidate, with acceptance still open. Start deployment preparation independently of nonblocking functional retests; reconcile F-01/F-02 and effective production ingress, provider settings and security prerequisites before enabling public authentication. Do not expose the acceptance runner. Any acceleration of dashboard/supporting experience (roadmap WP-0407) or WP-0403 entry requires dependency review and a recorded sequencing amendment; a dashboard shell/empty state must not pretend document operations exist. Retain CFG-01–10 as the approved first WP-0403 foundation batch. No paid provisioning or security waiver. Separate public preview from final G5/G6 release. No merge or deployment performed at this checkpoint.

## Exact-revision approval checklist

| Item | Disposition |
| --- | --- |
| Current CI-tested merge revision | [`5607cbf087009bc6653562260cdf57eda38f2af5`](https://github.com/gouthammanigonda/mudra/commit/5607cbf087009bc6653562260cdf57eda38f2af5) with passing [engineering](https://github.com/gouthammanigonda/mudra/actions/runs/49034169380), [frontend](https://github.com/gouthammanigonda/mudra/actions/runs/49034169332) and [private image](https://github.com/gouthammanigonda/mudra/actions/runs/49034169329) workflows. |
| Historical engineering, component and private image CI | Historical success on the pinned Oracle image tree: [engineering](https://github.com/gouthammanigonda/mudra/actions/runs/49025935405), [frontend](https://github.com/gouthammanigonda/mudra/actions/runs/49025935335), [private image](https://github.com/gouthammanigonda/mudra/actions/runs/49025935428). |
| DB-TLS-05 and managed DB-TLS-06 | Retain existing schema equality and managed behavior evidence. |
| DB-TLS-04 and AUTH-T20 | Retain prior TLS and private proxy evidence, including the owner-reported integrated batch. Existing staging migrator verdict recorded. Private delta checks passed. Effective intended proxy and log sink evidence remains open. |
| F-01 security and identity | Attach the remaining deployed/private-rehearsal and applicable real-provider observations before the exact-revision gate decision. |
| F-02 API and frontend parity | Contract reconciliation, the approved Google throttle regression, and synthetic integrated frontend/backend checks are recorded. Visual disposition approved for the reviewed candidate; attach native accessibility and applicable live-client evidence. |
| WP-0402 | Obtain the owner's explicit F-01/F-02 and WP-0402 decision for `bea15b016def33365a5dec02b67fbd2f9f7b1b66` after the remaining evidence is recorded. Keep the reviewed candidate draft until the required evidence and integration review are satisfied. |

Both draft PR trees were checked for a clean combined merge after review. The health-only stage, conditional G3, and WP-0403 entry requirements remain in force. This report records evidence and pending decisions.

## Public authentication preview preparation — PUB-AUTH v0.1 (PROPOSED, 2026-12-14 IST)

Owner authorized proceeding with deployment preparation on 2026-12-14 IST. This is not approval of the specific new security mechanism below, F-01/F-02, WP-0402 closure or public activation. Main remains `f22d5c4`; private candidate `bea15b0`; retain the already reviewed evidence above. This supplement is a draft on PR #53, not a main update. No Oracle session or DNS/provider console was accessible in this execution; no host mutation or live test occurred.

### Source review and proposed implementation boundary

| ID | Proposed work and acceptance |
| --- | --- |
| PUB-01 | Separate production preview frontend build and production server entrypoint, reusing the reviewed identity routes and composition. Normal staging health-only service and acceptance modes stay isolated. Inspect the build for test fixture/inbox/provider bypasses. Mount only approved identity paths and protected verified placeholder/profile; no document operations or new visual design. Use stable independently generated server-only secret/key material across restarts, strict validated HTTPS origin and existing certificate-verified MySQL factory for both data and lock pools. Drain active identity/delivery requests before closing pools; fail closed on missing settings or schema readiness. |
| PUB-02 | **Security decision approved by owner; implementation and deployment verification pending:** public Nginx directly terminates TLS, overwrites a dedicated single-valued internal peer header with its socket remote address, strips untrusted forwarding headers, and connects only to a private loopback upstream. Production identity router accepts that header only from the explicitly configured trusted ingress boundary, rejects absent/duplicate/list/malformed values and normalizes one IP; never uses arbitrary X-Forwarded-For or Express global trust proxy. Isolate upstream from untrusted host workloads; if this cannot be demonstrated, stop activation and review stronger authenticated ingress. Preserve direct-peer behavior in private tests and all existing durable quotas; no policy limit increase. Alternative: shared loopback quota (unchanged router; all public clients share signup 10/hour and session read 120/minute, susceptible to denial of service); not recommended for public use. Verify two independent ingress peers, same-peer throttling, spoofed client headers, invalid/duplicate header denial, direct upstream isolation and Origin/CSRF regressions. |
| PUB-03 | Production Resend transport at fixed HTTPS endpoint, sending-only credentials, verified sender domain, link/open tracking disabled, no raw provider body/errors/logs, existing accepted/rejected/unknown classification and abort budget. No test inbox restriction in public production and no fallback to test sender. Verify non-owner controlled recipient, delivery, token fragment, generic failure, abort, ambiguous outcomes and quota exhaustion without charges. Google public redirect exactly `https://<approved-host>/api/auth/callback/google`; authorized domain/consent configuration must be verified. No new provider/dependency, no paid plan. |
| PUB-04 | Public hostname and trusted certificate, Nginx same-origin static SPA/API, no public DB/API upstream/fixture listeners. Fixed-label sanitized access logs, safe error and app log sinks, bounded retention; verify CSP/frame protection, no-store, no-referrer, nosniff, cookies and no cross-user cache. DNS ownership and mail DNS control must be confirmed, not inferred from a free dynamic DNS hostname. No public activation during private rehearsal. |
| PUB-05 | Build pinned artifacts off the Micro host; use existing resource restrictions, separate migration/runtime credentials and verified private DB. Preflight, source/CI readback, private effective-ingress canaries, measured resource headroom, safe rollback to health-only and appropriate exact-revision acceptance/release disposition. Public preview is not G5/G6 final release. No WP-0403 transition before its entry requirements. |

Existing review basis: DOC-021 v0.2 / SEC-03–05, DOC-027 v0.2 / ADR-094–098 and DOC-028 v0.4. Inspect `apps/server/src/entrypoints/api.ts` (health only), `apps/server/src/app/createApp.ts` (explicit identity injection), `apps/server/src/domains/identity/http-router.ts` (direct socket peer), `apps/server/src/domains/identity/core-admission.ts` (durable IP quotas), `apps/server/src/infrastructure/database/database.ts` (TLS pool factory), `apps/server/tests/manual/resend-transport.ts` (test-only inbox), `apps/web/src/app/App.tsx` and `apps/web/src/main.tsx` (acceptance-mode routes and fragment scrubbing). Source inspection is not implementation or runtime verification.

Provider prerequisites: [Google OAuth policies](https://developers.google.com/identity/protocols/oauth2/policies), [exact redirect URI](https://developers.google.com/identity/protocols/oauth2/web-server), [Resend sandbox/domain restriction](https://github.com/resend/resend-skills/blob/main/skills/resend/SKILL.md), [Resend tracking configuration](https://resend.com/blog/introducing-custom-tracking-domain). Resend's test address is not a public mail sender. Confirm a no-cost DNS delegation with necessary records and provider eligibility or stop and record the cost/scope conflict; do not purchase a domain.

### First authorized host checkpoint (read-only)

Execute via the existing owner-authorized Oracle SSH session; no credentials or IP addresses in the report. Do not install, restart, open ports, edit firewall rules or print environment/Compose expansion. Capture only status and resource summaries.

```sh
date -u
uname -m
free -m
df -h /
docker ps --format '{{.Names}} {{.Status}}'
docker stats --no-stream --format '{{.Name}} {{.MemUsage}} {{.CPUPerc}} {{.PIDs}}'
getenforce
systemctl is-active nginx
ss -ltnH '( sport = :80 or sport = :443 or sport = :3000 or sport = :3443 or sport = :3444 )' | awk '{print $4}'
for route in /api/v1/health/live /api/v1/health/ready /api/auth/get-session; do
  printf '%s ' "$route"
  curl --max-time 5 -s -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:3000$route"
done
```

Expected existing baseline: health-only loopback API ready/live 200 and auth 404, private acceptance ports absent, SELinux Enforcing; do not infer that from prior evidence. Redact any public IPs in listener output before sharing. Check cloud-side firewall/NSG and domain/provider account state independently in authorized consoles. If baseline differs, diagnose read-only before changing anything. Prepare source candidate separately from the exact reviewed private candidate; no merge or activation. PUB-02 and any material provider/domain or release changes require explicit review; PUB-01/03/04/05 preparation can proceed within approved scope without weakening security.

### PUB-02 v0.1 owner approval — 2026-12-14 IST

The owner explicitly approved PUB-02 v0.1 at [6ef1051](https://github.com/gouthammanigonda/mudra/commit/6ef1051745362db2ab686bf25b846c8ee8ea484d) on 2026-12-14 07:56 IST (02:26 UTC, conversation), and authorized production preview implementation preserving mandatory deployment and security gates. This approves the dedicated overwritten peer header only within the isolated trusted ingress boundary described above, not general proxy trust, increased quotas, public activation, F-01/F-02 closure or WP-0403 entry. If host isolation cannot be proven, stop activation and review stronger ingress authentication. Prepare a separate draft candidate from `bea15b0`; do not overwrite the reviewed private candidate. No new deployment/provider costs authorized.

### PUB-AUTH source candidate checkpoint — 2026-12-14 IST

Draft [PR #54](https://github.com/gouthammanigonda/mudra/pull/54), branch `deploy/identity-preview`, is based on the unchanged reviewed private candidate `bea15b0`. Source commits `bc549a5` and `d57c641` introduce the opt-in preview frontend mode, separate backend entrypoint, strict secret/origin configuration, shared TLS database pool options, trusted-loopback peer resolver and production Resend adapter, authored peer/config/mail/mode regression cases, a separate Docker build target and deployment notes. No new dependencies, API or schema contracts, visual reference changes or production activation. The default staging image and private acceptance modes remain unchanged in intent. Verified branch/PR readback and exact compare (two commits, 15 changed files relative to bea15b0); main remains f22d5c4. Local toolchain check found Node v22.16.0, no pnpm and no GitHub DNS from the execution container; pinned formatter/preflight and executable tests not run. Draft requires pinned formatting and CI, effective Nginx vhost/host isolation, provider and hostname configuration, real runtime and ingress tests, resource and rollback evidence and exact gate dispositions. No host access, public URL, merged source or test pass claimed. Do not treat draft #54 as accepted production software.

### PUB-AUTH pinned preflight and private ingress checkpoint — 2026-12-14 IST

PR #54 at `d57c641`: [frontend components](https://github.com/gouthammanigonda/mudra/actions/runs/49198729541) and [private staging image](https://github.com/gouthammanigonda/mudra/actions/runs/49198729445) succeeded; [engineering](https://github.com/gouthammanigonda/mudra/actions/runs/49198729454) failed exclusively at formatting, before later checks. Four new TypeScript files were flagged. No formatting gate waived. The local container still lacks Node 24/pnpm and GitHub DNS. On isolated commit `fb644e7`, [temporary pinned CI preflight](https://github.com/gouthammanigonda/mudra/actions/runs/49221232000) ran the repository's locked formatter, full preflight and ordinary build successfully (181 Vitest tests: 55 server, 114 web, 12 shared; boundary/type/lint checks also passed), plus the explicit preview frontend build. It then failed a later synthetic Nginx assertion after passing nginx -t, the protected-shell static HTML, CSS MIME, CSP and no-store checks. The old probe sent two conflicting Host headers on its wrong-Host request; corrected that ambiguity, added diagnostic milestones and made log-file/grep verification fail closed. This is a fixture correction, not an API or security-policy change.

Commit [309f75a](https://github.com/gouthammanigonda/mudra/commit/309f75a73bd7d120f3de898e3f4fbf81d2ecda4b) applies the formatter output from the CI logs to exactly those four files (one log-masked synthetic authorization assertion restored from the original source literal, requiring fresh normal CI). Removes the temporary workflow. Adds permanent targeted authentication-preview rehearsal CI, covering the loopback-only Nginx template with synthetic upstream/two peers and explicit Docker preview build/artifact separation/missing-config denial. Fresh normal [engineering](https://github.com/gouthammanigonda/mudra/actions/runs/49221508766), [frontend](https://github.com/gouthammanigonda/mudra/actions/runs/49221508806), [private staging](https://github.com/gouthammanigonda/mudra/actions/runs/49221508785) and [preview rehearsal](https://github.com/gouthammanigonda/mudra/actions/runs/49221508879) runs started; no completion claimed at this checkpoint. The template is not the live vhost and the synthetic upstream is not real MySQL-backed authentication; durable per-peer quota separation, startup/shutdown with verified TLS/schema, actual React CSP/browser behavior, production host isolation and logging, domain/provider eligibility, resource and rollback tests, and exact gate dispositions remain open. No Oracle access, public listener or deployment, new dependency, paid provisioning or WP-0402 closure.
