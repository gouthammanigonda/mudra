# WP-0402 identity acceptance review

Review date: 2026-12-13 IST. Status: **open for remaining evidence and owner acceptance**. PHASE-004, conditional G3 under [DOC-028 v0.4](../03-architecture/ARCHITECTURE_READINESS.md#g3-final).

| Item | Exact revision |
| --- | --- |
| Authoritative planning baseline | [main `f22d5c4b74dbe2494326558ec3dc7ff04427051c`](https://github.com/gouthammanigonda/mudra/commit/f22d5c4b74dbe2494326558ec3dc7ff04427051c) |
| Integrated candidate | [Draft PR #52 `cfe4856cacd288b1c0448eb6771257c0571e60ef`](https://github.com/gouthammanigonda/mudra/commit/cfe4856cacd288b1c0448eb6771257c0571e60ef) |
| CI-tested merge and Oracle fixture image | [`53c1a55580d173347b28f630030d064cfaacb7e9`](https://github.com/gouthammanigonda/mudra/commit/53c1a55580d173347b28f630030d064cfaacb7e9) |
| Predecessor private backend image | [PR #51 `919eb6e180aaa39e2c0542b266c6873e3aeba3b9`](https://github.com/gouthammanigonda/mudra/commit/919eb6e180aaa39e2c0542b266c6873e3aeba3b9) |

## Integrated Oracle result and wrapper

The owner reported both `Integrated fixture disposal: PASS` and `INTEGRATED_ORACLE_IDENTITY_AND_CLEANUP_PASS` for the integrated image. The saved workstation wrapper matches the previously recorded SHA-256 `8f8f4864399c85ef085f2fbe7218596f464c79152dc5053025ed8f6489711c75`. Its SSH match receives the script on stdin. Inside the quoted remote command, `cat > "$script"` saves that stream and the subsequent `bash "$script" ... </dev/null` receives an empty stdin. This keeps Compose from consuming the script stream. The previous status incorrectly attached that redirect to the remote `cat`.

The extracted wrapper branch passed offline for **start, verify and stop** using a local stand-in for SSH. All three supplied scripts ran with the expected action arguments and no interactive stdin. The saved wrapper requires the inner integrated marker and verifies host teardown, baseline readiness, auth 404 and disposable database/account absence. Its outer success marker also requires a successful final exit and closure of the private database tunnel. The reported Oracle result is therefore consistent with the reviewed wrapper and remains owner-reported evidence for the pinned image. The offline check did not connect to Oracle. Preserve this result and the earlier managed MySQL and backend proxy evidence without repeating those suites.

## Proxy and logging reconciliation

Reviewed the [fixture Nginx configuration](https://github.com/gouthammanigonda/mudra/blob/cfe4856cacd288b1c0448eb6771257c0571e60ef/deploy/staging/hosted-identity.nginx.conf), [identity router](https://github.com/gouthammanigonda/mudra/blob/cfe4856cacd288b1c0448eb6771257c0571e60ef/apps/server/src/domains/identity/http-router.ts), [log checker](https://github.com/gouthammanigonda/mudra/blob/cfe4856cacd288b1c0448eb6771257c0571e60ef/deploy/staging/verify-hosted-identity-logs.py), [DOC-021](../03-architecture/security/IDENTITY_AND_SESSIONS.md) and [DOC-027](../03-architecture/DEPLOYMENT_STRATEGY.md) against the private results.

| Control | Verified fixture behavior | Remaining evidence for intended deployment |
| --- | --- | --- |
| HTTPS, reachability and upstream | The private proxy binds `127.0.0.1:3443` with TLS 1.2/1.3 and forwards to `127.0.0.1:3444`. Curl validates the fixture certificate. The normal health-only service stays on loopback and returns 404 for auth. | Review the intended effective vhost, certificate/hostname chain and listener/upstream configuration through an approved private rehearsal. Verify the public identity routes remain gated during review. |
| Origin and peer identity | Nginx replaces the forwarding values and clears `Forwarded`. The router constructs internal requests from the configured origin and uses the direct socket peer for rate-limit identity. The forged-header foreign-Origin probe received 403. | Record how the intended proxy path assigns the peer used for admission and test shared-proxy behavior where applicable. With the current router, clients behind one loopback proxy share that direct-peer address. A client-IP trust change would need its own reviewed configuration and regression. |
| Sensitive access and error logs | The fixture's access format uses method, normalized URI path and status. Private app, access and proxy error logs passed marker checks for synthetic query, cookie, authorization, CSRF and body data. | Review the effective access, error, application and downstream log settings. Confirm arbitrary paths and representative rejection and upstream failure logs do not expose request data. Fixture `$uri` can still contain an unrecognized supplied path, and `crit` is an error threshold rather than a redaction guarantee. |
| Cookie and cache boundary | Prior private browser evidence covers secure session cookies and no cross-origin identity action. The router applies private no-store, no-referrer and nosniff. | Confirm the intended proxy preserves the applicable cookie and security headers and does not cache or leak identity responses. Capture only outcomes from a bounded rehearsal. |

AUTH-T20 private fixture evidence is recorded. The repository contains the reviewed private fixture, and the currently available evidence does not show the intended deployment's effective ingress and logging configuration. Production AUTH-T20 approval remains open. Use the intended configuration privately for the remaining focused checks. Synthetic canaries and sanitized verdicts are sufficient for this review.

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

The visual comparison is complete. The owner can accept the recorded differences for this revision or request specific corrections before approval. The canonical files and runtime screens were preserved.

## Accessibility and applicable live providers

All six candidate screens passed at both viewport sizes for no horizontal overflow, an exposed Chromium accessibility-tree heading and primary action, and keyboard Tab reachability with focus-visible state. The profile password dialog opened with Enter, closed with Escape and returned focus to its trigger. These targeted observations complement the existing 320 px/desktop axe and browser results in the [identity matrix](IDENTITY_TEST_MATRIX.md). Native screen-reader spoken output remains unverified.

| Remaining pass | Record once, on the private candidate |
| --- | --- |
| Native assistive technology | With VoiceOver/Safari or the agreed supported equivalent, check reading and focus order across UI-001–005 and UI-009. Hear labels, required and validation feedback, announcements for verification/recovery and status changes, and dialog name, navigation and focus restoration. Record browser/assistive technology version and any failing screen or state. |
| Live Google client | Reuse the authorized test account and approved client in the private environment. Record one React handoff, clean cancellation/re-entry, safe fixed return and resulting session state for the relevant mailbox case. Retain earlier backend linking and mailbox evidence. |
| Live email client | Reuse the authorized provider and inbox. Record a React verification and recovery request, actual delivery and explicit confirmation/reset through the private origin. Check that opening the link is read-only and that its fragment is scrubbed. Retain earlier backend expiry, replay and session-revocation evidence. |

## Read-only staging migrator TLS check

With the existing authorized MySQL tunnel, verified certificate DNS, and the **existing staging migrator** credentials, run the following locally. The user supplies the password interactively. The pipeline emits a verdict only and leaves the account, configuration and database intact.

```bash
set -o pipefail
mysql --protocol=TCP --host="$MUDRA_DB_TLS_DNS" --port="$MUDRA_DB_TUNNEL_PORT" \
  --ssl-mode=VERIFY_IDENTITY --ssl-ca="$MUDRA_DB_CA_FILE" \
  --user="$MUDRA_STAGING_MIGRATOR" --password --batch --raw --skip-column-names \
  --execute="SELECT CURRENT_USER(); SHOW SESSION STATUS LIKE 'Ssl_cipher'; SHOW CREATE USER CURRENT_USER();" |
  awk -v principal="$MUDRA_STAGING_MIGRATOR" '
    NR == 1 { identity = (index($0, principal "@") == 1) }
    $1 == "Ssl_cipher" && NF >= 2 { tls = 1 }
    /[[:space:]]REQUIRE[[:space:]]+SSL([[:space:]]|$)/ { policy = 1 }
    END {
      if (identity && tls && policy) print "STAGING_MIGRATOR_TLS_PASS";
      else { print "STAGING_MIGRATOR_TLS_UNVERIFIED"; exit 1 }
    }'
```

The executing workspace had no forwarded Oracle SSH identity or configured staging migrator access. Prior fixture migrator success and real staging runtime-account readback are retained separately. A stronger or different existing account policy can be reviewed using a redacted verdict.

## Exact-revision approval checklist

| Item | Disposition |
| --- | --- |
| Engineering, component and private image CI | Verified success on the pinned PR #52 tree: [engineering](https://github.com/gouthammanigonda/mudra/actions/runs/49025935405), [frontend](https://github.com/gouthammanigonda/mudra/actions/runs/49025935335), [private image](https://github.com/gouthammanigonda/mudra/actions/runs/49025935428). |
| DB-TLS-05 and managed DB-TLS-06 | Retain existing schema equality and managed behavior evidence. |
| DB-TLS-04 and AUTH-T20 | Retain prior TLS and private proxy evidence, including the owner-reported integrated batch. Attach the existing staging migrator TLS verdict and intended proxy/logging review. |
| F-01 security and identity | Attach the remaining deployed/private-rehearsal and applicable real-provider observations before the exact-revision gate decision. |
| F-02 API and frontend parity | Contract reconciliation, the approved Google throttle regression, and synthetic integrated frontend/backend checks are recorded. Attach the visual disposition, native accessibility and applicable live-client evidence. |
| WP-0402 | Obtain the owner's explicit F-01/F-02 and WP-0402 decision for `cfe4856` / `53c1a55` and any subsequent corrected revision. Keep the reviewed candidate draft until the required evidence and integration review are satisfied. |

The health-only stage, conditional G3, and WP-0403 entry requirements remain in force. This report records evidence and pending decisions.
