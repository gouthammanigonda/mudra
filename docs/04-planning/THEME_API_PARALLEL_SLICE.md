# THEME-PAR v0.1 — early theme API slice (APPROVED SEQUENCING)

Review baseline: develop `3c6fdffdcceceed3712ae3b1caf8801fc9c92e99`; main `5526fe0429cf6bda7dd21c65b2c14819b99d2297`; account deletion PR #92 head `f7ac3b2ac4f4d91c067d760faa8e7ba868b4f74f`. 2026-12-16 IST. Owner requested dependency verification and eligible theme work. This proposal is not approval to bypass roadmap gates or modify the live application.

Owner explicitly approved THEME-PAR v0.1, THEME-PAR-01–04, on 2026-12-17 IST (conversation), at exact `b9a46a07b65c2d69224ef3e86f31b985e5ec8fe2`; [approval record](https://github.com/gouthammanigonda/mudra/pull/111#issuecomment-7783752295). This authorizes early isolated theme implementation only; exact wire/schema/security changes and guarded integration remain gated.

## Verified dependency review

- DOC-009 REQ-022–026 and DOC-008 govern behavior; DOC-012 and canonical design-reference HTML govern visuals. DOC-019 v0.3 theme routes remain explicitly proposed. DOC-017 custom_theme/theme_preference and DOC-018 user-row lock, revision and atomic apply/fallback are the persistence candidates.
- Theme APIs do not require documents, PDF storage, recipient workflow, mail or finalization. They require the registered account identity/session, existing CSRF boundary, shared account authority locks/fence (DEL-P03), owner-scoped data and deletion cleanup. DEL-01 requires removing personal preferences. PR #92 is not merged at this baseline. No theme write may survive a deletion fence or leave FK dependencies when an account is removed.
- WP-0407 depends on WP-0405 and WP-0406 in the approved roadmap; current WP-0403 entry does not authorize premature WP-0407 completion. Recommend early isolated theme preparation and implementation only after explicit sequencing approval; retain WP-0407 acceptance and release gates.
- Existing `@mudra/design-tokens` exports parseEditableTheme, resolveTheme and validateThemeContrast. Reuse this pure implementation; server currently does not declare that workspace dependency. Verify package build order, container packaging and matching canonical validation before wiring it. No new third-party library or duplicate palette/contrast algorithm.
- Shared migration registration and idempotency storage need coordination with Track A and B. Do not allocate a final migration number, alter auth tables or add an independent fence. No theme API is demonstrated implemented by this review.

## Approved decisions (original proposal wording)

| ID | Proposal | Alternative / trade-off |
|---|---|---|
| THEME-PAR-01 | Allow an isolated early theme slice under conditional G3 while WP-0403 continues; retain WP-0407 final dependencies and acceptance. | Wait until WP-0407: no roadmap exception, but unnecessary idle time for independent work. |
| THEME-PAR-02 | Dedicated feature branch, with Track B ownership coordinated; reuse shared token validation and existing authenticated boundary, no document-service imports. | Duplicate validation or create a separate service: avoid drift and extra overhead. |
| THEME-PAR-03 | Prepare exact contract review and pure validation/unit tests first; prepare isolated persistence and HTTP integration only against reviewed schema and shared guard. No merge of user mutations until account-deletion guard/cleanup, idempotency and migration registration reconcile and actual concurrency tests pass. | Build against provisional unguarded account writes: rejected as unsafe. |
| THEME-PAR-04 | Preserve five immutable presets, System mode, three custom themes, approved token ranges, contrast rules, UI-022/023 and no extra UI-024 API; no public API/schema changes without exact revision approval. | Expand scope: not needed. |

## Existing operation inventory (DOC-019 proposed, /api/v1)

| Operation | Success | Response data | Verification focus |
|---|---|---|---|
| GET /themes | 200 | ThemeCollection: themes, preference, schemaVersion | Own account only; default Light for new account; no guest/personal leakage. |
| POST /themes | 201 | ThemeResult: theme, preference | name, basePreset, schemaVersion, tokens, apply, conditional expectedPreferenceRevision; idempotency and concurrent cap. |
| PUT /themes/{id} | 200 | ThemeResult | expectedRevision, name, tokens, apply, conditional expectedPreferenceRevision; stale writes and active rename vs token changes. |
| DELETE /themes/{id} | 200 | Preference | expectedRevision, expectedPreferenceRevision, confirmed=true; idempotency and atomic base fallback. |
| PUT /themes/preference | 200 | Preference | expectedRevision, discriminated preference choice; preset/System/own custom only. |

Contract reconciliation before exact implementation approval: resolve supported schema version (current schema permits any integer >=1); enforce trimmed 1–40 names, reserved names and case-insensitive uniqueness; conditionally require preference revision on apply/active updates; verify collection/default preference initialization without unexpected GET mutation, replay and delete semantics; define safe validation issue paths, exact response status/error and revision behavior without inventing API changes. Import/export remains client-side file handling with server revalidation on save. No additional endpoints.

## Implementation and verification sequence (after approval of eligible slice)

1. Inspect existing token parser and canonical contrast matrix; add focused regression fixtures only where coverage is missing, including malformed/unknown keys and inaccessible derived pairs. Reuse existing Vitest.
2. Review exact DOC-019/017/018 and deletion changes, propose contract amendments if needed. Reserve shared migration identifiers only with owners. Real MySQL disposable rehearsal: owner-scoped FK, normalized name uniqueness, exclusive mode constraints, atomic preference and theme writes, rollback, 3-theme concurrent cap.
3. Implement domain/repository and real HTTP handlers using approved existing identity/CSRF, common error envelopes, safe decimal revisions, server-side validation and shared idempotency where required. No public route mount or deployment.
4. Verify both account deletion vs theme mutation commit orderings, no post-fence reads/writes, FK cleanup of preferences before themes before identity, recovery/restore replay compatibility. No token/cache leak. Coordinate with Track B before shared code changes.
5. Real FE handoff after eligible integration: UI-022/023 via React Query, account-scoped cache/load/focus/reconnect, failed apply preserves confirmed preference, guest/public Light, cross-account isolation, unchanged PDF/recipient/ink geometry. UI-024 stays existing showcase. Existing Playwright/axe and manual visual checks; no duplicate mock workflow.
6. Record exact commits and evidence, integrate under existing gates only. WP-0407 and public release stay pending.

No new production implementation, schema migration, gate change, paid provisioning or provider setup has occurred in this proposal. The original proposal contained no implementation. The owner has since approved THEME-PAR-01–04 as recorded above; later material wire/schema/security decisions require their normal exact review.

<a id="theme-http-v01--exact-contract-reconciliation-proposed-not-approved"></a>
## THEME-HTTP v0.1 — exact contract reconciliation (APPROVED DECISIONS)

Review baseline: develop `f546a67857ca50c7a820eadaab221f7a683808b8`; main `5526fe0429cf6bda7dd21c65b2c14819b99d2297`; deletion PR #92 head `6be6a05b4bc92865e223c95f97a2c9db06643123`. Governing sources: DOC-008 REQ-022–026, DOC-012 v0.21, DOC-017/018/019 v0.3, ADR-056/058, existing OpenAPI 3.1 and SEC-03/04, SA-01–03. Canonical HTML blobs read back: design system `708fa9055158cba4bea0c53548096f81e33bd19f`, screens `3a8986eb359aae40ceafffb1e596ab53fd91693b`. No visual changes.

### Approved material choices (original proposal wording)

| ID | Recommendation | Alternative / consequence |
|---|---|---|
| THEME-HTTP-01 | Keep existing wire enum `Inter\|system` (the backslash is Markdown table escaping); convert `system` to shared parser value `system sans-serif` at the API boundary and back on output. Export/import uses the same versioned wire shape. Only schemaVersion 1 initially; reject other versions. Strict 20 editable keys and existing normalized hex/contrast validation; no arbitrary CSS. | Change the OpenAPI enum to the internal literal: simpler mapper, but unnecessary contract churn. Accepting both forever makes versioning ambiguous. |
| THEME-HTTP-02 | Default preference is virtual PRESET Light, revision string `0` if no row exists. GET is passive and performs no insert. Under the existing account guard, first meaningful preference change creates revision `1`; identical selection is a no-op. Custom theme starts at revision `1`. Use unsigned BIGINT bounds, never JS Number. | Create preference during account creation: couples theme migrations to identity and requires a backfill. |
| THEME-HTTP-03 | POST apply and PUT active/apply require expectedPreferenceRevision; active name-only rename can save without Apply but still checks both revisions. Active token change requires apply=true. Increment each affected revision once per meaningful change; active token change also increments preference revision so cross-device sync sees it. No-op preserves revisions. DELETE always requires confirmed=true and both revisions; active deletion switches to base, or Light if base unavailable, atomically. | Last-write-wins or updating theme and preference separately violates existing concurrency and atomicity rules. |
| THEME-HTTP-04 | Strict trimmed 1–40 character names, case-insensitive uniqueness under account lock, all five preset names and System reserved; propose NFC plus locale-independent lowercase normalized key, reject if normalized key exceeds existing 40-character column bound; retain display name. Coordinate Unicode length/collation fixtures with migration review. Fourth create/duplicate/import rejected under guard. | DB collation alone does not guarantee chosen normalization or deterministic reserved-name matching. |
| THEME-HTTP-05 | Retain account-session, same-origin session-bound CSRF for writes and private/no-store for all responses; classify theme reads/writes as passive under SA-01–03 (no idle extension). Use existing account authority for protected reads and mutations, not a second fence. Conceal foreign/missing custom IDs with 404; 422 safe validation issues, 409 stale revision/quota/name/idempotency conflicts. Validate saved custom config on apply, fail closed if invalid. | Active clock touch requires explicit classification and can extend a session via background sync; bypassing the guard races deletion. |
| THEME-HTTP-06 | POST/DELETE use existing DOC-018 idempotency design: actor+operation+key scoped, normalized request fingerprint, atomically commit safe reference, permission checked before replay. Same key/different payload conflicts; no response caching or raw secrets. Replay of subsequently deleted custom creation returns concealed unavailable rather than recreating it; DELETE replay returns current authorized preference without re-deleting. Use reviewed shared storage, retention and account-deletion cleanup; exact provider/schema/key lifetime remains separate coordination review. | Dedicated theme ledger or in-memory replay would duplicate infrastructure or fail on restart. |
 
The existing five operation IDs, paths, statuses and success DTOs remain proposed in OpenAPI; no extra endpoint. Exact schema amendment, wire example validation, error code naming, Unicode and bounded body checks, shared idempotency provider/retention, migration DDL and recovery cleanup are still required before implementing guarded HTTP/persistence. Import file size limit 100,000 bytes before parsing remains client-side, with all persisted values independently validated by server.

### First eligible code batch

Added focused pure regression candidates to the existing design-token unit suite: reject omitted/replaced keys and inherited values; reject derived interaction contrast failures even when ordinary text remains readable; normalize lowercase colors without changing canonical preset data. No parser behavior changed. Existing tests already cover all five presets and many invalid input shapes, so avoid duplicating those. Source-level test assertions do not establish HTTP acceptance.

The server workspace still has no design-token dependency. The account authority implementation exists on develop; PR #136 is a disposable rehearsal merged into the deletion feature, not a permanent migration registration or a public activation. PR #92 is open, with REC-02 on #145; shared idempotency and preference/theme cleanup/recovery remain unresolved. No final migration number allocated, no server workspace dependency, API, DDL, or route added.

Verification: remote-only draft candidate. Local GitHub DNS resolution failed, available Node is v22.16.0, pnpm is absent, and no checkout is available. Pinned formatter, full preflight, graph validation, Vitest and MySQL not run in this environment. Existing graph declarations unchanged. Require standard exact-head CI and pinned preflight before review-ready integration. No production or permanent branch changes.

### THEME-HTTP approval — 2026-12-17 IST

Owner explicitly approved THEME-HTTP v0.1, THEME-HTTP-01–06, on 2026-12-17 IST at exact `3c8dab522ce05754ba9a66e4ecd5c173a80f2196` ([approval](https://github.com/gouthammanigonda/mudra/pull/111#issuecomment-7783848092)). The approved choices authorize eligible implementation; exact migration registration, shared idempotency provider/retention, deletion cleanup, integration and public release remain gated.

### Isolated theme rules candidate — 2026-12-17 IST

Added isolated pure theme transition rules, shared version-one wire token validation, and regression candidates for defaults, name normalization, capacity, revision conflicts, active rename/apply and delete fallback. Server declares only the existing workspace design-tokens dependency; its build/typecheck/test scripts build tokens first, and token package files include dist for deploy packaging. No new third-party dependency. The OpenAPI theme schemaVersion fields require 1, and POST apply=true requires expectedPreferenceRevision. Remaining exact runtime error mapping, HTTP envelope checks, durable replay, schema/migration review, account cleanup and both real MySQL commit orders remain pending. No repository, HTTP handler, DDL, route mount or production change. Pinned formatter/preflight and CI pending; frozen install and container package readback required. Existing graph declarations unchanged.

### Exact-head CI correction — 2026-12-17 IST

Engineering CI [49891630803](https://github.com/gouthammanigonda/mudra/actions/runs/49891630803) on `b10b7df46f5054e845c16f6a3233a9cc7c22c4a6` passed locked dependency installation but failed pinned Prettier for the two new server theme rule files. Typecheck, unit, build and database verification did not run in that workflow. Local pinned toolchain remains unavailable. Temporary draft-only read-permission workflow runs the repository-pinned formatter on those two files and emits exact formatted bytes for reviewed readback, followed by full preflight. Remove the temporary workflow before integration. No gate bypass, persistence, migration allocation, or release change.

### Pinned formatting and full preflight evidence — 2026-12-17 IST

Draft-only [workflow 49892295980](https://github.com/gouthammanigonda/mudra/actions/runs/49892295980) at `265d6ad62cb52377698801769df09bc47776e0c7` ran pinned Node 24/pnpm 10.11.0/Prettier 3.5.3 and passed frozen install, formatting, diff check and `pnpm preflight:full` on the formatted worktree. Design-tokens 12/12, server 157/157 (including four theme-rule tests). Exact formatted source bytes retrieved from job 153756225795; temporary workflow removed. Original unformatted standard engineering CI failed as expected; staging image, authentication rehearsal and frontend acceptance passed on the original draft. Synchronize with develop `200679c79433512d4d247c38141fb0a0455d79a9` (BE-A guarded upload reservation). Fresh ordinary exact-head CI, graph and database checks remain mandatory; no theme persistence/migration or HTTP activation yet.
