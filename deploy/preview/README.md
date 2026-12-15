# Authentication-only preview — isolated draft

PUB-AUTH v0.1 / PUB-02 approval recorded in PR #53 at 04c7ef5. Source base: private identity PR #52 at bea15b0. This is a preflight candidate, not a release or activation runbook. Keep existing staging health-only. No public activation until F-01/F-02, exact-revision WP-0402 and preview release disposition, host ingress isolation and provider requirements pass. The private runner must not be deployed.

## Build and configuration

Use Node 24 and pnpm 10.11.0 with the frozen lockfile. Run repository-pinned formatting on changed source paths and full preflight, then build the distinct preview target off-host. The standard image target remains unchanged.

- Frontend: `pnpm --filter @mudra/web build --mode identity-preview` (dist-identity-preview).
- Backend: `pnpm --filter @mudra/server build` (dist/entrypoints/identity-preview.js).
- Packaging: `docker build --target identity-preview -f deploy/staging/Dockerfile .`; validate architecture and exact source provenance before transfer. This command is not an executed check.

Use the reviewed shared database configuration with a dedicated runtime account and verified TLS CA. Run reviewed migrations separately using the migration account; do not run startup DDL. Required additional server-only environment names:

| Setting | Requirement |
| --- | --- |
| MUDRA_PREVIEW_ENABLED | Explicit 1 in dedicated rehearsal only until release |
| MUDRA_PUBLIC_ORIGIN | Exact canonical HTTPS DNS origin |
| MUDRA_AUTH_SECRET, MUDRA_GATE_KEY, MUDRA_RATE_KEY, MUDRA_CSRF_KEY | Four independent persistent 32-byte secrets encoded as 64 lowercase hexadecimal characters |
| MUDRA_GOOGLE_ID, MUDRA_GOOGLE_SECRET | Authorized public web OAuth client, exact callback path |
| MUDRA_RESEND_KEY, MUDRA_RESEND_FROM | Sending-only credential and verified domain mailbox; disable link/open tracking in provider settings |

Do not put values in Git, frontend builds, CLI arguments, evidence or logs. Configuration validation cannot prove DNS ownership, sender verification, provider authorization, tracking configuration or sufficient provider quota. These remain deployment prerequisites.

## Ingress boundary (PUB-02)

The preview process listens on IPv4 loopback only. It expects exactly one `X-Mudra-Ingress-Peer` header from the trusted loopback peer. The intended Nginx vhost must overwrite this header with its actual remote address and strip other untrusted forwarding headers. Preserve the canonical Host and strict Origin checking. The server ignores forwarding claims in ordinary direct mode. A loopback socket alone does not authenticate Nginx: prove that untrusted host processes/containers cannot connect or forge the internal header. If isolation cannot be proven, stop and review stronger authenticated ingress. Do not enable broad Express proxy trust or increase quotas.

## Remaining verification

Pinned formatter, preflight and ordinary CI; real MySQL TLS with both pools and schema readback; production preview build/browser tests, startup/shutdown and missing-config checks; effective Nginx proxy and downstream log canaries; two client peers and durable rate-limit isolation; headers and caching/CSP; exact public provider configuration; bounded host resources; rollback to private health-only. No executable or hosted acceptance results claimed at this checkpoint. No actual host vhost, firewall/DNS modification, secrets or paid provisioning.

## Current deployment review

The earlier preparation text records the starting state. The owner has since reported the
running private ARM preview, approved public information pages, and published Google branding.
Use the [REL-AUTH-01 review](RELEASE.md) and [reconciled acceptance matrix](../../docs/04-planning/IDENTITY_TEST_MATRIX.md#wp-0402-release-acceptance-reconciliation) for the exact hosted checks and release decisions.

The [hosted closeout packet](HOST_CLOSEOUT.md) collects the remaining Oracle verdicts, exact
owner decisions and the credential rollback cleanup procedure for PR #57.
