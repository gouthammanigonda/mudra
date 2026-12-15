# WP-0402 hosted closeout and approval packet

PHASE-004 continues under conditional G3. The identity runtime baseline is
[PR #57 at 4b37dc6](https://github.com/gouthammanigonda/mudra/pull/57/commits/4b37dc6a7809f6630743262ccc80322b3e5d34b0),
with four successful review workflows. The current PR head includes the owner-operated
Oracle evidence and the public log directory fix. Use that new head for the exact release
and closure decisions. Record hosted evidence and owner decisions before closing any gate.

The companion verifier passed 12 local fixtures covering matching values, drift, rollback
configuration changes, active/invalid container IDs, restrictive file permissions and symlink
rejection. Shell syntax and graph checks passed. These local checks do not establish the Oracle
host verdict or exercise a Docker daemon.

## Archived private audit commands

The corrected private audit and credential readback have passing owner-operated evidence.
Retain these commands for future regression work if the private host changes. They find
the private Nginx master's
one currently open access-log file and runs the pinned audit. If automatic discovery is ambiguous,
use the exact current `access_log` from the private unit's effective Nginx configuration as the
explicit argument to `verify-hosted-auth-t20.sh`. Skip a second run after a pass.

```bash
sudo bash -s <<'MUDRA_AUTH_T20'
set -euo pipefail
pid=$(systemctl show -p MainPID --value mudra-preview-nginx.service)
if [[ ! "$pid" =~ ^[1-9][0-9]*$ ]]; then
  printf '%s\n' 'AUTH_T20_BLOCKED PRIVATE_NGINX_INACTIVE'
  exit 1
fi
mapfile -t logs < <(
  find "/proc/$pid/fd" -maxdepth 1 -type l -printf '%l\n' |
    awk '/^\// && /\/[^/]*access[^/]*\.log$/ { print }' | sort -u
)
if (( ${#logs[@]} != 1 )); then
  printf '%s\n' 'AUTH_T20_BLOCKED SUPPLY_EFFECTIVE_ACCESS_LOG'
  exit 1
fi
bash deploy/preview/verify-hosted-auth-t20.sh "${logs[0]}"
MUDRA_AUTH_T20
sudo python3 deploy/preview/verify-preview-credentials.py
```

The corrected audit checks synthetic ingress responses, the access-log slice, preview-unit
journal and container log. The recorded pass covers those local sinks. The planned public
handoff still includes the configured collector inventory and field and retention review
if forwarding exists, and comparison to the existing PUB-02 guard. Prior reboot, renewal,
DB TLS and isolated upstream-failure evidence remains applicable to its recorded scope.

## Provider evidence

| Provider | Keep the recorded result | Resolve only this delta |
| --- | --- | --- |
| Google | Production client switch, host key comparison, private Google sign-in, Search Console ownership, verified branding and owner-confirmed production and branding publication. | Preserve the owner report and console evidence. No additional setup. Cover the public route once during the approved release smoke. |
| Resend | Verified domain, external receipt from a direct provider request, SPF/DKIM/DMARC, direct verification link, observed spam placement and host credential readback. Local identity flows and synthetic CI cover verified-email and recovery behavior. | Keep the application-to-provider receipt as a release delta only. Reuse an existing attributable result or cover it once in the approved public smoke. Confirm plan, headroom and tracking from the existing account evidence where available. |
| Retention and deletion | The information page states a manual support process and makes no unverified numerical retention promise. [Resend's published retention](https://resend.com/security/gdpr) is 30 days for email and log data on active Free, Pro and Scale accounts. | Confirm the applicable account plan, effective retention, and the preview operator's actual manual deletion process. Keep the spam-placement disposition separate from delivery. |

Share only the AUTH-T20 and credential verdicts and the missing provider or collector disposition.
Account identifiers, OAuth values, provider tokens, mail contents, and raw logs stay on the host.

## Credential recreation and rollback inventory

The recorded switch showed that changing `runtime.env` and restarting the systemd unit kept the
original container environment. That unit starts and stops the same Docker container.
The owner recreated it with the same pinned image, mounts and HostConfig, changed only the
two Google entries, and verified effective credentials and private sign-in. Retain that evidence.
Docker applies an `--env-file` when the container is created. [Docker run environment options](https://docs.docker.com/reference/cli/docker/container/run/#env).

For any later authorized rotation, use the reviewed host launch definition and exact immutable
image. Check that host networking stays behind the loopback guard. Preserve the existing
resource limits, runtime user, mounts and read-only settings. Use the protected env files at
container creation, keeping values out of command arguments and transcripts. Keep the old
container stopped as rollback through the change window. Compare the replacement's effective
values to the file and verify private readiness through the existing Nginx. If the switch fails,
restore the approved prior container and matching config together, then check the private
listener and the information-only boundary. Remain within the existing host and identities.

Use the **full ID** of the rollback container recorded during recreation. If the ID was lost,
list stopped containers from the current pinned image and resolve the exact old container
from the host recreation record. Run the same verifier with the resolved ID:

```bash
active_image=$(sudo docker container inspect --format '{{.Image}}' mudra-preview-api)
sudo docker container ls --all --no-trunc --filter status=exited --filter "ancestor=$active_image" \
  --format '{{.ID}} {{.Names}} {{.Status}}'
sudo python3 deploy/preview/verify-preview-credentials.py --rollback-id 'FULL_RECORDED_ROLLBACK_ID'
sudo find /etc/mudra-preview -maxdepth 1 -type f -name 'runtime.env*' \
  -printf '%m %u %p\n'
```

The verifier compares the exact active runtime file to the running container in memory. With
a rollback ID, it also compares immutable image IDs, mounts, HostConfig, process settings and
non-Google environment values. Only fixed verdicts are emitted. The inventory command lists
paths and permissions. Check backup candidates as root without printing their contents.

## Cleanup approval and procedure

Keep the rollback container and root-only backups until their exact disposition is authorized
and the agreed rollback window is closed. Record the full stopped container ID and each exact
backup path in the restricted operator record. Confirm the current private API is healthy,
the active ID is distinct, the old container is stopped, and rollback can now use the retained
reviewed image and current protected configuration. Remove only the approved stopped ID with
`sudo docker container rm "$rollback_id"`, without force or volume deletion. Verify it is absent
and the current API and information pages are healthy. [Docker container removal](https://docs.docker.com/reference/cli/docker/container/rm/).

Resolve each approved backup path separately. It must be a root-owned regular file under the
reviewed runtime directory, with a distinct device/inode from the active runtime file and
with no symlink in the selected path. Confirm the file is obsolete and contains no rollback
material still in use. Remove the single path with `sudo rm -- "$backup_path"` and verify the
path is absent. Keep the active env, database config, volumes, images and development OAuth
credentials. Record only a cleanup verdict and timestamp in project status. File removal does
not establish deletion from host snapshots. Handle any separately retained copies through
the existing retention procedure.

## Owner decisions

Use the [consolidated decision checklist](RELEASE.md#exact-approval-checklist) on the current
PR #57 head. Credential cleanup remains a separate disposition for the exact stopped
container ID and backup paths after the approved rollback window.

## Private log rotation and audit label reconciliation — 2026-12-15 IST

Owner-operated Oracle evidence at `2b72aad`: credential readback passed. First AUTH-T20 failed ACCESS_LOG_SAMPLE: worker held deleted rotated log, master held current empty log. Directory root:root 0750 and file mudra-nginx:adm 0640; worker write access failed. Owner changed only directory group to mudra-nginx and signaled master USR1. Worker write access and both process log destinations passed without restart. Second audit failed ACCESS_LOG_SAMPLE with nine rows present. Effective private map groups /api/auth/ under fixed /auth. Corrected private audit expects GET /auth 200 and POST /auth 400, preserving individual endpoint status probes and every other assertion. No deployed route map change. Prior deleted log content cannot be recovered by this procedure; historical logging gap remains. Corrected audit not yet run on host.

Verify one controlled rotation of only /etc/logrotate.d/mudra-preview, then confirm worker write access and matching current log descriptors and run corrected audit. Existing logrotate creates root:adm 0640; Nginx master reopens and assigns ownership to its worker; verify actual behavior. Check effective downstream collectors/retention. Proposed public release must ensure restricted worker traversal of the root-owned log directory after systemd startup/reboot and rotation; LogsDirectory alone does not establish correct permissions. Review and test exact release candidate before approval. No restart, credential changes, gate closure, release or main integration authorized.


### Corrected private AUTH-T20 and controlled rotation — 2026-12-15 IST

Owner-operated Oracle terminal evidence, 2026-12-15 13:41 IST (08:11:52 UTC rotation notice), exact detached companion revision `57469ce34173340b6a5f384b598c4bc6feafd224`: forced rotation of the dedicated private logrotate configuration succeeded; `LOG_ROTATION_ACCESS_PASS` and `AUTH_T20_HOST_PRIVATE_PASS TLS ROUTES METHODS CACHE ORIGIN UPSTREAM_GUARD ACCESS_JOURNAL_CONTAINER` reported. Earlier `PREVIEW_CREDENTIAL_READBACK_PASS ACTIVE_RUNTIME_ENV` at `2b72aad` retained. This establishes the corrected private-host script's route/status, header, anonymous-session, upstream denial and access/journal/container canary checks and one controlled rotation after the directory group correction. No credential change, restart or public ingress change reported. Historical deleted-log gap is not recovered. These are owner-provided terminal results, not independently executed SSH tests. No repeat of these successful checks required. Effective downstream collector coverage/retention, complete effective proxy parity and any missing hosted provider deltas remain to be reconciled; automatic timer scheduling after this change was not independently tested. Public release log-directory permissions must be corrected and tested on the release candidate, not inferred from private repair. F-01/F-02, WP-0402 and REL-AUTH-01 remain separate explicit owner dispositions; no closure, merge or public activation.
