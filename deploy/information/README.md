# OAUTH-PUB-01 v0.1 — information-only review candidate

Preparation and conditional information-only exposure authorized. Owner explicitly approved finalization of the homepage, privacy policy and terms, COST-01, and publication of the information-only pages on 2026-12-15 IST (2026-12-14 21:52:20 UTC, conversation), against PR #56 review head `806226704a64853792a968ea67ec339fa9b9ff48`.
The owner supplied the operator name Mudra and public support email and confirmed manual account-deletion requests on 2026-12-15 IST (2026-12-14 22:07:13 UTC). Policy finalization is authorized. The updated pages avoid unverified numerical retention promises. The later owner-operated checkpoints record the information deployment and Google verification and publication. Review [the exact release checklist](#exact-revision-checklist) for the scope of this information-only configuration. Authentication and APIs remain private.

## Scope and boundary

Serve `/`, `/privacy`, `/terms`, their local stylesheet and, when provided by Google, one
exactly named verification file. The HTTPS listener reads a dedicated static directory and has
no upstream, application fallback, forms, external assets or scripts. All other routes return
404. The app and API continue to use the existing private listeners. The palette and typography
fallbacks follow the [canonical screen reference](../../design-reference/index.html) and
[design system](../../design-reference/design-system.html). No application screen is part of
this batch. The text wordmark uses the canonical reference and needs no new logo asset.

An independent virtual host loaded into an existing public Nginx process would be smaller to
operate. A standalone configuration and dedicated prefix reduce the risk of inheriting application
routes, auth proxies or access log formats. This option needs a separate listener and an explicit
certificate renewal reload for the information process before launch. Public access logging and
request errors are disabled for this static listener. Keep host service-start diagnostics and the
existing private preview logging policy.

## Search Console ownership

Use a **URL-prefix** property for `https://mudra-goutham.duckdns.org/` in the Google account
associated with the OAuth project. Download the HTML file supplied by Search Console. Google
requires the file's original name and bytes and public retrieval without signing in. Retain the
file for continued verification. The URL-prefix property covers this origin. Domain-property
verification requires DNS, and OAuth Branding can impose a separate top-private-domain
ownership check. Record the actual OAuth Branding result before asking to publish or submit.
If Google rejects the setup, return that result to the owner for a domain decision.

[Search Console verification methods](https://support.google.com/webmasters/answer/9008080) ·
[Google OAuth brand verification](https://developers.google.com/identity/verification/authentication-verification)

## Exact commands

From the review checkout, validate the tracked files without modifying a running service:

```bash
git rev-parse HEAD
git diff --exit-code origin/main...HEAD -- apps packages design-reference
bash -n deploy/information/verify.sh
```

On the existing authorized Oracle SSH connection, confirm that port 443 is available and that
private readiness stays on its existing loopback listener. These commands are read-only:

```bash
sudo ss -ltnp '( sport = :443 or sport = :14443 or sport = :13001 )'
curl --noproxy '*' --fail --silent --show-error \
  --connect-to mudra-goutham.duckdns.org:443:127.0.0.1:14443 \
  https://mudra-goutham.duckdns.org/api/v1/health/ready
```

After verifying the cost, host and ingress prerequisites, stage the approved information scope's files and config
in the dedicated directories. Run from that checkout on the host. Use root-owned static files,
an independent prefix, and the existing certificate lineage. Verify the lineage before staging.
Keep the config outside the existing Nginx include paths. These commands stage and syntax-check
the configuration.

```bash
sudo install -d -m 0755 /etc/mudra-information/verification \
  /srv/mudra-information/pages /run/mudra-information
sudo install -m 0644 deploy/information/nginx.conf /etc/mudra-information/nginx.conf
sudo install -m 0644 deploy/information/pages/{index.html,privacy.html,terms.html,information.css} \
  /srv/mudra-information/pages/
sudo nginx -t -p /run/mudra-information/ -c /etc/mudra-information/nginx.conf -e stderr
```

The owner supplied the original Google HTML verification file. The exact 53 bytes are
tracked under `deploy/information/verification/`, without a trailing newline.
SHA-256: `49d0a500be6f3a7d133fab31c4e863d3c20a5b45860935a6845fea671f886de1`.
Run from the review checkout; publish only this file and its exact-match location.

```bash
verification_file='googlef299777272319629.html'
source_file="deploy/information/verification/$verification_file"
printf '%s  %s\n' '49d0a500be6f3a7d133fab31c4e863d3c20a5b45860935a6845fea671f886de1' "$source_file" | sha256sum -c -
sudo install -m 0644 -- "$source_file" "/srv/mudra-information/pages/$verification_file"
printf 'location = /%s { try_files $uri =404; }\n' "$verification_file" |
  sudo tee /etc/mudra-information/verification/search-console.conf >/dev/null
sudo nginx -t -p /run/mudra-information/ -c /etc/mudra-information/nginx.conf -e stderr
```

The activation review must name the independent service, its boot and certificate-reload
ownership, the existing DNS value and approved public 443 access. After authorized activation,
run the same verification from an external network and compare the served verification bytes
with the original. Leave the private health endpoint accessible only through the private ingress.

```bash
origin='https://mudra-goutham.duckdns.org'
bash deploy/information/verify.sh "$origin" '' "$verification_file"
curl --fail --silent --show-error "$origin/$verification_file" | cmp "deploy/information/verification/$verification_file" -
```

If a check fails after activation, stop the independent information process and reverse only
the approved public ingress change. If a later approved cutover also changes DNS, restore its
recorded value. Verify private readiness using the earlier command. Recheck infrastructure and
Google's ownership state before attempting another release.

## Exact revision checklist

| Decision | Revision to approve | Evidence or action required |
| --- | --- | --- |
| OAUTH-PUB-01 page content | Final commit with all four files under `pages/` | Owner confirmed Mudra, the public support address, and manual account deletion. Finalized minimal portfolio policy uses a last-updated date and no unverified fixed retention durations. Verify actual manual deletion handling and applicable retention before live authentication; retain separate release gate. |
| COST-01 | [Approved conditional v0.1 in DOC-027](../../docs/03-architecture/DEPLOYMENT_STRATEGY.md#cost-01) at the exact review commit | Approved conditional continued use of existing PAYG, retaining INR 0. Review aggregate compute, storage, DB and backup allowances and budget configuration before exposure. |
| OAUTH-PUB-01 exposure | Final content and Nginx commit plus approved host change | Scope approval recorded. Confirm current hostname/certificate, dedicated public listener and renewal reload, exact verification file if available, existing DNS value, public port scope, rollback and external deny checks before executing the approved bounded exposure. |
| OAuth domain and brand | Saved console settings for the final HTTPS URLs | Verify the URL-prefix property and check OAuth Branding accepts ownership for the domain. Record consent app name, owner-approved public support address, and `openid email profile`. The owner separately authorized Production publishing and confirmed publication of verified branding. |
| F-01/F-02 and WP-0402 | [PR #52 candidate](https://github.com/gouthammanigonda/mudra/commit/bea15b016def33365a5dec02b67fbd2f9f7b1b66) and any subsequent integration candidate, supported by [PR #53 evidence](https://github.com/gouthammanigonda/mudra/blob/c6c4636be6830999f22fa499667a5fa52008695a/docs/04-planning/WP_0402_ACCEPTANCE.md) | Resolve the remaining focused AUTH-T20 and AUTH-T22 evidence in the [identity test matrix](../../docs/04-planning/IDENTITY_TEST_MATRIX.md#information-stage-acceptance-reconciliation). Ask for explicit decisions on F-01, F-02 and WP-0402 separately. |
| REL-AUTH-01 | Future reviewed deployment revision; current PR #54 head `eeddc26793a36510351f483e857097d9b30381b6`, private image source `f530104539b1308bac0af7b165b57e9ae350a680` | After the identity gates, review provider production eligibility, actual hosted provider/logging deltas, mail spam placement, resource limits and rollback. Approve the exact release independently of the static information stage. |


## Live deployment checkpoint — 2026-12-15 IST

See [owner-operated deployment evidence](../../docs/04-planning/PROJECT_STATUS.md#oauth-pub-01-live-information-only-evidence--2026-12-15-ist). Public information pages are reachable at the canonical HTTPS origin; the deployed source is pinned to `c71e212e4f6e87fa35a6e9f594dc98720f9a1e74`. Search Console ownership and Google brand verification are recorded in project status, along with owner-confirmed production publishing. The external route checks and exact verification-file byte comparison are recorded in the [identity matrix](../../docs/04-planning/IDENTITY_TEST_MATRIX.md#wp-0402-release-acceptance-reconciliation). Public authentication remains a separate release decision.
