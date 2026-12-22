# Mudra — Consolidated Oracle & OCI Hosted Acceptance Runbook

- **Status:** Prepared for owner review — **NO live operations executed**
- **Baseline:** `origin/develop` `92253cd76dd752a62b7e62fd442d3cee3d47db62` + `DB-PROP-001 v0.1` isolated prep branch
- **Date:** 2026-12-22 IST
- **Governing gates:** `BFR-01-REC Option 1` (isolated Oracle managed MySQL restore), `DB-PROP-001 v0.1` (permanent registration still pending), `COST-01` (`INR 0` recurring), consolidated `BFR-01`–`04` acceptance strategy (PR `#198`)

> **WARNING:** Do **not** execute any step below against production or live OCI buckets without explicit owner authorization, verified zero-cost eligibility, and confirmed backup restoration. Never paste secrets, access keys, or private document contents into logs, PRs, or chat.

---

## 1. Prerequisites Checklist (Owner + Engineering)

- [ ] **Permanent migration registration approved** for `0021_custom_theme`, `0022_theme_preference`, and `0023_background_job` (`DB-01`–`DB-03`) — currently isolated in `db-prop-001-migration-candidate.ts` only.
- [ ] **PR integration complete** on `develop`: `#111` (theme slice + cleanup participant), `#92` (account deletion readiness composition), `#145` (independent recovery ledger), and the `DB-PROP-001` preparation PR — all with green MySQL `8.4` CI.
- [ ] **Zero-cost verification (`COST-01`):** Confirm Oracle Cloud Always Free / zero-cost eligibility for:
  - Isolated managed MySQL restore target (temporary clone/restore within free tier or verified INR 0 budget).
  - OCI Object Storage buckets (versioning enabled, lifecycle/egress caps, separate writer/cleanup/verifier/ledger principals).
- [ ] **No unapproved global isolation change:** `database.ts` stays `REPEATABLE-READ` default; explicit-lock cleanup/upload paths use per-transaction `SET TRANSACTION ISOLATION LEVEL READ COMMITTED`.
- [ ] **Signed release & compatible rollback artifacts prepared:** Record exact Git commit SHA, container/tarball digest, and previous known-good release digest before touching the host.
- [ ] **Operator credentials provisioned safely:** Stored only in host environment / secret store (never committed or echoed).

---

## 2. Phase A — Read-Only Pre-Flight & Ledger Readback

Perform on the hosted MySQL target using the **read-only / scoped migrator** identity (no DDL, no writes):

```bash
# 1. Confirm host DB version, binlog format (must be ROW for READ COMMITTED), and isolation default
mysql --ssl-mode=REQUIRED -h "$DB_HOST" -u "$DB_READONLY_USER" -p "$DB_NAME" --batch \
  -e "SELECT VERSION(), @@binlog_format, @@transaction_isolation, @@sql_mode;"

# 2. Verify forward-only scoped migrator grants (expect zero global privileges, no DROP/GRANT)
mysql --ssl-mode=REQUIRED -h "$DB_HOST" -u "$DB_READONLY_USER" -p "$DB_NAME" --batch \
  -e "SHOW GRANTS FOR CURRENT_USER();"

# 3. Capture canonical BFR-01 read-only ledger + schema SHA-256 receipt
(cd apps/server && DB_HOST="$DB_HOST" DB_PORT="$DB_PORT" DB_NAME="$DB_NAME" \
  DB_USER="$DB_MIGRATOR_USER" DB_TLS_CA_FILE="$DB_TLS_CA_FILE" \
  node --input-type=module - --bfr01-readback < ../../scripts/deployment/migration-readback.mjs) \
  > "$TMPDIR/hosted-pre-readback.json"
```

**Stop conditions:**
- Any `classification` equal to `schema-review-required` or unexpected table drift.
- `@@binlog_format` is not `ROW`.
- Migrator holds `DROP`, `SUPER`, `GRANT OPTION`, or global write privileges.
- `VERSION()` does not support `STORED` generated columns + `REGEXP_LIKE(..., 'c')` `CHECK` constraints (must be MySQL `8.0.16+`, `8.4`, or compatible Oracle managed MySQL `26.x`).

---

## 3. Phase B — `BFR-01-REC Option 1` Isolated Restore Rehearsal

Execute **before** any mutation to the live database:

1. Create an **isolated managed MySQL backup restore** from the latest verified automated backup / point-in-time recovery point.
2. Verify writer isolation: confirm the restored target has **no** public route, **no** active app/worker connection strings, and **no** outbound email/storage credentials.
3. Run the read-only readback script against the restored database and confirm `ledgerSha256` and `schemaSha256` match `$TMPDIR/hosted-pre-readback.json` verbatim.
4. Once `0021`–`0023` are permanently registered and separately authorized for rehearsal on the restored clone:
   - Execute the approved forward migration command on the **isolated restore only**.
   - Verify `EXPLAIN FORMAT=TREE` for `job` `WHERE type = 'ORIGINAL_SETTLEMENT' AND intent_id = ? ORDER BY id FOR UPDATE` uses `job_type_intent_idx` (never `PRIMARY`).
   - Verify uppercase UUIDv4 insert fails with `ERROR 3819`.
   - Verify `custom_theme`, `theme_preference`, and `job` constraints + repeat migration `applied: 0`.
   - Record timings, DDL lock duration, and post-migration readback SHA-256.
