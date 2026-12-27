# Mudra

> **Project paused by the product owner on 2026-12-28 IST.** [Start here: long-term pause and restart handover](docs/04-planning/PAUSE_HANDOVER_2026-12-28.md). It records the exact stable/integration/feature revision checkpoints, active PRs, approved and unfinished work, evidence, safe local restart, infrastructure cautions and next steps. Do not resume implementation until the owner requests it.

A resume-quality electronic-signature portfolio application using React, Node.js and MySQL. The goal is demonstrable engineering quality and interview readiness, not commercial parity or certified legal compliance.

## Current state at pause

G0–G2 approved; G3 conditionally approved. Phase 04 — WP-0401 and WP-0402 accepted; WP-0403 document foundation in progress; isolated WP-0404 draft backend candidate only. REL-AUTH-01 was historically deployed as an identity-only preview; full e-signature flow is not released. Current integration work lives on `develop` with frontend [PR #77](https://github.com/gouthammanigonda/mudra/pull/77) and backend [PR #213](https://github.com/gouthammanigonda/mudra/pull/213) still open at the pause. See [G3 conditions](docs/03-architecture/ARCHITECTURE_READINESS.md#g3-final). Live deployment and cost are not reverified at pause.

- [Documentation index](docs/INDEX.md)
- [Current status / historical evidence](docs/04-planning/PROJECT_STATUS.md)
- [Master roadmap](docs/04-planning/MASTER_ROADMAP.md)
- [API execution plan](docs/04-planning/API_EXECUTION_PLAN.md)
- [AI instructions](AGENTS.md)
- [Canonical design system](design-reference/design-system.html) · [All 26 screens](design-reference/index.html) — sole current visual authority, with approved business rules and screen specifications governing behavior.

## Development

Start by reading the handover and fetching both main (stable) and develop (integration) plus relevant active PRs. Use protected PRs for changes; do not promote unverified code to main.

Pinned Node 24 and pnpm 10.11.0 at pause. Inspect current package scripts, environment templates and Docker configuration; keep local synthetic credentials separate from production. Install and verify:

```bash
pnpm install --frozen-lockfile
python3 scripts/validate_graph.py
pnpm preflight:full
```

The ordinary `pnpm dev:api` entrypoint on the integrated develop checkpoint serves health routes only; it is not a mounted document/auth integration server. For a real UI/BE workflow use the existing controlled composition and approved HTTPS/synthetic local acceptance setup as documented in the handover. `pnpm dev:web` serves the local Vite app; the protected upload screen is on the unmerged frontend PR #77. Storybook is for component verification, not a replacement for product screens. All browser API requests are relative same-origin; development proxy defaults to http://127.0.0.1:3000. Never put secrets in frontend env files.

Development migration provider is registered through 0023; 0024–0026 are a disposable candidate on #213 only. No hosted migration or public route activation is authorized by this README. Use the exact [hosted acceptance runbook](docs/04-planning/HOSTED_ACCEPTANCE_RUNBOOK.md) and separately approved release workflow.

## Architecture

React/Vite/TypeScript, Ant Design and approved Mudra UI/token foundation, React Query, scoped Zustand and React Router. Express 5, Better Auth, Zod, Kysely/mysql2, MySQL 8.4, modular monolith and private worker. Approved PDF renderer/editor dependencies, S3-compatible private storage and durable jobs/outbox. See [HLD](docs/03-architecture/HLD.md), [frontend architecture](docs/03-architecture/FRONTEND_ARCHITECTURE.md), [backend architecture](docs/03-architecture/BACKEND_ARCHITECTURE.md) and [security](docs/03-architecture/security/SECURITY_CONSOLIDATION.md).
