# REL-AUTH-01 v0.1 — public authentication preview proposal

WP-0402 remains in acceptance under conditional G3. The current public listener serves project
information. The Oracle authentication runtime is private. The integrated runtime/evidence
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
| F-01 | Integrated runtime, MySQL TLS/grants, session/recovery/CSRF controls, AUTH-T22 quota isolation and the corrected AUTH-T20 private-host verdict. | Approved on 2026-12-15 IST at `cd2f47b` for private scope; public collector and provider deltas remain in the release review. |
| F-02 | Same revision. Approved API payloads, errors and roles, client parity, six-screen visual disposition and recorded accessibility evidence. Record residual observations individually. | Approved on 2026-12-15 IST at `cd2f47b`. |
| WP-0402 | Same candidate commit after F-01 and F-02. Record approval date, scope, checks and the residual public release requirements. | Approved and integrated via PR #57 on 2026-12-15 IST. |
| REL-AUTH-01 | Exact release commit, installed candidate config and artifact identities, staged host and rollback checks, downstream sink disposition, the hosted Resend delivery delta, conditional COST-01, and spam and account-deletion/retention disposition. Review release page copy with the public route list. | Proposed. Public application access requires its own owner approval. |
| WP-0403 | Verified WP-0402 closure and the existing entry requirements. Start with the approved configuration foundation planning scope from DOC-027. | Entry review next; existing prerequisites still apply. |

See the [reconciled acceptance matrix](../../docs/04-planning/IDENTITY_TEST_MATRIX.md#wp-0402-release-acceptance-reconciliation)
for the dependency order, evidence ownership and approval scope.


### WP-0402 closure — 2026-12-15 IST

Owner explicitly approved F-01 (private identity scope), F-02 (frontend contract and visual/accessibility parity), and WP-0402 closure on 2026-12-15 IST (08:50:52 UTC) at exact review revision `cd2f47bb922d8695568dcbe2b619193b4c4a1890`. [PR #57 approval](https://github.com/gouthammanigonda/mudra/pull/57#issuecomment-7729137767) and [merge into main](https://github.com/gouthammanigonda/mudra/commit/21abc6892660aba1a0cacb95985001110f52be2c) verified. Exact review CI: [foundation](https://github.com/gouthammanigonda/mudra/actions/runs/49496698978), [frontend](https://github.com/gouthammanigonda/mudra/actions/runs/49496699003), [private image](https://github.com/gouthammanigonda/mudra/actions/runs/49496699048), [preview rehearsal](https://github.com/gouthammanigonda/mudra/actions/runs/49496698982) all passed. Owner-operated private AUTH-T20, controlled rotation and credential readback retained; public log reopen regression passed in isolation. Prior six-screen visual disposition and VoiceOver remain owner-reported at recorded scope. Historical private log gap unrecoverable; no independent SSH, timer-scheduling or full workload proof.

REL-AUTH-01 remains proposed and unapproved. Before public application activation, resolve downstream collector/retention, effective staged proxy and artifact parity, missing hosted Resend application delivery delta, spam placement, manual deletion/retention and COST-01 free-usage disposition, staged rollback and release-path checks. Public listener remains information-only based on last evidence. No credential cleanup, paid provisioning, F-03 waiver, security exception or further feature scope approved. Conditional G3 remains unchanged. WP-0403 configuration foundation is next; reconcile approved CFG-R01–05/CR-003 review and isolated prototype PRs #47–48 against current main before integration, then implement under existing entry requirements. No document feature implementation or entry acceptance claimed.
