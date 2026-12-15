# REL-AUTH-01 v0.1 — public authentication preview proposal

WP-0402 remains in acceptance under conditional G3. The current public listener serves project
information. The Oracle authentication runtime is private. The integrated runtime/evidence
baseline is [ce6b312](https://github.com/gouthammanigonda/mudra/commit/ce6b31297cd39a7f8f563214748f9bd46adf3c26).
The release review revision is the commit containing this runbook and the exact ingress, service,
retention, renewal and page files. Record its full SHA at approval.

## Hosted AUTH-T20 delta

Keep the [implemented controls and prior evidence](../../docs/04-planning/WP_0402_ACCEPTANCE.md#proxy-and-logging-reconciliation).
The owner reported private readiness, host isolation, grant/TLS policy, bounded logs, renewal,
reboot recovery and a sign-in query canary. The current owner report confirms hosted production
Google sign-in, domain and brand verification, and production OAuth and branding publication.
Preserve the recorded provider and email evidence. Run the following delta once on the existing
approved Oracle SSH session. It uses the already-running private listener and synthetic requests.
It reads the current access-log slice, the preview-unit journal and the container log. It never
prints raw log lines, request headers, runtime configuration, or response bodies.

From the exact review checkout on the host, confirm the unit and live access-log path locally.
Use the path from that unit's effective Nginx configuration. Share only the printed verdict.

```bash
sudo systemctl is-active mudra-preview-ingress.service mudra-preview-api.service mudra-preview-nginx.service
sudo ss -ltn '( sport = :443 or sport = :14443 or sport = :13001 )'
sudo bash deploy/preview/verify-hosted-auth-t20.sh /absolute/path/to/current-private-access.log
```

Expected listener readback is public IPv4 443 and IPv4 loopback only for 14443/13001.
If a log rotates during the check, repeat the audit sample once. Check the effective logrotate,
journald and any active downstream collector for coverage and retention. If logs are forwarded,
check the forwarded view for the same synthetic marker using the approved operator interface.
The machine-readable host marker covers only access, journal and container sinks. It does not
disposition an unreviewed downstream collector or authorize release. Run the upstream-unavailable
case on the release candidate's disposable loopback rehearsal only. Preserve the already-working
runtime. Compare exact overwrite/strip directives and the effective worker identity to the
approved PUB-02 guard, including an ordinary local workload's inability to connect directly.
Authenticated cookie and cross-user cache assertions from the real MySQL/Chromium CI are
retained for the exact runtime. Confirm any missing hosted delta once in the private route using
an authorized test account, with no cookie values, tokens or account data in the evidence.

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
new service while it is inactive. Keep the current image, provider credentials, certificate lineage,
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
| F-01 | Reviewed integrated identity revision and runtime source. AUTH-T22 window-aware same-account denial and independent account control, session/recovery/CSRF evidence, and focused AUTH-T20 host verdict. | Pending host evidence and explicit owner disposition. |
| F-02 | Same revision. Approved API payloads, errors and roles, client parity, six-screen visual disposition and recorded accessibility evidence. Record residual observations individually. | Pending explicit owner disposition. |
| WP-0402 | Same candidate commit after F-01 and F-02. Record approval date, scope, actual checks and residual release gates. Candidate integration is separate from integration into main. | Pending exact-revision owner acceptance. |
| REL-AUTH-01 | Exact release commit, installed candidate config and artifact identities, host/delivery/rollback checks, PAYG allowances under conditional COST-01, and spam placement and account-deletion/retention disposition. Review release page copy with the public route list. | Proposed. Public application access requires its own owner approval. |
| WP-0403 | Verified WP-0402 closure and the existing entry requirements. Start with the approved configuration foundation planning scope from DOC-027. | Gated. |

See the [reconciled acceptance matrix](../../docs/04-planning/IDENTITY_TEST_MATRIX.md#wp-0402-release-acceptance-reconciliation)
for the dependency order, evidence ownership and approval scope.
