# REL-AUTH-01 v0.1 — public authentication preview

**Live, 2026-12-15 IST.** The product owner approved the exact review revision
`10180f6e69d2347da428e61335d155e9c237fd60` in [PR #60](https://github.com/gouthammanigonda/mudra/pull/60),
including the manual account-deletion workflow and one synthetic application email to the
existing support inbox. [Public sign-in](https://mudra-goutham.duckdns.org/sign-in) ·
[Deployment evidence](#public-deployment-evidence--2026-12-15-ist).

WP-0402 is accepted under conditional G3. The public authentication listener serves the
approved identity-only preview; the Oracle backend remains guarded and loopback-bound. The integrated runtime/evidence
baseline is [ce6b312](https://github.com/gouthammanigonda/mudra/commit/ce6b31297cd39a7f8f563214748f9bd46adf3c26).
The release review revision is the commit containing this runbook and the exact ingress, service,
retention, renewal and page files. Record its full SHA at approval.

## Hosted AUTH-T20 evidence

The owner ran the corrected private audit at `57469ce34173340b6a5f384b598c4bc6feafd224`
and reported `LOG_ROTATION_ACCESS_PASS` and `AUTH_T20_HOST_PRIVATE_PASS`. The earlier
`PREVIEW_CREDENTIAL_READBACK_PASS ACTIVE_RUNTIME_ENV` at `2b72aad` covers the current running
container. The private route, headers, anonymous-session, direct-upstream denial and
access/journal/container canary checks passed. Retain the [audited host evidence](HOST_CLOSEOUT.md#corrected-private-auth-t20-and-controlled-rotation--2026-12-15-ist)
and prior reboot, renewal, grant/TLS and browser evidence. Those checks need no repeat.

The corrected audit expects the deployed private vhost's fixed `/auth` label. The proposed
public vhost keeps its existing fixed route labels. The private canaries cover their sampled
local sinks. The recorded journal bounds and dedicated logrotate policy establish local
retention configuration, and the controlled rotation verifies successful private reopening.
The record gives no inventory or forwarding policy for a downstream collector. Confirm
whether those sinks are forwarded before activation. If forwarding is present, review the
actual collector's route, retention and sanitized fields. A vendor agent warning alone gives
no evidence of forwarding. Compare the exact effective public vhost and worker identity
against the existing PUB-02 guard during staged release review.

Google branding, production credentials and private sign-in have recorded evidence.
Resend domain verification, direct external delivery with SPF/DKIM/DMARC and intact link,
and the running container's provider values are recorded. The receipt was from a direct
provider request. The private application's production Resend path has no attributable
received-message record. Reuse one if available, or cover that delta in the authorized
release smoke alongside the remaining plan, tracking and deletion disposition. Keep the
observed spam placement visible to the owner. [Provider evidence and scope](HOST_CLOSEOUT.md#provider-evidence)

## Proposed rollout and rollback

Use the same origin and verified certificate. Preserve the existing information pages, verification
file, and browser-facing privacy and terms at their URLs. The proposed release copy updates the
preview description and provides sign-in and registration links. The identity deployment is
limited to the existing account flows, profile, and verified dashboard placeholder. The public
allowlist excludes health, fixture and future document routes. TLS still terminates at Nginx and
the dedicated approved worker can reach the existing guarded loopback backend.

A dedicated guarded Nginx service takes over the existing public 443 listener from the information
service. Compared with editing the running information service, this leaves its static-only config
intact and makes rollback a service handoff. The handoff can briefly interrupt HTTPS. Verify unit
ordering, root-owned staging directories, log sink and rotation, and certificate reload for the
new service while it is inactive. Every service start applies `root:mudra-nginx` and mode
`0750` to the release log directory before checking the Nginx configuration. The master retains
directory ownership and workers can traverse it for reopen. The isolated regression starts
with a root-only directory, applies the unit's startup step and verifies that the unprivileged
worker can reopen and append to the rotated log. Keep the current image, provider credentials, certificate lineage,
DNS, firewall and DB in service. The separate approved OCI worker account is `mudra-nginx`
(UID 997 in the recorded ARM host evidence). A different effective UID or widened guard needs review.

Before approval, use a disposable loopback rehearsal of the release vhost with a separate PID,
certificate fixture and nonproduction upstream. Compare reviewed route behavior and use harmless
synthetic request data. Stage production files only in the reviewed host change window:

- `nginx.release.conf` at `/etc/mudra-auth-release/nginx.conf`.
- `mudra-auth-release.service` in the systemd local unit directory. Keep it inactive until handoff.
- `mudra-auth-release.logrotate` in `/etc/logrotate.d/mudra-auth-release`, and the certificate reload
  script as executable in the existing Certbot renewal deploy-hook directory.
- Candidate release HTML, the existing local stylesheet and byte-exact verification file in
  `/srv/mudra-auth-release/information`. Copy the already verified frontend artifact from the
  pinned private image to `/srv/mudra-auth-release/web`. Review only filenames and image digests.
- Run `systemd-analyze verify`, `nginx -t` with the separate prefix and config, and `logrotate --debug`.
  Compare effective base URL, exact bind, TLS lineage, API allowlist and worker guard. Check that
  the existing information service is enabled and serving, and record both service names.

Only after the owner approves the exact release and evidence, stop the information listener,
start the new service, confirm 443 is owned solely by that service, and run external route and
header checks. Then run one synthetic public sign-in/session/logout and check that Google
verification file, private readiness, bounded logging and disabled external health remain
correct. Use the existing successful provider evidence for prior setup, and verify only
release-path deltas. After successful checks, persist the new service and disable the former
listener. Retain the known-good information config for rollback. On any failed check,
stop and disable the release ingress and start and enable the prior information-only service.
Prove the three pages and verification file still serve and that public auth and health are
again denied. Verify private readiness separately. Leave the stable DNS and existing private
runtime in service.

## Exact approval checklist

| Decision | Exact evidence required | State |
| --- | --- | --- |
| F-01 | Integrated runtime, MySQL TLS/grants, session/recovery/CSRF controls, AUTH-T22 quota isolation and the corrected AUTH-T20 private-host verdict. | Approved on 2026-12-15 IST at `cd2f47b` for private scope; public collector and provider deltas are resolved for the approved release scope in the deployment evidence below. |
| F-02 | Same revision. Approved API payloads, errors and roles, client parity, six-screen visual disposition and recorded accessibility evidence. Record residual observations individually. | Approved on 2026-12-15 IST at `cd2f47b`. |
| WP-0402 | Same candidate commit after F-01 and F-02. Record approval date, scope, checks and the residual public release requirements. | Approved and integrated via PR #57 on 2026-12-15 IST. |
| REL-AUTH-01 | Exact release commit, installed candidate config and artifact identities, staged host and rollback checks, downstream sink disposition, the hosted Resend delivery delta, conditional COST-01, and spam and account-deletion/retention disposition. Review release page copy with the public route list. | Approved and deployed on 2026-12-15 IST. See the deployment evidence below. |
| WP-0403 | Verified WP-0402 closure and the existing entry requirements. Start with the approved configuration foundation planning scope from DOC-027. | Isolated foundation merged in PR #59; entry/activation prerequisites still apply. |

See the [reconciled acceptance matrix](../../docs/04-planning/IDENTITY_TEST_MATRIX.md#wp-0402-release-acceptance-reconciliation)
for the dependency order, evidence ownership and approval scope.

## Inactive Oracle staging evidence — 2026-12-15 IST

Staged the release Nginx config and public files from `51dc9a004c10ad53ebb28a59e7fe603514e10b05` using the existing Oracle access. The live service continued to serve the information-only site, including the byte-exact Google verification file. No authorization service was installed or activated. The release unit, rotation policy and renewal hook are in the isolated staging copy. `systemd-analyze verify` accepted the staged unit with unrelated monitoring-agent file-mode warnings. The logrotate dry run found no live release log to rotate. The previously verified reopen regression remains the rotation evidence.

- Exact Nginx config SHA-256 `b629d1e316e0b905c5a4ed6e7e4925e772b19cfd9f2b65c78af4b22e7f1ea681`. Exact-path `nginx -t` passed on the host. The worker account and effective nftables guard both identify UID 997. The application listener remains on `127.0.0.1:13001` and rejected a direct unprivileged request.
- Copied frontend files from the existing ARM64 `mudra-preview-api` container image `sha256:1686fb5da695e6c2d40b50b4f887377303850e8030f5e26251fda575ab164645`. The sorted SHA-256 file-manifest digest matched before and after staging as `ba771e80fc0119cc472b3cf138cc3505a76e0e638e4c22978e8e4c7af6cd2f62`. The checked local ARM64 CI archive for `f530104539b1308bac0af7b165b57e9ae350a680` passed all five recorded SHA-256 checks. Its ten ordered RootFS diff IDs match the running image exactly. The archive's recorded image ID differs from the loaded image ID. Comparing that source revision with accepted main across the server, web, shared packages, lockfile and Dockerfile found changes only in two test files. This establishes matching filesystem layers and source input parity at that scope.
- A loopback TLS rehearsal passed for the release pages, an actual frontend asset, the information and verification files, header replacement, and denial of health, fixture and future document routes. A second loopback run against the existing guarded backend returned HTTP 200 for `/sign-in` and for JSON `/api/auth/get-session` with the existing bootstrap header. Health remained HTTP 404. Both temporary listeners were stopped. The public information-only external verifier passed after staging. A live service handoff, public browser sign-in and rollback have yet to run.
- The active local OCI monitoring-agent Fluentd configuration file was empty. The inspected rsyslog configuration had no matching active forwarding directive, and `systemd-journal-upload` was inactive. The local logrotate timer was active. Confirm tenancy-side collectors and retention before treating the sink inventory as complete.

Before the exact release approval, reconcile tenancy-side logging, obtain the COST-01 free-usage and delayed billing readback, and record Resend plan, headroom, tracking, spam placement, hosted application receipt and the operational deletion/retention disposition. If no attributable receipt exists, include the one synthetic receipt check in the owner-approved release smoke as specified above. Keep the public service inactive until the documented approval. No private acceptance suite, Google configuration or database change was repeated.

## Public release checklist — 2026-12-15 IST

The owner approved the remaining operational dispositions in this checklist at `10180f6e69d2347da428e61335d155e9c237fd60`. Current results and remaining cost follow-up are recorded in the [deployment evidence](#public-deployment-evidence--2026-12-15-ist).

| Item | Disposition |
| --- | --- |
| Release files and artifact | The inactive staging evidence above and green CI on PR #60 at `77161bc3d0e25e46494d4fc8edd777f07423bf70` are retained. Release config, service, hook, route list, page copy and binary inputs are unchanged by this evidence update. |
| Collector and host retention | SSH readback confirmed persistent journald with 128 MiB maximum use, 2 GiB keep-free and 32 MiB runtime maximum use, forwarding to local syslog, and inactive `systemd-journal-upload` and `systemd-journal-remote`. The preview container uses Docker `json-file` with `5m` and two files. The dedicated private proxy rotates daily and at `5M`, with five rotations. The release access log has the same bounds. In the subscribed Hyderabad region, the root compartment has no children and shows only `_Audit`, with no custom or service logs and no agent configurations. This inventory and the host readback found no configured OCI application-log collector. Oracle retains OCI control-plane Audit records for 365 days. [Oracle Audit retention](https://docs.oracle.com/en-us/iaas/Content/Audit/Tasks/settingretentionperiod.htm). |
| Resend usage and privacy | Signed-in Usage showed Free, 15 of 3,000 monthly emails, 0 of 100 daily, and disabled transactional pay-as-you-go. The Mudra domain offered new tracking-subdomain setup, with both click and open tracking unchecked. No provider setting changed. Resend publishes a 30-day Free-plan window for sent email and logs, no dashboard or API deletion for individual sent messages, and a limited provider erasure request process. [Provider retention and erasure terms](https://resend.com/security/gdpr#how-long-is-data-retained). |
| Resend release-path receipt | Resend shows delivered messages with Mudra's application reset and verification subjects, distinct from its direct production email tests. The support inbox contained three Mudra password-reset messages in the inbox, with the latest at 05:04 IST on December 15. This confirms inbox placement for those messages. The earlier direct-provider spam placement remains historical evidence. The approved single live application reset request reached Inbox at 19:18:16 IST; see deployment evidence. No repeat receipt needed. |
| COST-01 | Console readback on Dec 15 IST showed SGD 0.00 in posted Dec 1–15 UTC costs, with daily rows through Dec 14 and the normal billing lag. Hyderabad is the home and only subscribed region. Root inventory shows one A1 Flex at 1 OCPU and 6 GB (at most 744 OCPU-hours and 4,464 GB-hours in a 31-day month), one Always Free E2.1 Micro, and three Always Free 47 GB boot volumes (141 GB total). No additional block volumes or boot/block backups were listed. The database is `MySQL.Free`, labeled Always Free, with 50 GiB storage, expansion disabled and one-day automatic backup retention. These allocations fit Oracle's documented free compute and boot/block storage allowances. The active root monthly budget is SGD 1 with a 100% Actual Spend alert. Notification delivery at threshold is untested because no threshold was reached. Review posted usage again after billing lag. Any charge or ineligible usage stops rollout. [Oracle free allowances](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm). |
| Manual account deletion | Owner previously confirmed the manual support route. Oracle shows one-day automatic MySQL backup retention, with point-in-time recovery, soft delete and cross-region copy disabled. The owner approved the operator workflow below, including checking known exports and reapplying eligible deletions after restore. Self-service deletion UI/API remains deferred. Local security logs remain subject to the size and rotation bounds above. |
| Exact release approval and handoff | Approved at `10180f6e69d2347da428e61335d155e9c237fd60`; deployed and smoke passed at 19:19:48 IST. The previous information service configuration remains available for rollback; no rollback needed. See deployment evidence. |

### Approved manual account deletion operator workflow

Accept requests through the published support address. Verify control of the account with the established identity process before acting. Escalate ambiguous ownership, dependencies, or any retention hold. Never request passwords or verification links. Keep the case identifier, disposition and timestamps in restricted operator records.

Use the reviewed private maintenance path and check exact account ownership and dependencies before the operator executes any destructive action. Revoke active sessions and outstanding reset or verification access, remove the active account and its scoped identity data, and verify that the old credentials and links no longer work. Record which data remains in backups or security records, how it expires, and how restored data will be checked against the deletion record before access is restored. Forward qualifying provider erasure requests through Resend's documented support process. Use a synthetic account for any rehearsal. This workflow does not authorize unreviewed database deletes or establish unverified retention periods.

## Public deployment evidence — 2026-12-15 IST

- Exact owner-approved review `10180f6e69d2347da428e61335d155e9c237fd60` passed the recorded CI checks before activation. Independently verified workflow results at that review: [engineering foundation](https://github.com/gouthammanigonda/mudra/actions/runs/49553187306) and [authentication rehearsal](https://github.com/gouthammanigonda/mudra/actions/runs/49553187128). The staged files came from `51dc9a004c10ad53ebb28a59e7fe603514e10b05`. The checked ARM64 archive source remains `f530104539b1308bac0af7b165b57e9ae350a680`. Verified existing backend image `sha256:1686fb5da695e6c2d40b50b4f887377303850e8030f5e26251fda575ab164645`, frontend manifest `ba771e80fc0119cc472b3cf138cc3505a76e0e638e4c22978e8e4c7af6cd2f62`, and release Nginx config `b629d1e316e0b905c5a4ed6e7e4925e772b19cfd9f2b65c78af4b22e7f1ea681` were retained. Installed the reviewed unit, logrotate policy and certificate renewal hook. The first immediate readiness request met the listener while it was still starting. The bounded readiness check passed before external validation.
- Public Chromium at the existing HTTPS origin loaded the Mudra frontend. Google sign-in through the live callback reached the verified dashboard. Profile settings loaded the signed-in profile, and sign-out returned to `/sign-in`. External same-origin bootstrap returned the expected anonymous session result. Information and authentication pages returned HTTP 200, including the exact Google verification file bytes.
- Submitted exactly one reset request through the live frontend to the approved support inbox. The application acknowledged the request. Gmail recorded delivery to **Inbox** at 19:18:16 IST (13:48:16 UTC). No password or provider credential was changed. The message body and reset link were excluded from the evidence.
- External probes denied both health endpoints and the sampled unpublished document, configuration, fixture and developer routes. Public TCP connections to database ports 3306/33060 and internal ports 13001/14443 were denied. The backend and private preview remained loopback-bound. Sixty sampled release access entries matched the fixed-label format. The backend was running with `OOMKilled=false`.
- After the mandatory smoke passed at 19:19:48 IST (13:49:48 UTC), enabled `mudra-auth-release.service` and disabled `mudra-information.service`. Exactly one HTTPS listener owned port 443. The previous information configuration remains available for the documented rollback. No rollback was needed. The existing API and ingress guard remain active. No reboot or forced renewal was run.
- COST-01 retains the verified existing allocation and SGD 0.00 pre-release posted-cost readback. No paid provisioning or provider upgrade was performed. Follow-up billing review remains due after at least one normal posting cycle, from **2026-12-16 19:20 IST**. Check later postings again if they do not yet cover the release window. WP-0403 configuration endpoints and migrations remain unmounted and inactive.


### WP-0402 closure — 2026-12-15 IST

Owner explicitly approved F-01 (private identity scope), F-02 (frontend contract and visual/accessibility parity), and WP-0402 closure on 2026-12-15 IST (08:50:52 UTC) at exact review revision `cd2f47bb922d8695568dcbe2b619193b4c4a1890`. [PR #57 approval](https://github.com/gouthammanigonda/mudra/pull/57#issuecomment-7729137767) and [merge into main](https://github.com/gouthammanigonda/mudra/commit/21abc6892660aba1a0cacb95985001110f52be2c) verified. Exact review CI: [foundation](https://github.com/gouthammanigonda/mudra/actions/runs/49496698978), [frontend](https://github.com/gouthammanigonda/mudra/actions/runs/49496699003), [private image](https://github.com/gouthammanigonda/mudra/actions/runs/49496699048), [preview rehearsal](https://github.com/gouthammanigonda/mudra/actions/runs/49496698982) all passed. Owner-operated private AUTH-T20, controlled rotation and credential readback retained; public log reopen regression passed in isolation. Prior six-screen visual disposition and VoiceOver remain owner-reported at recorded scope. Historical private log gap unrecoverable; no independent SSH, timer-scheduling or full workload proof.

At WP-0402 closure, REL-AUTH-01 was still proposed and unapproved. That historical release state is superseded by the public deployment evidence dated 2026-12-15 IST. No credential cleanup, paid provisioning, F-03 waiver, security exception or further feature scope was approved. Conditional G3 and WP-0403 activation prerequisites remain unchanged.

### Documentation closeout — 2026-12-15 IST

REL-AUTH-01 v0.1 was owner-approved at exact review `10180f6e69d2347da428e61335d155e9c237fd60` and the public authentication smoke passed on 2026-12-15 at 19:19:48 IST (13:49:48 UTC), as recorded by the host operator in [PR #60](https://github.com/gouthammanigonda/mudra/pull/60), evidence revision `8739af5d8025872e7450d08925a066fa89d11cd5`. The frontend and authentication API are available on the same HTTPS origin; this is an identity-only preview, not a complete production e-signature release. The prior information-only configuration is retained for rollback. The private database, health, fixture and unpublished routes remain inaccessible in the recorded external probes. One approved application recovery email reached the support inbox. Manual account deletion is an approved support workflow; self-service UI/API implementation is deferred to future scope review. No paid resources were added according to the deployment record. COST-01 post-release billing readback is due from 2026-12-16 19:20 IST, and must cover the release window; check again if posting lags. The budget alert is not a hard cap and its delivery remains untested. No additional public route, credential cleanup, paid use, gate waiver, or deployment automation is authorized by this closeout.

WP-0403 configuration foundation PR #59 was merged into main at `eb32dad855d60b88ade3e70cc609e365c340a6b0`; exact candidate `60749b4d68f957d15a01d96ad95149c0dbda2fad` passed [engineering CI](https://github.com/gouthammanigonda/mudra/actions/runs/49546769025), including the disposable MySQL smoke and independent OpenAPI validation. This is integrated but isolated code: configuration routes and migrations remain unmounted/unregistered in production. WP-0403 entry/activation prerequisites and applicable F-03 remain binding. No document feature completion or entry acceptance is inferred from the merge.
