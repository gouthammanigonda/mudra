# THEME-PAR v0.1 — early theme API slice (PROPOSED)

Review baseline: develop `3c6fdffdcceceed3712ae3b1caf8801fc9c92e99`; main `5526fe0429cf6bda7dd21c65b2c14819b99d2297`; account deletion PR #92 head `f7ac3b2ac4f4d91c067d760faa8e7ba868b4f74f`. 2026-12-16 IST. Owner requested dependency verification and eligible theme work. This proposal is not approval to bypass roadmap gates or modify the live application.

## Verified dependency review

- DOC-009 REQ-022–026 and DOC-008 govern behavior; DOC-012 and canonical design-reference HTML govern visuals. DOC-019 v0.3 theme routes remain explicitly proposed. DOC-017 custom_theme/theme_preference and DOC-018 user-row lock, revision and atomic apply/fallback are the persistence candidates.
- Theme APIs do not require documents, PDF storage, recipient workflow, mail or finalization. They require the registered account identity/session, existing CSRF boundary, shared account authority locks/fence (DEL-P03), owner-scoped data and deletion cleanup. DEL-01 requires removing personal preferences. PR #92 is not merged at this baseline. No theme write may survive a deletion fence or leave FK dependencies when an account is removed.
- WP-0407 depends on WP-0405 and WP-0406 in the approved roadmap; current WP-0403 entry does not authorize premature WP-0407 completion. Recommend early isolated theme preparation and implementation only after explicit sequencing approval; retain WP-0407 acceptance and release gates.
- Existing `@mudra/design-tokens` exports parseEditableTheme, resolveTheme and validateThemeContrast. Reuse this pure implementation; server currently does not declare that workspace dependency. Verify package build order, container packaging and matching canonical validation before wiring it. No new third-party library or duplicate palette/contrast algorithm.
- Shared migration registration and idempotency storage need coordination with Track A and B. Do not allocate a final migration number, alter auth tables or add an independent fence. No theme API is demonstrated implemented by this review.

## Decisions requested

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

No new production implementation, schema migration, gate change, paid provisioning or provider setup has occurred in this proposal. Approval of THEME-PAR-01–04 is requested against this exact revision; later material wire/schema/security decisions require their normal exact review.
