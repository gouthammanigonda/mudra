# Mudra Bruno Collection (`BE-TOOL-01`)

Version-controlled local manual API testing collection for Mudra, generated from the five canonical OpenAPI 3.1.0 specification groups under [`docs/03-architecture/`](../../docs/03-architecture/).

> **Authority:** OpenAPI specifications remain the single source of truth. Bruno is the approved free local manual testing client (`BE-TOOL-01`, [PR #205 approval comment](https://github.com/gouthammanigonda/mudra/pull/205#issuecomment-8087581041)). Scalar (`API-DOC-01`) remains deferred and is not modified or removed here.

## Quick start (local free workflow)

1. Open `/Applications/Bruno.app` (verified with **Bruno 4.4.0**).
2. Click **Open Collection** and select `tools/bruno/`.
3. Select the **`local`** environment (`environments/local.bru`).
4. Enter synthetic local values only (`testUserEmail`, `testUserPassword`, `operatorPassword`) in Bruno's **runtime/secret variables** — never commit credentials, session cookies, CSRF tokens, or real documents.
5. Start the local backend:
   - Default `pnpm dev:api` mounts only `GET /api/v1/health/live` and `GET /api/v1/health/ready` (`apps/server/src/entrypoints/api.ts`).
   - Authentication (`/api/auth/*`, `/api/v1/me`), runtime configuration (`/api/v1/config/limits`, `/api/v1/admin/config/*`), and PDF uploads (`/api/v1/documents/uploads`, `/api/v1/documents/:id/uploads`) require the **controlled composition server** (`createConfiguredServer` in `apps/server/src/app/configured-server.ts`) backed by a local MySQL database with installed identity, config, and upload tables.

## Hybrid folder hierarchy (63 OpenAPI ops + 6 workflow requests)

| Folder | Ops | Scope / Screens | Status breakdown |
| --- | ---: | --- | --- |
| `01-System-and-Configuration` | 5 | Health & runtime limits (`UI-010`, Operator Admin) | 2 `MOUNTED-DEV`, 3 `CONTROLLED` |
| `02-Authentication-and-Account` | 16 | Core Auth (`UI-001`, `UI-002`, `UI-016`), Verification & Recovery (`UI-003`–`UI-005`), Google OAuth (`UI-001`, `UI-016`), Profile & Deletion (`UI-016`) | 16 `CONTROLLED` |
| `03-Document-Initiation` | 11 | Uploads (`UI-010`), unmerged file mutations (`UI-010`, `UI-011`), Draft/AI/Activate (`UI-011`, `UI-012`) | 2 `CONTROLLED`, 3 `UNMERGED CANDIDATE` (PR #206/#207/#208), 6 `PLANNED` |
| `04-Recipient-Experience` | 12 | Recipient exchange, view, signing, marks, submit, final (`UI-013`–`UI-015`) | 12 `PLANNED` |
| `05-Document-Management` | 14 | Dashboard (`UI-006`), Documents list (`UI-007`), Details/lifecycle (`UI-008`), Email webhook | 14 `PLANNED` |
| `06-User-Preferences` | 5 | Theme CRUD & preference (`UI-017`, `UI-024`) | 5 `UNMOUNTED` |
| `07-Workflow-Testing` | 6 | Dependency-ordered happy-path chaining (Health → Sign-In → Session/CSRF → Limits → Initial PDF Upload → Additional PDF Upload) | Uses `fixtures/synthetic-sample.pdf` (602 bytes) |

## OpenAPI 3.1.0 import compatibility results (`@usebruno/converters` / Bruno 4.4.0)

All five canonical OpenAPI 3.1.0 specification files passed import via `openApiToBruno`:

| OpenAPI file | Operations | Result |
| --- | ---: | --- |
| `docs/03-architecture/openapi.json` | 48 | **PASS** (48 imported) |
| `docs/03-architecture/auth-core.openapi.json` | 5 | **PASS** (5 imported) |
| `docs/03-architecture/auth-google.openapi.json` | 3 | **PASS** (3 imported) |
| `docs/03-architecture/auth-recovery.openapi.json` | 4 | **PASS** (4 imported) |
| `docs/03-architecture/runtime-configuration.openapi.yaml` | 3 | **PASS** (3 imported) |
| **Total** | **63** | **PASS (63/63)** |

### Known converter quirks resolved by `generate-collection.mjs`

1. **Relative `servers` URLs:** `openapi.json` uses `/api/v1`, `auth-*.openapi.json` use `/api/auth`, and `runtime-configuration.openapi.yaml` uses `/`. Raw imports drop the prefix into `{{baseUrl}}`. The generator normalizes every request to root origin `{{baseUrl}}` + full path (`/api/v1/...` or `/api/auth/...`).
2. **Cookie `securitySchemes` imported as headers:** Raw imports convert cookie schemes (e.g., `__Secure-better-auth.session_token`, `__Secure-better-auth.state`) into HTTP headers. The generator omits cookie headers and delegates session cookies to Bruno's native cookie jar.
3. **Flat output:** Raw imports emit all requests at root level without folders. The generator applies the approved hybrid hierarchy above.
4. **`.bru` JSON body indentation:** Every line inside `body:json { ... }` must be indented by 2 spaces so closing `}` braces do not terminate the block early. Verified **0 parse errors across all 69 request files** using `@usebruno/cli` 4.4.0.

## Verification status

- **OpenAPI 3.1.0 import compatibility (`@usebruno/converters` 4.4.0):** **PASS** (63/63 operations across all 5 specs).
- **Reproducible regeneration:** **PASS** (`node tools/bruno/generate-collection.mjs` run twice produces zero diff).
- **Bruno CLI parsing (`@usebruno/lang` / `@usebruno/cli` 4.4.0):** **PASS** (0 parse warnings across all 69 `.bru` request files, and re-verified on all 14 modified `.bru` files after contract fixes below).
- **Health smoke test (`bru run`):** **PASS** (`07-Workflow-Testing/01-Check-Health-Live.bru`, 200 OK, 1/1 test against a loopback health endpoint).
- **Contract defects caught & fixed against backend source (`2026-12-26`):**
  1. **Bootstrap CSRF header:** Added `X-Mudra-CSRF: bootstrap` to the 7 bootstrap auth operations (`registerAccount`, `signInAccount`, `getAccountSession`, `requestPasswordRecovery`, `confirmPasswordRecovery`, `confirmEmailVerification`, `startGoogleSignIn`) and workflow steps 2–3 (`02-Sign-In.bru`, `03-Get-Session-CSRF.bru`), keeping session-bound `{{csrfToken}}` on mutating endpoints.
  2. **Multipart PDF upload fields:** Removed the unsupported `metadata` JSON form part that `apps/server/src/infrastructure/pdf/decode-multipart.ts` rejects with `400 INVALID_REQUEST`. Upload requests now send only `allowDuplicate`, `file` (`@contentType(application/pdf)`), and `expectedRevision` (for additional uploads), with response assertions on status `201`, `cache-control: private, no-store`, `revision`, and `file.position`.
  3. **Verified-account prerequisite:** Documented `emailVerified=1` requirement on `04-Get-Config-Limits.bru`.
- **Live 6-step execution against `createConfiguredServer`:** **Blocked / Unverified** — no existing managed local development entrypoint on `develop` (`2ac4b160`) starts `createConfiguredServer` with `configurationVersion: 2` and `controlledUpload`:
  - `apps/server/src/entrypoints/api.ts` (`pnpm dev:api`) mounts only `/api/v1/health/live` and `/api/v1/health/ready`.
  - `apps/server/src/entrypoints/configured-preview.ts` requires `loadIdentityPreviewConfig()` (Resend, `MUDRA_CONFIG_OWNER_USER_ID`) and omits `configurationVersion: 2` and `controlledUpload`.
  - `scripts/feasibility/upload-http-positive-probe.mjs` is CI-only (`assert.equal(process.env.CI, 'true')`, requires `RUNNER_TEMP`, `qpdf`, pinned `node@sha256:...` Docker image, TLS cert/key, and `mudra_combined_fresh_test`).
  - Docker daemon is not running on this host, no `.env` exists in this worktree, and local Homebrew `mysqld` denies passwordless root login (`ERROR 1045 (28000)`).

## Tooling prerequisites

- **Bruno desktop:** Free local `/Applications/Bruno.app` (verified `4.4.0`) — no Bruno Cloud account required.
- **Node.js:** Repo-pinned Node `>=24 <25` (verified `v24.18.0`) to run `tools/bruno/generate-collection.mjs` (zero external npm dependencies).
- **Optional CLI:** `@usebruno/cli` `4.4.0` (invoked out-of-repo via scratch install or `npx`, keeping `package.json` and `pnpm-lock.yaml` untouched).

## Request chaining and security rules

- **Session cookies:** Managed automatically by Bruno's in-memory cookie jar (never committed).
- **CSRF proof:** `03-Get-Session` (and `02-Sign-In` when present) extracts `res.body?.data?.csrfToken` into the runtime `csrfToken` variable for `X-Mudra-CSRF`.
- **Origin enforcement:** Mutating requests send `Origin: {{origin}}` matching the server's configured origin.
- **Idempotency:** Requests declaring `Idempotency-Key` generate a fresh key in `script:pre-request`. Override manually only when testing replay behavior.
- **Optimistic concurrency:** Upload responses chain `documentId`, `fileId`, and `revision` into runtime variables for subsequent `expectedRevision` calls.
- **Synthetic fixture only:** `fixtures/synthetic-sample.pdf` is a minimal 602-byte synthetic PDF with no personal data.

## Maintenance workflow

Whenever one of the five canonical OpenAPI specs changes or a backend endpoint changes status (e.g., when PR #206/#207/#208 merge):

1. Update the canonical OpenAPI spec in `docs/03-architecture/` first.
2. Update the `catalog` mapping (folder, screen ref, status, source) in `tools/bruno/generate-collection.mjs`.
3. Regenerate the collection:
   ```bash
   node tools/bruno/generate-collection.mjs
   ```
4. Re-verify modified workflows locally in Bruno using synthetic data and never commit `environments/*.local.bru`, `fixtures/private/`, cookies, or tokens.
5. Commit updated `.bru` files alongside the API/OpenAPI change in the same PR.

## Constraints and non-goals

- Does **not** replace automated Vitest/Playwright/CI suites or mandatory acceptance gates.
- Does **not** modify backend business logic to accommodate Bruno.
- Does **not** require Bruno Cloud, paid services, or production credentials.
