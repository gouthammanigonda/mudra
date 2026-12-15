# Private staging package — WP-0402 candidate

Scope: existing health-only API and one-shot worker database probe. No auth route mount,
migration on startup, proxy, persistent worker, public listener or production release.
Build on Linux amd64 CI; transfer a verified image archive, never build on the Micro.

The candidate uses Linux Docker Engine and Compose v2.30+ (raw env file), host networking
to preserve the existing 127.0.0.1 listener, non-root user, read-only filesystem,
no capabilities, bounded logs, 192 MiB memory/no extra container swap, 0.5 CPU,
64 PIDs and 96 MiB V8 old-space. These are initial delegated resource budgets,
not proven production capacity. Host networking reduces isolation compared with a bridge;
no public bind or public ingress is authorized. Verify host listeners and firewall.
Run one service at a time initially; the worker probe exits and must not be restarted.

## Deployment inputs (private, outside repository)

Verify all four SHA256SUMS entries and the expected source commit before loading. After loading, verify the tagged image architecture (linux/amd64), configured user (node) and image identity. Do not assume `docker image inspect .Id` is identical across image stores: the classic store may report the config digest while Docker 29 containerd store reports the OCI manifest digest. If direct equality fails, inspect the verified archive `manifest.json` and the loaded OCI manifest (`ctr --address /run/containerd/containerd.sock --namespace moby content get <loaded-id>` on the tested Docker host). Require the archive tag, expected config digest, ordered layer digests and sizes to reconcile with the loaded manifest, and Docker RootFS diff IDs to agree with the archive config (uncompressed layer digests in the verified 2026-12-12 artifact). If an index is returned, resolve the intended platform manifest first; do not treat an unexplained mismatch as success. Stop if any identity check fails. See the [recorded verification](../../docs/04-planning/PROJECT_STATUS.md#private-staging-artifact-transfer-and-image-identity-verification--2026-12-12-ist).
Use a private mode-0600 runtime env file with literal values for DB_PORT, DB_NAME,
DB_USER and DB_PASSWORD. Use the restricted application account, not migrator/admin.
Do not print the environment or Docker inspection output containing credentials.
Docker administrators can access container environment; restrict daemon access.
Set MUDRA_IMAGE to the verified commit tag, MUDRA_RUNTIME_ENV_FILE to the absolute
private file path, MUDRA_DB_CA_FILE to the absolute public CA file (readable by uid 1000),
MUDRA_DB_HOST to the certificate DNS name, and MUDRA_DB_PRIVATE_IP to the private
database address. Only the public CA certificate goes on the host, never its signing key.
MUDRA_API_PORT defaults to 3000. No tunnel loopback address for the hosted database.

From the directory containing compose.yaml, use docker compose -p mudra-staging
-f compose.yaml run --rm worker-probe first. After it exits successfully, start api
with docker compose -p mudra-staging -f compose.yaml up -d api.
Inspect only safe health responses and bounded resource statistics.
Stop with docker compose -p mudra-staging -f compose.yaml down; this package has no DB
volumes or automatic migrations. Keep staging private and stop on resource pressure.

CI builds with the locked pnpm dependency graph and records the resolved base image
digest. Synthetic MySQL TLS fixture verifies actual image/Compose readiness,
liveness, worker probe, disabled auth, loopback binding and DB outage behavior.
Manual main workflow dispatch can package the tested image with a checksum and
one-day artifact retention, subject to confirmed zero-cost allowance. No registry push.
Full repository engineering CI remains mandatory. Real hosted DNS/TLS, schema equality,
identity regression, proxy/log acceptance, workload measurements and recovery remain open.

The [private hosted identity acceptance procedure](HOSTED_IDENTITY.md) uses a separate CI-built fixture image and the existing Compose limits.
