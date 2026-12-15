# WP-0402 hosted closeout and approval packet

PHASE-004 continues under conditional G3. The candidate under review is
[PR #57 at 4b37dc6](https://github.com/gouthammanigonda/mudra/pull/57/commits/4b37dc6a7809f6630743262ccc80322b3e5d34b0).
The four review workflows succeeded for that revision. This companion packet adds operator
instructions and a read-only credential check. Application and release artifacts are reviewed
at PR #57's exact revision. Record hosted evidence and owner decisions before closing any gate.

The companion verifier passed 12 local fixtures covering matching values, drift, rollback
configuration changes, active/invalid container IDs, restrictive file permissions and symlink
rejection. Shell syntax and graph checks passed. These local checks do not establish the Oracle
host verdict or exercise a Docker daemon.

## One read-only Oracle session

In the existing authorized Oracle SSH session, run from a checkout of this companion packet.
The AUTH-T20 audit is byte-identical to PR #57. The following finds the private Nginx master's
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

The audit uses synthetic requests against the current private listener. It checks live ingress
responses and the new access-log slice, preview-unit journal and container log. Check effective
rotation and whether any downstream collector receives these sinks. Record `none` if confirmed,
or inspect the collector's coverage and retention with the approved interface and check for the
`AUTH_T20_` prefix during the audit window. Record the sanitized result. Check the effective proxy against the already approved PUB-02 forwarding and
worker guard. Retain prior reboot, renewal, DB TLS and isolated upstream-failure evidence. A pass
from this script is scoped to the private host, alongside the existing release Nginx rehearsal.

## Provider evidence

| Provider | Keep the recorded result | Resolve only this delta |
| --- | --- | --- |
| Google | Production client switch, host key comparison, private Google sign-in, Search Console ownership, verified branding and owner-confirmed production and branding publication. | Preserve the owner report and console evidence. No additional setup. Cover the public route once during the approved release smoke. |
| Resend | Verified domain, external receipt, SPF/DKIM/DMARC, direct verification link and observed spam placement. Local identity flows and synthetic CI cover verified-email and recovery behavior. | The read-only check confirms the effective provider values match the approved runtime file. If no existing observation ties a delivered message to this hosted application, use one authorized private verification or recovery request and confirm receipt and the direct link. Reuse an already recorded hosted result when available. Confirm active plan, quota headroom and tracking settings from the existing account. |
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

## Owner decisions on the exact PR #57 revision

| Decision | Evidence for approval | Current disposition |
| --- | --- | --- |
| **F-01** | Identity controls, DB TLS and grants, recovery and session behavior, AUTH-T22 and the effective private ingress/log result. | Await hosted AUTH-T20 and owner disposition. |
| **F-02** | API/role/error contract checks, frontend parity, approved visual differences, accessibility evidence and the final green CI revision. | Ready for owner decision on the pinned source. Record owner-reported VoiceOver at its established scope. |
| **WP-0402** | F-01 and F-02 accepted on `4b37dc6a7809f6630743262ccc80322b3e5d34b0`. | Await the exact-revision closure decision before integrating to main. |
| **REL-AUTH-01** | Same exact approved candidate and installed artifact identities, reviewed host settings, provider deltas, spam and deletion disposition, retained INR 0 boundary, and the rollback plan. | Separate release decision after the identity gates. Follow the [pinned handoff and rollback](https://github.com/gouthammanigonda/mudra/blob/4b37dc6a7809f6630743262ccc80322b3e5d34b0/deploy/preview/RELEASE.md#proposed-rollout-and-rollback). |
| **Credential cleanup** | Exact stopped ID and backup paths, runtime readback, rollback disposition and explicit deletion authorization. | Read-only preparation. |
| **WP-0403** | WP-0402 closure and the existing entry checklist. | Gated. |


## Private log rotation and audit label reconciliation — 2026-12-15 IST

Owner-operated Oracle evidence at `2b72aad`: credential readback passed. First AUTH-T20 failed ACCESS_LOG_SAMPLE: worker held deleted rotated log, master held current empty log. Directory root:root 0750 and file mudra-nginx:adm 0640; worker write access failed. Owner changed only directory group to mudra-nginx and signaled master USR1. Worker write access and both process log destinations passed without restart. Second audit failed ACCESS_LOG_SAMPLE with nine rows present. Effective private map groups /api/auth/ under fixed /auth. Corrected private audit expects GET /auth 200 and POST /auth 400, preserving individual endpoint status probes and every other assertion. No deployed route map change. Prior deleted log content cannot be recovered by this procedure; historical logging gap remains. Corrected audit not yet run on host.

Verify one controlled rotation of only /etc/logrotate.d/mudra-preview, then confirm worker write access and matching current log descriptors and run corrected audit. Existing logrotate creates root:adm 0640; Nginx master reopens and assigns ownership to its worker; verify actual behavior. Check effective downstream collectors/retention. Proposed public release must ensure restricted worker traversal of the root-owned log directory after systemd startup/reboot and rotation; LogsDirectory alone does not establish correct permissions. Review and test exact release candidate before approval. No restart, credential changes, gate closure, release or main integration authorized.


### Corrected private AUTH-T20 and controlled rotation — 2026-12-15 IST

Owner-operated Oracle terminal evidence, 2026-12-15 13:41 IST (08:11:52 UTC rotation notice), exact detached companion revision `57469ce34173340b6a5f384b598c4bc6feafd224`: forced rotation of the dedicated private logrotate configuration succeeded; `LOG_ROTATION_ACCESS_PASS` and `AUTH_T20_HOST_PRIVATE_PASS TLS ROUTES METHODS CACHE ORIGIN UPSTREAM_GUARD ACCESS_JOURNAL_CONTAINER` reported. Earlier `PREVIEW_CREDENTIAL_READBACK_PASS ACTIVE_RUNTIME_ENV` at `2b72aad` retained. This establishes the corrected private-host script's route/status, header, anonymous-session, upstream denial and access/journal/container canary checks and one controlled rotation after the directory group correction. No credential change, restart or public ingress change reported. Historical deleted-log gap is not recovered. These are owner-provided terminal results, not independently executed SSH tests. No repeat of these successful checks required. Effective downstream collector coverage/retention, complete effective proxy parity and any missing hosted provider deltas remain to be reconciled; automatic timer scheduling after this change was not independently tested. Public release log-directory permissions must be corrected and tested on the release candidate, not inferred from private repair. F-01/F-02, WP-0402 and REL-AUTH-01 remain separate explicit owner dispositions; no closure, merge or public activation.
