# Mudra — Consolidated Database Decision Proposal (`DB-01`–`DB-06`)

- **Proposal ID:** `DB-PROP-001`
- **Version:** `v0.1`
- **Status:** **Approved for permanent development registration only (`DB-01`–`DB-06`, `2026-12-22 IST`)** against `origin/develop` `d93f92cb745511082e319bd08d105d05039601d0` (following conditional prep approval against `92253cd76dd752a62b7e62fd442d3cee3d47db62` and merged PR `#203`). **No hosted migration, global pool isolation change, live OCI operation, worker activation, paid provisioning, or deployment is approved.**
- **Prepared against `origin/develop`:** `92253cd76dd752a62b7e62fd442d3cee3d47db62` (post-PR `#194`, `#197`, `#199`, `#200`, `#201`, `#202`); permanent development registration baseline: `d93f92cb745511082e319bd08d105d05039601d0` (post-PR `#203`)
- **Date:** 2026-12-22 IST
- **Scope boundary:** Authorizes permanent **development** registration of `0021_custom_theme`, `0022_theme_preference`, and `0023_background_job` in the disposable CI-only `combined-migration-candidate.ts` provider with `DB-04`–`DB-06` Phase 1 refinements (`job.type ascii_bin`, SQL-mode-independent original-JSON UUIDv4 `CHECK`, `_ascii` literal introducer for dump/restore parity, 23-key `migration-readback.mjs`, and explicit `0/6/9/20/22 -> 23` upgrade evidence). **No hosted schema DDL, no global isolation default change in `database.ts`, no live OCI deletion, no worker enablement, no `#92`/`#145` merge, and no production deployment is authorized.**

---

## 1. Current Baseline & PR Reconciliation

### 1.1 Registered Development Prefix (`0001`–`0020`, immutable)

`combined-migration-candidate.ts` registers exactly **20** keys under the disposable CI-only `--combined-development` command (alias `--combined-rehearsal`, `BFR-01-ALLOC-C v0.1`):

- `0001`–`0006`: Identity (`user`, `account`, `session`, `verification`, `rate_limit_counter`, `identity_token_gate`)
- `0007`–`0009`: Runtime configuration v1 DDL + atomic seed
- `0010`: `identity_delete_challenge`
- `0011`–`0015`: Document/storage core (`document`, `storage_object`, `upload_reservation`, `document_file`, `document_page`)
- `0016`: `identity_delete_fence`
- `0017`–`0019`: Retention v2 DDL + atomic data transition
- `0020`: `upload_idempotency_record` (`idempotency_record`)

Hosted execution remains gated behind `BFR-01-REC Option 1` (isolated Oracle managed MySQL restore), verified writer shutdown, compatible release/rollback artifacts, and separate execution approval.

### 1.2 Related Open PRs Reconciled (All Remain Drafts — Preserved Untouched)

