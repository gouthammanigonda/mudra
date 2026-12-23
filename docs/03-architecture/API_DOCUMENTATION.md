# Mudra — API Documentation Environments (API-DOC-01 / API-DOC-02)

> Owner-approved direction (`2026-12-23 IST`): maintain separate **DEV** (`API-DOC-01`) and **PROD** (`API-DOC-02`, deferred) Scalar documentation environments generated from the single shared, version-controlled OpenAPI source set under `docs/03-architecture/`. Never duplicate OpenAPI specifications across environments.

## 1. Shared OpenAPI Source Set

| Spec ID | Repository file | Operations | Scope |
|---|---|---|---|
| `domain` | [openapi.json](openapi.json) | 48 | `/api/v1` health, profile, account deletion, uploads, themes, and planned lifecycle/signing/webhook contracts |
| `core` | [auth-core.openapi.json](auth-core.openapi.json) | 5 | `/api/auth` registration, sign-in, sign-out, session read, password change |
| `recovery` | [auth-recovery.openapi.json](auth-recovery.openapi.json) | 4 | `/api/auth` password recovery and email verification |
| `google` | [auth-google.openapi.json](auth-google.openapi.json) | 3 | `/api/auth` Google sign-in, callback, and explicit link start |
| `configuration` | [runtime-configuration.openapi.yaml](runtime-configuration.openapi.yaml) | 3 | `/api/v1/config/limits` and `/api/v1/admin/config/*` |

Operation availability is classified in [`scripts/api-docs/catalog.json`](../../scripts/api-docs/catalog.json) into four explicit states:

- `mounted-dev` (**Interactive**): mounted by the default `pnpm dev:api` entrypoint (`GET /api/v1/health/live`, `GET /api/v1/health/ready`).
- `controlled-composition` (**Blocked in DEV proxy**): implemented in controlled routers (`identity-preview.ts` / `configured-preview.ts` / `createConfiguredServer`), not mounted by default `pnpm dev:api`.
- `unmounted` (**Blocked in DEV proxy**): isolated handlers implemented in the repo (e.g., themes) not yet mounted in any entrypoint.
- `planned` (**Blocked in DEV proxy**): approved or proposed contracts not yet implemented.

## 2. Local DEV Scalar (`API-DOC-01`)

### Startup commands

```bash
# 1. Start the local DEV API backend (default http://127.0.0.1:3000)
pnpm dev:api

# 2. Start local DEV Scalar with loopback-only proxy (http://127.0.0.1:4174/api-docs)
pnpm docs:api

# Optional: override target loopback backend origin
MUDRA_DOCS_API_TARGET=http://127.0.0.1:3000 pnpm docs:api

# Optional: classic zero-proxy read-only reference
pnpm docs:api:readonly

# Run contract, catalog, route-coverage, breaking-change, secret-hygiene and proxy tests
pnpm test:api-docs
```

### Interactive testing workflow & security boundaries

- Local documentation URL: `http://127.0.0.1:4174/api-docs` (bound strictly to `127.0.0.1`; never exposed publicly).
- Scalar fetches the pinned `@scalar/api-reference@1.88.0` archive with SHA-512 integrity verification and `--ignore-scripts`, runs under a strict CSP (`connect-src 'self'`, `base-uri 'none'`, `form-action 'none'`, `frame-ancestors 'none'`), and disables telemetry and persisted auth (`persistAuth: false`, `telemetry: false`).
- Interactive requests go through the same-origin loopback proxy on `127.0.0.1:4174` and are validated against the `mounted-dev` allowlist in `catalog.json`:
  - `mounted-dev` requests forward `Accept`, `Content-Type`, `Origin`, `Cookie`, `X-Mudra-Csrf`, `Idempotency-Key`, and `X-Request-Id` verbatim with a `64 KiB` body cap, `10s` timeout, `redirect: 'manual'`, and zero CORS headers.
  - `controlled-composition`, `unmounted`, `planned`, and unknown `/api/*` requests are rejected locally with `403 OPERATION_NOT_AVAILABLE` before contacting the backend.
  - Cross-origin `Origin` headers or non-loopback `Host` headers are rejected with `403`.
- **Auth & CSRF:** DEV Scalar never weakens authentication, authorization, CSRF, or ingress rules. Never enter production credentials, cookies, tokens, or real customer data. Use synthetic data only.
- **Availability table:** Every spec page (including YAML `runtime-configuration.openapi.yaml`) renders a collapsible operation availability matrix showing exact method, path, `operationId`, status badge, and proxy enforcement state. JSON specs are also annotated in-memory with `[MOUNTED-DEV]` / `[CONTROLLED]` / `[UNMOUNTED]` / `[PLANNED]` prefixes and `servers: []` on unavailable operations without altering the canonical files on disk.

## 3. Automated Validation & Maintenance Rules

[`scripts/api-docs/validate_contracts.py`](../../scripts/api-docs/validate_contracts.py) runs locally (`pnpm test:api-docs`) and in `Engineering foundation CI` alongside `openapi-spec-validator==0.7.2`:

1. OpenAPI 3.x structure and standards validation (`openapi-spec-validator` in CI).
2. Globally unique `operationId` and `(method, path)` across all 5 specs.
3. Request/response schema consistency: resolvable local `$ref`s, required path parameter declarations, `requestBody` content schemas, valid HTTP status codes, and JSON response schemas.
4. Implemented route coverage: static routes in server routers must be documented in OpenAPI/`catalog.json`; every OpenAPI operation must have a valid catalog entry; `planned` endpoints are **not** required to be implemented prematurely.
5. Breaking contract change detection against `--baseline HEAD^1` in CI (removed operation, changed `operationId`, removed `2xx` response, newly required parameter, or newly required `requestBody`).
6. Secret and sensitive-example hygiene (AWS/GitHub/Resend/OCI/JWT/private-key/live Bearer patterns and non-synthetic email domains outside `example.{invalid,com,org,net}`).

**Maintenance rule:** Whenever adding or changing an API route or contract, update the canonical OpenAPI file, `scripts/api-docs/catalog.json`, and relevant tests in the same PR. Do not create a second copy of any OpenAPI file.

## 4. Deferred Production Publication (`API-DOC-02` — Not Implemented)

`API-DOC-02` is **deferred** until production release readiness and must remain completely separate from `API-DOC-01`:

- Must build and publish documentation from the **exact OpenAPI revision bundled with the successfully deployed release artifact** (never from `develop` head ahead of production).
- Must maintain **rollback consistency**: rolling back the application release must simultaneously roll back the published API documentation to match that release (no drift between running API and published docs).
- Must exclude unapproved/unmounted/planned operations from interactive execution and prohibit credentials or internal-only endpoints in public documentation.
- Zero production documentation modification, hosting, or deployment is authorized by `API-DOC-01`.
