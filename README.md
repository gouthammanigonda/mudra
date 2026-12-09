# Mudra

> **Canonical visual references (owner direction, 2026-12-01 IST):** [Design system HTML](design-reference/design-system.html) · [All 26 screens — revision 02](design-reference/index.html). These two Git-tracked HTML files are the sole current visual source of truth. Approved requirements, business rules, permissions and screen/flow specifications still govern behavior; prototypes do not override them. Historical design-tool artifacts and source-archive copies are not alternative authorities.

A planned HelloSign-inspired electronic-signature portfolio application using React, Node.js and MySQL. The goal is demonstrable engineering quality and interview readiness, not commercial parity or certified legal compliance.

## Current state
G0–G2 approved; G3 conditionally approved. Phase 04 — Implementation authorized, starting WP-0401. See [G3 conditions](docs/03-architecture/ARCHITECTURE_READINESS.md#g3-final). No hosted deployment yet.

- [Documentation index](docs/INDEX.md)
- [Current status](docs/04-planning/PROJECT_STATUS.md)
- [Master roadmap](docs/04-planning/MASTER_ROADMAP.md)
- [AI instructions](AGENTS.md)

Validate the planning graph with `python3 scripts/validate_graph.py`.

## Development foundation (WP-0401, in progress)
Node 24 and pnpm 10.11.0. Run `pnpm install --frozen-lockfile`, `docker compose up -d mysql`, copy `apps/server/.env.example` to `apps/server/.env`, then `pnpm dev:api` and `pnpm dev:web` in separate terminals. `pnpm dev:worker` is a one-shot database connectivity probe. `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` are initial quality checks. Local credentials are synthetic; no production configuration. Product screens and migrations are not implemented. Initial CI and migration smoke passed; frozen lockfile verification pending.

Run `pnpm --filter @mudra/server build` and `pnpm --filter @mudra/server migrate` for the explicit migration command. The reviewed registry is initially empty; no application tables are created by it. CI tests a separate synthetic migration only in the disposable `mudra_test` database. Do not run migrations on live data without release review.

## Frontend API setup (WP-0402 candidate)

Copy `apps/web/.env.example` to `apps/web/.env.local` to change the development proxy target, then run `pnpm dev:api` and `pnpm dev:web`. `MUDRA_API_PROXY_TARGET` defaults to `http://127.0.0.1:3000`. Browser requests use relative `/api/auth/...` and `/api/v1/...` URLs. Deployed frontend and API must share the approved HTTPS origin; configure upstream routing on the hosting/server side, not a browser-visible cross-origin API URL. Do not add secrets to frontend env files. Secure identity testing still requires the approved HTTPS test environment and matching server origin; the ordinary Vite dev proxy does not establish that acceptance.

All endpoint functions live in `apps/web/src/api/<domain>/`, organized by screen/use case. Shared JSON transport lives in `apps/web/src/api/apiClient.ts`. Domain public exports are reused across screens. React Query feature hooks own server-state lifecycle, not HTTP transport. See AGENTS section 23 and DOC-014 FE-03. Initial sign-in/Google functions are unmounted and not a live-provider acceptance claim.