5. Verify rollback/restore drill: confirm restoring the backup recovers the exact pre-migration `ledgerSha256` and `schemaSha256` with zero data loss.
6. Tear down the temporary restore instance promptly if outside Always Free allowance.

---

## 4. Phase C — Hosted Writer Quiescence & Maintenance Window (Separately Authorized)

Only after Phase B passes and owner explicitly approves live execution:

1. Enable maintenance mode / stop public write routes at the reverse proxy.
2. Stop active Node API and worker systemd units; verify zero active non-operator DB sessions on `$DB_NAME`:
   ```bash
   sudo systemctl stop mudra-api mudra-worker
   mysql --ssl-mode=REQUIRED -h "$DB_HOST" -u "$DB_READONLY_USER" -p "$DB_NAME" --batch \
     -e "SHOW PROCESSLIST;"
   ```
3. Capture a fresh pre-change managed backup snapshot and record its backup ID.
4. Execute the approved forward migration using the exact verified artifact digest.
5. Capture post-migration `bfr01-readback` receipt and verify expected ledger keys and schema hash.
6. Start the **new** compatible release artifact and verify `/api/v1/health/ready`, `Referrer-Policy: no-referrer`, and config status endpoints.
7. Confirm rollback artifact readiness; keep production cleanup worker **disabled** until Phase D succeeds.

---

## 5. Phase D — Four-Principal Scoped OCI Object Storage Verification

Use **synthetic canary objects only** inside a dedicated non-production prefix/bucket first. Never delete real user documents.

### 5.1 Principal Separation Matrix (`REV-BFR02-02`)

| Principal | Allowed Operations | Explicitly Denied |
|---|---|---|
| **Writer** | `PutObject` / multipart upload to staging prefix | `DeleteObject`, `DeleteObjectVersion`, recovery ledger write/delete |
| **Cleanup** | `DeleteObjectVersion` scoped to approved cleanup prefix | `ListObjectVersions`, `PutObject`, recovery ledger access |
| **Verifier** | `ListObjectVersions`, `ListMultipartUploads` scoped to bucket/prefix | `PutObject`, `DeleteObject`, `DeleteObjectVersion`, recovery ledger write |
| **Recovery Ledger** | Append-only conditional `PutObject` / `GetObject` on independent ledger bucket | **All** document-bucket `DeleteObject*` permissions |

### 5.2 Probe Verification Steps

1. Confirm bucket versioning is enabled and OCI S3-compatibility endpoint serves valid TLS (`>= TLS 1.2`).
2. Upload 2 versions + 1 delete marker for a synthetic canary key `canary/<uuid>/original.pdf` plus an unrelated sibling key `canary/<uuid>/original.pdf-sibling` using the **Writer** principal.
3. Verify the **Cleanup** principal receives HTTP `403` when attempting `ListObjectVersions` or `PutObject`, and the **Verifier** principal receives HTTP `403` when attempting `DeleteObjectVersion`.
4. Verify the **Recovery Ledger** principal receives HTTP `403` when attempting any document-bucket delete.
5. Run the **Verifier** pagination continuity check across multi-page `ListObjectVersions` and `ListMultipartUploads` results (confirm `KeyMarker`/`VersionIdMarker` ordering and zero skipped markers on OCI's S3 API).
6. Run the **Cleanup** principal against the exact canary key versions **only** after verifying the synthetic write fence / oracle reports settled (no in-flight PUT or multipart upload).
7. Re-run **Verifier** `ListObjectVersions` + `ListMultipartUploads`:
   - Canary key returns zero versions and zero delete markers (not merely `HEAD 404`).
   - Sibling key `canary/<uuid>/original.pdf-sibling` remains intact.
8. Record redacted HTTP status codes, pagination behavior, and timing evidence (no access keys, signatures, or object payloads).

**Stop conditions:**
- Any principal succeeds on a denied operation (`2xx` instead of `403`).
- OCI returns ambiguous/missing pagination continuation markers (`NextKeyMarker`/`NextVersionIdMarker`).
- Unrelated sibling object disappears or is modified.
- Any cost/billing alert or non-free-tier SKU is required.

---

## 6. Post-Acceptance Gate Closure

After Phases A–D pass and evidence is reviewed by independent engineering lead + owner:

1. Record exact receipts (SHA-256 hashes, timestamps, MySQL/OCI versions, redacted principal matrix) in `docs/04-planning/PROJECT_STATUS.md`.
2. Request separate owner authorization to enable the production cleanup worker (`entrypoints/worker.ts`) and close consolidated `BFR-01`–`04` acceptance.