| PR | Branch | Base | Head SHA | CI Status | Scope & Dependency on `DB-01`–`DB-06` |
|---|---|---|---|---|---|
| [`#92`](https://github.com/gouthammanigonda/mudra/pull/92) | `feature/account-deletion` | `develop` | `fee394f1cde4b2fa101e8f8e0a22020320edc300` | 6/6 `SUCCESS` (2026-12-20) | `DEL v0.1`: account deletion flow, `deletion-cleanup.ts`, injected same-tx readiness callback. **No new migration keys** (uses `0010`/`0016` already on `develop`). Requires `DB-01`/`DB-02` theme cleanup and `DB-03`–`DB-05` cleanup job readiness before full account deletion completion. |
| [`#111`](https://github.com/gouthammanigonda/mudra/pull/111) | `backend/theme-api-planning` | `develop` | `31a729eef9f31bf3c463cbf4ee8467027be882fb` | 7/7 `SUCCESS` (2026-12-20) | `WP-0407` early theme slice: `theme-table-ddl.ts` (**exact source for `DB-01` and `DB-02`**), `theme-repository.ts`, `theme-cleanup.ts`, `theme-migration.smoke.ts`, `theme-http.smoke.ts`. Extends disposable combined provider from 20 to 22 keys (`0021`, `0022`). Needs sync with current `develop` (`92253cd7`) before integration. |
| [`#145`](https://github.com/gouthammanigonda/mudra/pull/145) | `backend/rec02-recovery-storage-review` | `feature/account-deletion` | `152bce2afedddab728ea47ba998578801716046e` | 6/6 `SUCCESS` (2026-12-20) | `REC-02`: `s3-recovery-ledger.ts`, synthetic restore inventory/replay, `recovery-dump-import.smoke.ts`. **No new MySQL migration keys**. Depends on `#92` and live independent ledger operational proof (`REC-C01/02`). |

*(Isolated evidence-only PR `#176` remains unmerged and outside this registration proposal.)*

---

## 2. Empirical MySQL Evidence (`DB-04`, `DB-05`, `DB-06`)

Measured on disposable Homebrew MySQL `9.7.1` (`+00:00` UTC, `InnoDB`, matching the 20-key schema from `migrate --combined-development` plus proposed `job` table with 3 rows: `...0001` matching `ORIGINAL_SETTLEMENT`, `...0002` unrelated `EMAIL_SEND`, `...0003` unrelated account `ORIGINAL_SETTLEMENT`):

| Case | Query / Isolation | `EXPLAIN` Plan | `performance_schema.data_locks` Held on `job` | Unrelated Rows / Inserts Blocked? |
|---|---|---|---|---|
| **Baseline** *(current audit `F1`)* | Unindexed `JSON_EXTRACT(payload, '$.intentId')` under default `REPEATABLE-READ` | `Index scan on job using PRIMARY` | `X` on **all rows** (`...0001`, `EMAIL_SEND ...0002`, `ORIGINAL_SETTLEMENT ...0003`) + `supremum pseudo-record` | **Yes — locks every job & blocks all inserts** |
| **Case 1** | Unindexed JSON under `READ-COMMITTED` | Full `PRIMARY` scan (non-matching rows temporarily locked then released) | `X,REC_NOT_GAP` on matching row `...0001` | Transiently scanned/locked; no persistent lock or gap lock |
| **Case 2** | Indexed `intent_id` (`job_type_intent_idx (type, intent_id, id)`) under `REPEATABLE-READ` | `Covering index lookup on job using job_type_intent_idx` | `X` on `job_type_intent_idx` `...0001`, **`X,GAP` on next key `...0003`**, `X,REC_NOT_GAP` on `PRIMARY ...0001` | No record lock on `...0002`/`...0003`; **gap lock remains** |
| **Case 3** *(recommended)* | Indexed `intent_id` (`job_type_intent_idx (type, intent_id, id)`) under `READ-COMMITTED` | `Covering index lookup on job using job_type_intent_idx` | `X,REC_NOT_GAP` on `job_type_intent_idx` `...0001`, `X,REC_NOT_GAP` on `PRIMARY ...0001` | **No — exact matching row only, zero gap lock** |
| **Case 4** *(`DB-05`)* | `INSERT` uppercase UUIDv4 `'11111111-1111-4111-8111-11111111111A'` with `CHECK (REGEXP_LIKE(..., 'c'))` | — | — | **Rejected:** `ERROR 3819 (HY000): Check constraint 'chk_job_intent_uuid' is violated.` |

Existing `EXPLAIN` on `upload_reservation` (`WHERE (owner_id = ? AND BINARY owner_id = BINARY ?) OR document_id IN (?) ORDER BY id FOR UPDATE`) also performs a `PRIMARY` scan on small tables; under `REPEATABLE-READ` that acquires `supremum` gap locks, whereas `READ-COMMITTED` drops non-matching row locks immediately after evaluation.

---

## 3. Individual Decision Proposals

### `DB-01` — Permanent migration `0021_custom_theme`

- **Recommended solution:** Permanently allocate and register `0021_custom_theme` immediately after `0020_upload_idempotency_record` in the coordinated development provider (`combined-migration-candidate.ts`), reusing the exact reviewed `themeTableDdl.customTheme` DDL from PR `#111` (`apps/server/src/infrastructure/database/theme-table-ddl.ts`):
  - `id CHAR(36) ascii_bin PK`, `user_id VARCHAR(36) utf8mb4_0900_ai_ci`, `name VARCHAR(40)`, `name_normalized VARCHAR(40) utf8mb4_0900_bin`, `base_preset` (`CHECK` in 5 canonical presets), `schema_version = 1`, `revision > 0`, `tokens JSON` (`JSON_TYPE = 'OBJECT'`), UTC `DATETIME(3)` timestamps.
  - `UNIQUE KEY theme_user_id_uk (user_id, id)` (enables composite FK ownership enforcement from `theme_preference`).
  - `UNIQUE KEY theme_user_name_uk (user_id, name_normalized)`.
  - `FOREIGN KEY (user_id) REFERENCES user (id) ON DELETE RESTRICT ON UPDATE RESTRICT`.
- **Alternatives:**
  1. *Keep `0021` unregistered in disposable rehearsal only:* Delays `0023_background_job` ordering indefinitely (since `0023` is conditionally gated behind `0021`–`0022`).
  2. *Number `0023_background_job` as `0021` ahead of themes:* Breaks previously documented reservations (`BFR-01-ALLOC-A/B`) and `#111` CI evidence (`0020 -> 0021 -> 0022`).
- **Trade-offs:** Preserves immutable `0001`–`0020` prefix and reuses `#111`'s tested DDL verbatim; requires synchronizing and reviewing `#111` against current `develop` (`92253cd7`).
- **Affected files:** `apps/server/src/infrastructure/database/theme-table-ddl.ts` (from `#111`), `apps/server/src/infrastructure/database/combined-migration-candidate.ts`, `apps/server/tests/integration/theme-migration.smoke.ts`, `.github/workflows/ci.yml`, `docs/04-planning/API_EXECUTION_PLAN.md`.
- **Migration compatibility:** Strict forward-only after `0020`. Zero effect on `0001`–`0020` ledger entries or timestamps. Supports fresh (0→21+), identity (6→21+), config (9→21+), and current dev (20→21+) upgrades. `ON DELETE RESTRICT` matches existing schema conventions.
- **Security implications:** Composite `UNIQUE (user_id, id)` enforces tenant isolation in DB; `CHECK` prevents arbitrary preset IDs and non-object JSON; max-3 custom theme cap and token allowlist remain enforced under account lock in `theme-repository.ts` / `theme-rules.ts`. No arbitrary CSS stored. Note `account-cleanup-readiness.ts` already flags `custom_theme` in `unmountedReferenceTableNames` until `#111`'s `theme-cleanup.ts` readiness participant is composed.
- **Acceptance requirements:** Synchronize `#111` with `develop`; confirm `0001`–`0020` untouched, fresh/6→/9→/20→22 upgrade parity, interrupted-DDL fail-closed, repeat zero-op, old-20-provider rejection after 22, and MySQL `8.4` CI + `theme-repository.smoke.ts` / `theme-http.smoke.ts` markers green. **Hosted execution remains separately gated behind `BFR-01-REC Option 1`.**

---

### `DB-02` — Permanent migration `0022_theme_preference`

- **Recommended solution:** Permanently allocate and register `0022_theme_preference` immediately after `0021_custom_theme` in the same coordinated batch, reusing the exact reviewed `themeTableDdl.preference` DDL from PR `#111`:
  - `user_id VARCHAR(36) utf8mb4_0900_ai_ci PK`, `mode` (`SYSTEM` | `PRESET` | `CUSTOM`), `preset_id` (nullable, 5 presets), `custom_theme_id` (nullable `CHAR(36) ascii_bin`), `revision > 0`, `updated_at DATETIME(3)`.
  - `FOREIGN KEY (user_id) REFERENCES user (id) ON DELETE RESTRICT ON UPDATE RESTRICT`.
  - `FOREIGN KEY (user_id, custom_theme_id) REFERENCES custom_theme (user_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT`.
  - Mutual-exclusivity `CHECK` constraint enforcing exact nullable column combinations for `SYSTEM`, `PRESET`, and `CUSTOM`.
- **Alternatives:**
  1. *Store preference as columns on `user`:* Violates `DOC-017` physical schema and forces `ALTER TABLE user` on the frozen identity prefix (`0001_identity_user`).
  2. *Defer `0022` separately from `0021`:* Leaves `custom_theme` unusable without preference persistence and breaks `#111`'s atomic slice.
- **Trade-offs:** Zero mutation to `user`; composite FK guarantees a user can never reference another user's custom theme even on a buggy query; adds one cleanup ordering step (`theme_preference` deleted before `custom_theme`).
- **Affected files:** Same coordinated set as `DB-01` (`theme-table-ddl.ts`, `combined-migration-candidate.ts`, `theme-cleanup.ts`, `theme-migration.smoke.ts`, `theme-repository.smoke.ts`, `.github/workflows/ci.yml`).
- **Migration compatibility:** Strict forward-only after `0021_custom_theme`. No impact on `0001`–`0020`.
- **Security implications:** Composite FK prevents cross-account theme linkage; `ON DELETE RESTRICT` guarantees an active custom theme cannot be orphaned (delete must switch preference to base atomically first). `account-cleanup-readiness.ts` already flags `theme_preference` in `unmountedReferenceTableNames` until `#111`'s cleanup participant is registered.
- **Acceptance requirements:** Co-verified with `DB-01` (`0020 -> 0021 -> 0022`), including cross-account FK rejection, `CHECK` mode exclusivity, active-theme delete fallback, fenced account cleanup (`theme_preference` before `custom_theme`), and `#92` readiness composition test.

---

### `DB-03` — Permanent migration `0023_background_job`

- **Recommended solution:** Permanently allocate and register `0023_background_job` **after** `0021_custom_theme` and `0022_theme_preference` in the coordinated development provider, reusing the reviewed `job` DDL from `apps/server/tests/integration/cleanup-job-schema.ts` **amended with `DB-04` and `DB-05`**.
  - Keeps existing columns (`id`, `document_id`, `type`, `logical_key UNIQUE`, `payload JSON`, `state`, `run_at`, `lease_until`, `lease_owner`, `fence BIGINT UNSIGNED`, `attempt`, `max_attempts`, `error_code`, `created_at`, `updated_at`), restrictive `FOREIGN KEY (document_id) REFERENCES document(id)`, and existing indexes (`job_due_idx`, `job_lease_idx`, `job_document_idx`).
  - Adds `intent_id` + `INDEX job_type_intent_idx (type, intent_id, id)` (`DB-04`) and canonical lowercase UUIDv4 `CHECK` (`DB-05`).
  - Adds `CHECK` constraints? Keep minimal: only `DB-05`'s `chk_job_intent_uuid` (plus optional `CHECK (state IN ('PENDING','RUNNING','SUCCEEDED','FAILED','CANCELLED'))` if desired — defer extra constraints unless separately approved).
- **Alternatives:**
  1. *Keep `job` inside the disposable `bfr02_job_candidate_migration` ledger:* Blocks `account-cleanup-readiness.ts` from leaving `inventoryComplete: false` in real composition (`REV-BFR02-13`).
  2. *Register `0023` before `0021`–`0022`:* Explicitly prohibited by existing `BFR-01`/`BFR-02` compatibility rules (would break inserting `0021`–`0022` ahead of `0023`).
- **Trade-offs:** Unblocks durable `ORIGINAL_SETTLEMENT` job persistence and future BFR-05/WP-0405/0406 job consumers using one table (no second queue); requires explicit owner approval of the exact `0023` DDL incorporating `DB-04`/`DB-05` before adding to `combined-migration-candidate.ts`.
- **Affected files:** New migration module (e.g. `apps/server/src/infrastructure/database/background-job-migration.ts`, reusing `cleanup-job-schema.ts` DDL), `apps/server/src/infrastructure/database/combined-migration-candidate.ts`, `apps/server/src/infrastructure/database/account-cleanup-readiness.ts`, `apps/server/tests/integration/cleanup-job-migration.smoke.ts`, `apps/server/tests/integration/cleanup-job-trial.ts`, `apps/server/tests/integration/bfr02-readiness-and-settlement.smoke.ts`, `.github/workflows/ci.yml`.
- **Migration compatibility:** Strict forward-only after `0022_theme_preference`. Requires retiring/replacing the disposable `bfr02_job_candidate_migration` rehearsal ledger in favor of the registered `0023` key in `kysely_migration`. Existing 20-entry prefix unchanged; requires verifying `0->23`, `6->23`, `9->23`, `20->23`, `22->23`, zero-op repeat, and dump/import parity.
- **Security implications:** Restrictive FK prevents silent document deletion while jobs exist; `logical_key UNIQUE` prevents duplicate enqueues; `BINARY` case-sensitive `lease_owner` and `BIGINT UNSIGNED` monotonic `fence` prevent stale worker completion. Payload remains strictly bounded (no raw storage keys or user content). Production worker entrypoint (`entrypoints/worker.ts`) remains connectivity-only until separate activation approval.
- **Acceptance requirements:** Full parity across fresh/6→/9→/20→/22→23 baselines, old-provider rejection, scoped MySQL grants check (no `DROP` or global privileges), `cleanup-job.smoke.ts` + `bfr02-readiness-and-settlement.smoke.ts` passing against registered `0023`, and real cross-account contention smoke confirming zero unrelated-row locking (`DB-04`).

---

### `DB-04` — Resolve BFR-02 Audit `F1` via Indexed Intent Identifier

- **Recommended solution:** Add a **`STORED` generated column** (or explicit nullable column — **primary recommendation: `STORED` generated column**, zero drift risk!) to `0023_background_job`:
  ```sql
  intent_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin
    GENERATED ALWAYS AS (
      CASE WHEN type = 'ORIGINAL_SETTLEMENT'
        THEN CAST(JSON_UNQUOTE(JSON_EXTRACT(payload, '$.intentId')) AS CHAR(36))
        ELSE NULL
      END
    ) STORED,
  INDEX job_type_intent_idx (type, intent_id, id)
  ```
  Update `account-cleanup-readiness.ts` (`lines 422-430`) to query:
  ```sql
  SELECT id, state, JSON_UNQUOTE(JSON_EXTRACT(payload, '$.objectId')) AS object_id
  FROM job
  WHERE type = 'ORIGINAL_SETTLEMENT'
    AND intent_id = ${intent.intentId}
  ORDER BY id FOR UPDATE
  ```
  *(Note: `intent_id` uses `ascii_bin`, so equality is inherently byte-exact/case-sensitive without a `BINARY` cast that could block index use.)*
- **Alternatives:**
  1. *Explicit nullable `intent_id` column populated by writers:* Equally fast index lookup (empirically verified in Section 2, Cases 2–3), slightly simpler DDL on older MySQL tools, **but** allows `intent_id` to drift from `payload.intentId` if a future writer forgets to populate it or updates `payload`.
  2. *Prefix scan on `logical_key LIKE 'original-settlement:<intentId>:%'`:* Avoids DDL change, **but** silently misses any `ORIGINAL_SETTLEMENT` row with a non-matching/malformed `logical_key` — unacceptable fail-closed regression.
  3. *Drop `FOR UPDATE` on `job` lookup:* Eliminates lock contention **but** risks missing concurrent inserts from uncoordinated writers outside `mudra-identity-recovery:<accountId>`.
- **Trade-offs:** `STORED` generated column guarantees zero drift between `payload.intentId` and the index and avoids dual-writes; minor storage overhead (~36 bytes per `ORIGINAL_SETTLEMENT` row, `NULL` for other job types) and requires confirming `STORED` generated-column + secondary index compatibility on Oracle managed MySQL `26.10.0-cloud` (supported in MySQL 5.7+/8.0+/8.4/9.x; verify in `BFR-01-REC Option 1`).
- **Affected files:** New `0023_background_job` migration module (replacing `cleanup-job-schema.ts` DDL in coordinated registration), `apps/server/src/infrastructure/database/account-cleanup-readiness.ts`, `apps/server/tests/integration/bfr02-readiness-and-settlement.smoke.ts`, `apps/server/tests/integration/cleanup-job-migration.smoke.ts`.
- **Migration compatibility:** Included directly in initial `0023_background_job` creation (no `ALTER TABLE` needed if approved prior to `0023` registration!). Does not alter existing `0001`–`0022` tables or `job` payload JSON shape.
- **Security implications:** Eliminates the cross-account DoS / lock-exhaustion surface where a single account's cleanup readiness check locked **all** `job` rows (including unrelated `EMAIL_SEND` and other accounts' cleanup jobs) and blocked new job inserts via `supremum` lock. Preserves fail-closed discovery of every `ORIGINAL_SETTLEMENT` row matching `intentId`.
- **Acceptance requirements:** Real MySQL `EXPLAIN` shows `job_type_intent_idx` lookup (never `PRIMARY` full scan); `performance_schema.data_locks` confirms zero locks on unrelated `EMAIL_SEND` or other accounts' `ORIGINAL_SETTLEMENT` rows; real concurrent contention smoke with Account A `inspectAccountUploadCleanupReadiness()` + Account B `createJobTrial.claim()` completes with zero deadlock and zero blocking.

---

### `DB-05` — Resolve BFR-02 Audit `F5` via Canonical Lowercase UUID Handling

- **Recommended solution:** Enforce canonical **lowercase RFC 4122 UUIDv4** across **both** the database schema (in `0023_background_job`) and query/application boundaries:
  1. **Schema `CHECK` constraint (verified on MySQL `9.7.1`, Case 4):**
     ```sql
     CONSTRAINT chk_job_intent_uuid CHECK (
       intent_id IS NULL OR REGEXP_LIKE(
         intent_id,
         '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$',
         'c'
       )
     )
     ```
     *(Empirically confirmed: `'c'` match-type makes `REGEXP_LIKE` case-sensitive, rejecting uppercase `'...111A'` with `ERROR 3819`!)*
  2. **Application validation:** Normalize/validate `intentId` (and `objectId`) with the same strict lowercase UUIDv4 check already used in `owner-original-read.ts` (`z.uuidv4().regex(/^[0-9a-f-]+$/)`) at `account-cleanup-readiness.ts` and `cleanup-job-trial.ts` (avoid silently lowercasing corrupt data in security boundaries — **reject** non-canonical UUIDs!).
- **Alternatives:**
  1. *Lowercase normalization on read/write (`LOWER()`):* Masks bugs where a writer emits non-canonical UUIDs and breaks direct `ascii_bin` index equality if applied to the column in `WHERE`.
  2. *Case-insensitive collation (`ascii_general_ci`) on `intent_id`:* Contradicts Mudra's `ascii_bin` convention for all ID/key columns (`document.id`, `storage_object.id`, `job.id`, `job.logical_key`).
- **Trade-offs:** Small, strict invariant matching `crypto.randomUUID()` and `objectIdentity()` (`private-object.ts:6`); rejects malformed/uppercase external inserts immediately at write time instead of silently failing to match during cleanup readiness.
- **Affected files:** `0023_background_job` DDL (`DB-03`/`DB-04`), `apps/server/src/infrastructure/database/account-cleanup-readiness.ts`, `apps/server/src/infrastructure/recovery/recovery-ledger.ts` (verify `accountDeletionIntentSchema` enforces lowercase regex — check during implementation), `apps/server/tests/integration/cleanup-job-trial.ts`.
- **Migration compatibility:** Included directly in initial `0023_background_job` creation. Zero impact on existing `0001`–`0022` rows (all UUIDs generated by `randomUUID()` are already lowercase).
- **Security implications:** Closes the subtle fail-open mismatch where an uppercase UUIDv4 in `job.payload.intentId` would be missed by `ascii_bin` / `BINARY` equality during `inspectAccountUploadCleanupReadiness()`, allowing premature readiness clearance.
- **Acceptance requirements:** MySQL integration test asserts uppercase UUIDv4 `intentId` insert fails with `ERROR 3819`, non-v4 UUID fails, `NULL` succeeds for non-settlement job types (e.g. `EMAIL_SEND`), and lowercase v4 succeeds and matches `job_type_intent_idx`.

---

### `DB-06` — Evaluate `READ COMMITTED` vs `REPEATABLE READ` (`DOC-018` CON-02)

- **Recommended solution:** **Approve scoped adoption of `READ COMMITTED` for explicit-lock transactional commands (aligned with `DOC-018` CON-02), NOT an unverified overnight global flag flip.**
  - **Recommended phased rollout:**
    1. **Immediate (with `DB-03`/`DB-04`):** Set `SET TRANSACTION ISOLATION LEVEL READ COMMITTED` **before `beginTransaction()`** on explicit-lock cleanup/readiness/job transactions (matching the already-merged repository pattern in `apps/server/src/domains/identity/google-link.ts:242`) and verify on real MySQL `8.4` CI + local MySQL.
    2. **Follow-on (separate reviewable PR after regression verification):** Evaluate setting connection-level default `READ COMMITTED` in `databasePoolOptions()` (`apps/server/src/infrastructure/database/database.ts`, or `SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED` on checkout) **after** auditing every existing WP-0402 identity query (especially Better Auth internal queries) that might assume repeatable snapshot reads without `FOR UPDATE`.
  - **Why `READ COMMITTED` pairs with `DB-04`:** Even *with* `job_type_intent_idx`, Case 2 shows `REPEATABLE-READ` still acquires an **`X,GAP` lock on the adjacent unrelated key `...0003`**, which can block concurrent job inserts for another account in that key range. Under `READ-COMMITTED` (Case 3), InnoDB holds **only `X,REC_NOT_GAP` on the exact matching row** — zero gap locks, zero unrelated blocking!
- **Alternatives:**
  1. *Keep global `REPEATABLE-READ` indefinitely:* Leaves `X,GAP` locks on `job_type_intent_idx` (Case 2), `supremum` locks on unindexed `OR` predicates (`upload_reservation`), and deviates from `DOC-018` CON-02 (*"Candidate isolation READ COMMITTED for explicit-lock transactional commands; verify MySQL configuration and isolation behavior under load"*).
  2. *Immediate global `SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED` for the entire pool:* Highest blast radius; could subtly change non-locking snapshot reads inside accepted WP-0402 Better Auth / identity flows (`account-profile.ts`, `recovery-request.ts`, `token-gate.ts`) without first verifying every non-locking read.
- **Trade-offs:**
  - *Benefits of `READ COMMITTED` for explicit-lock commands:* Eliminates gap/next-key locks (Case 3 vs Case 2), releases non-matching row locks immediately (Case 1), dramatically lowers deadlock frequency under concurrent multi-account traffic, matches `DOC-018` CON-02 and `google-link.ts:242`.
  - *Trade-off:* Plain (non-locking) `SELECT` reads see the latest committed state per statement rather than a transaction-start snapshot — so any command relying on consistent cross-statement reads **must** lock the relevant parent/child rows first (already standard in Mudra's `DOC-018` protocol, including our post-lock re-reads in `account-cleanup-readiness.ts` and `document-cleanup-inspection.ts`).
- **Affected files:**
  - Phase 1 (recommended now): `apps/server/src/domains/identity/account-authority.ts` or opt-in flag in `transaction-retry.ts` (`withRetryableAccountTransaction` / `withAccountTransaction`), `apps/server/src/infrastructure/database/account-cleanup-readiness.ts`, `apps/server/src/infrastructure/database/document-cleanup-inspection.ts`, and `bfr02`/`bfr03` MySQL contention tests. *(Note: MySQL prohibits changing isolation **inside** an open transaction — enforced by `pinned-identity-connection.ts:68` — so `SET TRANSACTION ISOLATION LEVEL READ COMMITTED` MUST execute right before `connection.beginTransaction()`!)*
  - Phase 2 (future, separate approval): `apps/server/src/infrastructure/database/database.ts` + full WP-0402 identity regression suite.
- **Migration compatibility:** Zero schema change; zero impact on `0001`–`0023` migration SQL or ledgers. Works identically on MySQL `8.4`, `9.7.1`, and Oracle managed MySQL `26.10.0-cloud` (standard ANSI/InnoDB isolation level). Note: MySQL `READ COMMITTED` requires `ROW` binlog format (default in MySQL 8.0+/8.4/Oracle managed MySQL).
- **Security implications:** Strengthens availability against cross-account lock contention/deadlocks without weakening row-level locking on fenced/authorized rows (`FOR UPDATE` still acquires exact `X,REC_NOT_GAP` locks). All post-lock session-expiry, deletion-fence, and owned-file-set rechecks remain mandatory and unchanged.
- **Acceptance requirements:** Verify `SELECT @@transaction_isolation` inside Phase 1 transactions equals `READ-COMMITTED`; verify `performance_schema.data_locks` matches Case 3 (zero `GAP` locks); re-run `bfr02-readiness-and-settlement.smoke.ts`, `bfr03-concurrency-and-recovery.smoke.ts`, `bfr04-configured-composition.smoke.ts`, `upload-account-authority.smoke.ts`, `upload-idempotency.smoke.ts`, and `upload-reservation.smoke.ts` under real MySQL `8.4` CI. Confirm `google-link.ts` behavior unchanged.

---

## 4. Recommended Coordinated Approval & Execution Sequence

1. **Owner approves `DB-01`–`DB-06` (`DB-PROP-001 v0.1`).**
2. **Sync & integrate PR `#111` (`DB-01` + `DB-02`):** Reconcile `#111` (`31a729ee`) with current `develop` (`92253cd7`), register `0021_custom_theme` and `0022_theme_preference`, run fresh/6→/9→/20→22 CI + theme cleanup checks, merge `#111`.
3. **Register `0023_background_job` (`DB-03` + `DB-04` + `DB-05`):** Add `0023_background_job` (with `STORED` generated `intent_id`, `job_type_intent_idx`, and `chk_job_intent_uuid`) immediately after `0022`, update `account-cleanup-readiness.ts` to query indexed `intent_id` with strict lowercase UUIDv4 validation, retire disposable `bfr02_job_candidate_migration` ledger in CI, verify `0/6/9/20/22 -> 23` parity and zero unrelated `job` row locking.
4. **Apply scoped `READ COMMITTED` (`DB-06` Phase 1):** Set `READ COMMITTED` immediately before `beginTransaction()` on explicit-lock account/cleanup/upload/job transactions (matching `google-link.ts:242`), verify zero `GAP` locks on `job_type_intent_idx`, and verify all existing BFR-02/03/04 MySQL `8.4` smokes green.
5. **Continue `#92` / `#145` integration & `BFR-01-REC Option 1`:** Wire `#111` `theme-cleanup.ts` and `account-cleanup-readiness.ts` into `#92`'s readiness callback; keep hosted Oracle migration, live OCI verification, and production activation behind their existing separate gates.

---

## 5. Owner Conditional Approval Record (`2026-12-22 IST`)

Owner conditionally approved `DB-01` through `DB-06` under `DB-PROP-001 v0.1` against `origin/develop` `92253cd76dd752a62b7e62fd442d3cee3d47db62` on `2026-12-22 IST` for **isolated development preparation and disposable CI verification only**:

- [x] **`DB-01` (conditional prep):** Isolated candidate `0021_custom_theme` (exact PR `#111` DDL, after `0020`). **Permanent registration remains separately gated.**
- [x] **`DB-02` (conditional prep):** Isolated candidate `0022_theme_preference` (exact PR `#111` DDL, after `0021`). **Permanent registration remains separately gated.**
- [x] **`DB-03` (conditional prep):** Isolated candidate `0023_background_job` (after `0021`–`0022`, reusing `cleanup-job-schema.ts` DDL plus `DB-04`/`DB-05`). **Permanent registration remains separately gated.**
- [x] **`DB-04` (approved for candidate & query):** `STORED` generated `intent_id` column + `INDEX job_type_intent_idx (type, intent_id, id)` on `job`, and indexed `account-cleanup-readiness.ts` query.
- [x] **`DB-05` (approved for candidate & validation):** `chk_job_intent_uuid` case-sensitive lowercase UUIDv4 `CHECK` constraint + non-null `ORIGINAL_SETTLEMENT` guard + strict lowercase validation in `recovery-ledger.ts`, `account-cleanup-readiness.ts`, and `cleanup-job-trial.ts`.
- [x] **`DB-06` (Phase 1 approved):** Scoped `READ COMMITTED` applied strictly before `beginTransaction()` on individually verified explicit-lock callers (matching `google-link.ts:242`). **Global pool default (`REPEATABLE-READ`) remains unchanged pending a separate WP-0402-audited PR.**

*Explicitly excluded from the conditional preparation approval: modifying `main`, changing global isolation in `database.ts`, hosted Oracle migrations, live OCI storage deletion/permission changes, paid provisioning, and production deployment.*

---

## 6. Permanent Development Registration Approval Record (`2026-12-22 IST`)

Following independent review and merge of PR `#203` (`2968b27ad92475a7253a9087e08d2eabeae58782` → `develop` `d93f92cb745511082e319bd08d105d05039601d0`), the owner authorized **permanent development registration only** (CI-only `combined-migration-candidate.ts` provider) on `2026-12-22 IST` under PR `#204` (`antigravity/db-prop-001-registration`), subject to all six conditions:

1. **Exact baseline & order (`DB-01`–`DB-03`):** Register `0021_custom_theme` → `0022_theme_preference` → `0023_background_job` strictly after `0020_upload_idempotency_record` against `origin/develop` `d93f92cb745511082e319bd08d105d05039601d0`, keeping frozen `migrations.ts` (6-key) and `runtime-config-migrations.ts` (9-key) untouched.
2. **Exact theme DDL (`DB-01`/`DB-02`):** Use exact PR `#111` `theme-table-ddl.ts` DDL; PR `#111` remains a separately coordinated theme integration (conflict resolution + `theme-cleanup.ts` readiness participant).
3. **Final `0023_background_job` DDL (`DB-03`–`DB-05`):** Retain `STORED` generated `intent_id CHAR(36) ascii_bin` + `INDEX job_type_intent_idx (type, intent_id, id)`; pin `job.type` to `CHARACTER SET ascii COLLATE ascii_bin`; validate original JSON `payload.intentId` (`JSON_TYPE = 'STRING'`, `CHAR_LENGTH = 36`, `OCTET_LENGTH = 36`, case-sensitive `REGEXP_LIKE(..., 'c')`) independent of `sql_mode`; pin `_ascii'ORIGINAL_SETTLEMENT'` for dump/restore `schemaSha256` parity; enforce `before.length > keyTablePairs.length` guard in candidate helper.
4. **23-key readback & malformed-payload fail-closed:** Extend `scripts/deployment/migration-readback.mjs` with `0023_background_job` / `background-job-development` (`migrationAuthorized: false`, read-only) and reject malformed `payload.objectId` even on `SUCCEEDED` `ORIGINAL_SETTLEMENT` rows.
5. **Upgrade, parity & concurrency evidence (MySQL `8.4` CI):** Verify `0→23`, `6→23`, `9→23`, `20→23` (`3` applied), `22→23` (`1` applied), repeat `0`, preserved prefix timestamps and domain rows, `schemaSha256`/`ledgerSha256` parity, unrecorded DDL denial, old-20-provider rejection after 23, dump/import restore, and deterministic both-order same-intent enqueue vs readiness barriers with independent obligation authority. Retire obsolete trial ledgers once equivalent registered-provider evidence passes.
6. **Deferred gates remain closed (`DB-06` Phase 2 & hosted/release):** **No hosted approval is implied.** Global pool isolation default (`REPEATABLE-READ` in `database.ts`), hosted `BFR-01-REC Option 1` Oracle restore and live migration execution, live 4-principal OCI Object Storage canary probe, production cleanup worker activation, PR `#92`/`#145` merges, `main` promotion, paid provisioning, and production deployment all remain separately gated.
