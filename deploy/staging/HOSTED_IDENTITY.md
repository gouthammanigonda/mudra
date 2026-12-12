# Private hosted identity acceptance for WP-0402

Use this fixture to collect DB-TLS-04/06 and AUTH-T20 evidence on the existing Oracle AMD Micro and managed MySQL. The CI-built fixture runs separately from the health-only staging package. It uses the same compiled identity router, migrations, strict MySQL TLS options and synthetic suites as CI. Google and email responses are provided in process.

## Prepare the isolated fixtures

1. Review the exact CI-tested commit and verify the four archive checksums, source revision, linux/amd64 and configured `node` user before loading the `mudra-hosted-identity:<sha>` archive. Follow the [image identity procedure](README.md#deployment-inputs-private-outside-repository) for differences between Docker image stores. Build and package through the private staging GitHub workflow.
2. Through an authorized **TLS** database administration session, create a new, empty `mudrahostidentitytest` schema and three new accounts restricted to the existing compute host. Confirm the schema and principals are absent first. Use separately generated disposable passwords and `REQUIRE SSL` for all three. The probe receives no schema grant, role, or global privilege. Use a current, bounded maintenance window on this server because the synthetic regression acquires the same database advisory lock names as identity.
3. Use three distinct mode-0600 raw environment files outside the repository. Each contains the same `DB_NAME=mudrahostidentitytest` and managed `DB_PORT`, plus its own `DB_USER` and `DB_PASSWORD`. Use the verified CA and DNS name from the existing staging connection. Keep passwords, private keys and raw database output on the owner-controlled system.

| Disposable account | Allowed grants |
| --- | --- |
| `mudra_host_tls_probe` | `USAGE` only |
| `mudra_host_identity_migrator` | `SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES, DROP` scoped to `mudrahostidentitytest.*` |
| `mudra_host_identity_app` | `SELECT, INSERT, UPDATE, DELETE` scoped to `mudrahostidentitytest.*` |

For the existing staging migrator's outstanding account policy readback, use its existing verified TLS connection and inspect `SHOW CREATE USER CURRENT_USER()` privately. Record only whether `REQUIRE SSL` is present. Use the zero-grant account below for the behavioral denial. Keep the existing global transport setting, existing accounts and schemas intact.

## Run sequentially on the existing host

Export the verified acceptance tag as `MUDRA_IMAGE` and the existing private database address, certificate DNS name and CA file as `MUDRA_DB_PRIVATE_IP`, `MUDRA_DB_HOST` and `MUDRA_DB_CA_FILE`. Define the following from the directory containing the tested `compose.yaml`. The commands reuse its non-root user, read-only root, SELinux, dropped capabilities, resource caps and bounded Docker logging. Inspect available host memory and swap before the run. Keep the fixture project name distinct from `mudra-staging`.

```bash
hosted() {
  MUDRA_RUNTIME_ENV_FILE="$1" docker compose -p mudra-identity-acceptance -f compose.yaml \
    run --rm -e MUDRA_HOSTED_IDENTITY_FIXTURE=1 worker-probe node "${@:2}"
}
preflight=dist/hosted-identity/tests/integration/hosted-identity-preflight.js
hosted "$PROBE_ENV" "$preflight" tls-probe
hosted "$MIGRATOR_ENV" "$preflight" migrator
hosted "$MIGRATOR_ENV" dist/entrypoints/migrate.js
hosted "$MIGRATOR_ENV" dist/entrypoints/migrate.js
hosted "$RUNTIME_ENV" "$preflight" runtime
```

Require TLS success, plaintext rejection for the same zero-grant fixture, six applied migrations followed by zero, expected runtime grants and an empty migrated fixture schema. Rotate out the disposable probe immediately after its test. The suite writes synthetic data and must start with a freshly migrated fixture schema on retries. Stop on any failure.

```bash
(
  set -e
  for suite in recovery-lock-loss identity-unicode google-claims-feasibility; do
    MUDRA_RUNTIME_ENV_FILE="$RUNTIME_ENV" docker compose -p mudra-identity-acceptance -f compose.yaml \
      run --rm -e MUDRA_HOSTED_IDENTITY_FIXTURE=1 -e NODE_ENV=test worker-probe \
      node "dist/hosted-identity/tests/integration/$suite.smoke.js"
  done
)
```

The compatibility probes use Better Auth's test execution mode so repeated Unicode and rollback fixtures can run at test speed. Their database config independently enforces production TLS. The Nginx and browser step below runs the fixture in production mode to retain the library's production admission behavior.

Record pass/fail for each suite, the server version, the encrypted transport result and whether the deliberately interrupted fixture transaction rolled back. Run one suite at a time. Each identity process can open at most four connections in each of its two pools.

## Verify Nginx, identity and log behavior

Use the checked-in [private Nginx configuration](hosted-identity.nginx.conf) in a separate temporary Nginx prefix with an unprivileged user, a fresh one-day certificate for IP `127.0.0.1`, and private key readable only by the proxy user. Use an existing verified Nginx binary or the approved host package maintenance process. Leave SELinux and the existing firewall in place. The backend listens only on `127.0.0.1:3444` and the proxy only on `127.0.0.1:3443`. Verify both listeners and confirm the existing staging health-only API continues returning 404 for `/api/auth/get-session`.

Start the Nginx fixture with its private prefix and explicit config after `nginx -t`. In a second terminal, run the fixture with the runtime account. Write stdout and stderr to a private temporary file with `umask 077`.

```bash
umask 077
hosted "$RUNTIME_ENV" dist/hosted-identity/tests/integration/identity-browser-fixture.js >"$APP_LOG" 2>&1
```

From the workstation, use SSH local forwarding from `127.0.0.1:3443` to the host's `127.0.0.1:3443`. Transfer only the public fixture certificate over the existing SSH connection. In a checkout at the exact tested source revision, run:

```bash
bash deploy/staging/verify-hosted-identity-proxy.sh "$FIXTURE_PUBLIC_CERT"
MUDRA_TEST_HOSTED_PROXY=1 pnpm --filter @mudra/web exec playwright test \
  --config playwright.identity.config.ts identity.spec.ts
```

The curl probes require certificate verification and test a foreign Origin with forged forwarding headers. The Chromium suite exercises secure cookies, verification and recovery, CSRF, Google linking, and session revocation through the tunnel. The production identity router derives the peer from the socket and ignores forwarding headers for identity and Origin construction. The proxy replaces incoming forwarding values at its boundary. Before disposing of fixtures, inspect application and proxy logs locally using:

```bash
python3 deploy/staging/verify-hosted-identity-logs.py "$ACCESS_LOG" "$PROXY_ERROR_LOG" "$APP_LOG"
```

Record sanitized outcomes, version and commit, listener and resource observations, and fixture cleanup. Stop the identity process and this Nginx instance, close the tunnel and remove the temporary certificate material, logs and environment files. Through the TLS administrative session, remove only the disposable accounts and schema created for this run. A private hosted run covers the deployed fixture composition. Document any differences between the tested proxy and the intended deployed application/proxy logging policy under AUTH-T20 before requesting F-01/F-02 acceptance.
