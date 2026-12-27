# Mudra

> **Mudra paused by the product owner — 2026-12-28 IST.** [Start here: exact long-term handover](https://github.com/gouthammanigonda/mudra/blob/0414fa115cf1c471bc76c948053cf7e30fa793b6/docs/04-planning/PAUSE_HANDOVER_2026-12-28.md) · [Integration documentation PR #214](https://github.com/gouthammanigonda/mudra/pull/214). Main remains the stable release branch. The handover records the substantially newer develop baseline and the two unmerged core candidates #77 and #213. This is a dated navigation pointer, not a feature promotion, deployment, gate or new material approval.

> **Canonical visual references (owner direction, 2026-12-01 IST):** [Design system HTML](design-reference/design-system.html) · [All 26 screens — revision 02](design-reference/index.html). These two Git-tracked HTML files are the sole current visual source of truth. Approved requirements, business rules, permissions and screen/flow specifications still govern behavior; prototypes do not override them. Historical design-tool artifacts and source-archive copies are not alternative authorities.

A planned HelloSign-inspired electronic-signature portfolio application using React, Node.js and MySQL. The goal is demonstrable engineering quality and interview readiness, not commercial parity or certified legal compliance.

## Current state
G0–G2 approved; G3 conditionally approved. PHASE-004: WP-0401/WP-0402 accepted; WP-0403 in progress on develop; isolated WP-0404 candidate. REL-AUTH-01 was historically deployed as an identity-only preview on 2026-12-15 IST. Full e-signature workflow is not released or accepted; current live status/cost not reverified. See the handover and [G3 conditions](docs/03-architecture/ARCHITECTURE_READINESS.md#g3-final).

- [Documentation index](docs/INDEX.md)
- [Current status](docs/04-planning/PROJECT_STATUS.md)
- [Master roadmap](docs/04-planning/MASTER_ROADMAP.md)
- [AI instructions](AGENTS.md)

Validate the planning graph with `python3 scripts/validate_graph.py`.

## Historical foundation startup notes (main snapshot)
Node 24 and pnpm 10.11.0. Run `pnpm install --frozen-lockfile`, `docker compose up -d mysql`, copy `apps/server/.env.example` to `apps/server/.env`, then `pnpm dev:api` and `pnpm dev:web` in separate terminals. `pnpm dev:worker` is a one-shot database connectivity probe. `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` are initial quality checks. Local credentials are synthetic; no production configuration. These historical setup instructions do not start the controlled current document composition. For current development (23-key registered provider on develop and unmerged feature candidates), see the handover.

Run `pnpm --filter @mudra/server build` and `pnpm --filter @mudra/server migrate` for the explicit migration command. The migration provider on each branch differs; inspect its actual registry and intended isolated database before execution. On develop, 0001–0023 are development-registered; 0024–0026 are isolated candidate only. Do not run migrations on live data without release review.

## Frontend API setup (WP-0402)

Copy `apps/web/.env.example` to `apps/web/.env.local` to change the development proxy target, then run `pnpm dev:api` and `pnpm dev:web`. `MUDRA_API_PROXY_TARGET` defaults to `http://127.0.0.1:3000`. Browser requests use relative `/api/auth/...` and `/api/v1/...` URLs. Deployed frontend and API must share the approved HTTPS origin; configure upstream routing on the hosting/server side, not a browser-visible cross-origin API URL. Do not add secrets to frontend env files. Secure identity testing still requires the approved HTTPS test environment and matching server origin; the ordinary Vite dev proxy does not establish that acceptance.

All endpoint functions live in `apps/web/src/api/<domain>/`, organized by screen/use case. Shared JSON transport lives in `apps/web/src/api/apiClient.ts`. Domain public exports are reused across screens. React Query feature hooks own server-state lifecycle, not HTTP transport. See AGENTS section 23 and DOC-014 FE-03. Ordinary development API entrypoint is not the hosted authentication server; see the handover for controlled local testing.
