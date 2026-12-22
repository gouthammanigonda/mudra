# Mudra — Consolidated Oracle & OCI Hosted Acceptance Runbook

- **Status:** Prepared for owner review — **NO live operations executed**
- **Baseline:** `origin/develop` `d93f92cb745511082e319bd08d105d05039601d0` + `DB-PROP-001 v0.1` registration branch (incorporating PR `#203` ChatGPT review findings)
- **Date:** 2026-12-22 IST
- **Governing gates:** `BFR-01-REC Option 1` (isolated Oracle managed MySQL restore), `DB-PROP-001 v0.1` (development registration only; hosted migration separately gated), `COST-01` (`INR 0` recurring), consolidated `BFR-01`–`04` acceptance strategy (PR `#198`)

> **WARNING:** Do **not** execute any step below against production or live OCI buckets without explicit owner authorization, verified zero-cost eligibility, and confirmed backup restoration. Never paste secrets, access keys, dump contents, or private document contents into logs, PRs, or chat.

---

## 1. Prerequisites Checklist (Owner + Engineering)

- [ ] **Development registration reviewed & merged on `develop`:** `0021_custom_theme`, `0022_theme_preference`, and `0023_background_job` registered with green MySQL `8.4` CI and 23-key `migration-readback.mjs` parity.
- [ ] **Cross-domain integration complete** where required for full acceptance: `#111` (theme cleanup participant), `#92` (account deletion readiness composition), and `#145` (independent recovery ledger).
- [ ] **Zero-cost verification (`COST-01`):** Confirm Oracle Cloud Always Free / zero-cost eligibility for:
  - Isolated managed MySQL restore target (temporary clone/restore within free tier or verified INR 0 budget).
  - OCI Object Storage buckets (versioning enabled, lifecycle/egress caps, strictly separated principals).
- [ ] **No unapproved global isolation change:** `database.ts` stays `REPEATABLE-READ` default; explicit-lock cleanup/upload paths use per-transaction `SET TRANSACTION ISOLATION LEVEL READ COMMITTED`.
- [ ] **Signed release & compatible rollback artifacts prepared:** Record exact Git commit SHA, Docker image digest (`mudra-preview-api`), and previous known-good release digest before touching the host.
- [ ] **Actual host paths confirmed (`scripts/deployment/oracle_service.py`):**
  - Systemd units: `mudra-preview-api.service`, `mudra-auth-release.service`, `mudra-preview-nginx.service`, `mudra-preview-ingress.service`
  - Docker container: `mudra-preview-api`
  - Provisioned CA certificate: `/etc/mudra-preview-db/db-ca.pem`
  - Runtime environment file: `/etc/mudra-preview/runtime.env`
  - Static frontend directory: `/srv/mudra-auth-release`

---

## 2. Phase A — Read-Only Pre-Flight & Ledger Readback

Run over verified TLS with hostname identity verification (`--ssl-mode=VERIFY_IDENTITY`, provisioned CA, and explicit configured `$DB_PORT` — never `--ssl-mode=REQUIRED`):

```bash
DB_CA="/etc/mudra-preview-db/db-ca.pem"

# 1. Confirm host DB version, binlog format (must be ROW for READ COMMITTED), isolation default, and sql_mode
mysql --ssl-mode=VERIFY_IDENTITY --ssl-ca="$DB_CA" -h "$DB_HOST" -P "$DB_PORT" \
  -u "$DB_READONLY_USER" -p "$DB_NAME" --batch \
  -e "SELECT VERSION(), @@binlog_format, @@transaction_isolation, @@sql_mode;"

# 2. Verify forward-only scoped migrator grants (expect zero global privileges, no DROP/GRANT)
mysql --ssl-mode=VERIFY_IDENTITY --ssl-ca="$DB_CA" -h "$DB_HOST" -P "$DB_PORT" \
  -u "$DB_MIGRATOR_USER" -p "$DB_NAME" --batch \
  -e "SHOW GRANTS FOR CURRENT_USER();"

# 3. Capture canonical BFR-01 read-only ledger + schema SHA-256 receipt
(cd apps/server && DB_HOST="$DB_HOST" DB_PORT="$DB_PORT" DB_NAME="$DB_NAME" \
  DB_USER="$DB_MIGRATOR_USER" DB_TLS_CA_FILE="$DB_CA" \
  node --input-type=module - --bfr01-readback < ../../scripts/deployment/migration-readback.mjs) \
  > "$TMPDIR/hosted-pre-readback.json"
```

> **Note on privilege separation:** The narrowly scoped `$DB_MIGRATOR_USER` and application runtime user intentionally lack global `PROCESS` privilege and **cannot** observe other accounts' database sessions. Writer quiescence verification in Phase C requires a **separate authorized operator/admin identity** (or Oracle Cloud Monitoring / Console session view).

**Stop conditions:**
- Any `classification` equal to `ledger-review-required` or `schema-review-required`.
- `@@binlog_format` is not `ROW`.
- Migrator holds `DROP`, `SUPER`, `GRANT OPTION`, or global write privileges.
- `VERSION()` does not support `STORED` generated columns + `JSON_TYPE`/`CHAR_LENGTH`/`OCTET_LENGTH`/`REGEXP_LIKE(..., 'c')` `CHECK` constraints.

---

## 3. Phase B — `BFR-01-REC Option 1` Isolated Restore Rehearsal

Execute **before** any mutation to the live database:

1. Create an **isolated managed MySQL backup restore** from the latest verified automated backup / point-in-time recovery point.
2. Verify writer isolation: confirm the restored target has **no** public route, **no** active `mudra-preview-api` container or worker connections, and **no** outbound email/storage credentials.
3. Run the read-only `bfr01-readback` script against the restored database (`--ssl-ca="$DB_CA"`, `$DB_PORT`) and confirm `ledgerSha256` and `schemaSha256` match `$TMPDIR/hosted-pre-readback.json` verbatim.
4. **Data-equality verification (schema/ledger hashes alone do NOT prove restored application-data equality):**
   - Inside a restricted private scratch directory (`umask 077`, never printed or uploaded), capture deterministic ordered logical-dump digests from both source (consistent snapshot) and restored clone using an authorized backup/recovery operator identity:
     ```bash
     umask 077
     dump_digest() {
       mysqldump --ssl-mode=VERIFY_IDENTITY --ssl-ca="$DB_CA" -h "$1" -P "$2" \
         -u "$DB_BACKUP_USER" -p --single-transaction --skip-lock-tables \
         --no-tablespaces --set-gtid-purged=OFF --skip-comments --skip-dump-date \
         --order-by-primary --skip-extended-insert --skip-add-locks \
         --no-create-info --skip-triggers "$DB_NAME" | sha256sum | awk '{print $1}'
     }
     ```
   - Compare the two SHA-256 digests and sanitized per-table row counts (no row payloads, emails, or tokens in logs).
5. On the **isolated restore only** (with separate execution approval):
   - Execute the approved forward migration via the reviewed pinned container image.
   - Verify `EXPLAIN FORMAT=TREE` for `job` `WHERE type = 'ORIGINAL_SETTLEMENT' AND intent_id = ? ORDER BY id FOR UPDATE` uses `job_type_intent_idx` (never `PRIMARY`).
   - Verify `performance_schema.data_locks` directly (using an authorized admin session) shows only `X,REC_NOT_GAP` with zero `GAP` locks under scoped `READ COMMITTED`.
   - Verify `chk_job_intent_uuid` rejects uppercase, non-v4, missing, JSON `null`, non-string, oversized valid-prefix, and non-ASCII `payload.intentId` with `ERROR 3819` even under `SET SESSION sql_mode = ''`.
   - Verify `custom_theme`, `theme_preference`, and `job` constraints + repeat migration `applied: 0`.
   - Record timings, DDL lock duration, and post-migration `bfr01-readback` receipt (`classification: "background-job-development"`, `ledgerCount: 23`, `migrationAuthorized: false`).
6. Verify rollback/restore drill: confirm restoring the pre-change backup recovers the exact pre-migration `ledgerSha256`, `schemaSha256`, **and** deterministic data-dump SHA-256.
7. Tear down the temporary restore instance promptly if outside Always Free allowance.

---

## 4. Phase C — Hosted Writer Quiescence & Maintenance Window (Separately Authorized)

Only after Phase B passes and owner explicitly approves live execution:

1. Stop public ingress / enable maintenance response while preserving firewall rules (`mudra-preview-ingress.service` stays active unless explicitly amended):
   ```bash
   sudo systemctl stop mudra-preview-nginx.service mudra-preview-api.service
   # Confirm the Docker container is fully stopped (no residual process holding DB connections)
   sudo docker ps --filter name='^/mudra-preview-api$' --format '{{.Names}} {{.Status}}'
   ```
2. Verify zero active application/worker sessions on `$DB_NAME` using a **separate authorized operator/admin DB identity** with `PROCESS` visibility (do **not** rely on the narrowly scoped migrator user):
   ```bash
   mysql --ssl-mode=VERIFY_IDENTITY --ssl-ca="$DB_CA" -h "$DB_HOST" -P "$DB_PORT" \
     -u "$DB_ADMIN_USER" -p --batch \
     -e "SELECT ID, USER, HOST, DB, COMMAND, TIME, STATE FROM information_schema.PROCESSLIST WHERE DB = '$DB_NAME';"
   ```
3. Capture a fresh pre-change managed backup snapshot and record its backup ID.
4. Execute the approved forward migration inside the reviewed release container (with `--env-file /etc/mudra-preview/runtime.env` and mounted `/etc/mudra-preview-db/db-ca.pem`, using the scoped migrator credentials injected only for this command).
5. Capture post-migration `bfr01-readback` receipt and verify expected 23-key ledger and schema SHA-256.
6. Activate the **new** provenance-verified Docker release digest via the existing reviewed systemd/Docker deployment flow (`mudra-preview-api.service`, then `mudra-preview-nginx.service`), and verify `/api/v1/health/ready`, `Referrer-Policy: no-referrer`, and config status endpoints.
7. Keep rollback image digest ready; keep any production cleanup worker **disabled** until Phase D succeeds and is separately authorized.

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
| **Synthetic Fixture Setup Actor** *(temporary canary setup only, never used by app/worker)* | `DeleteObject` (create delete marker only) strictly scoped to `canary/*` test prefix | All non-canary prefixes, permanent `DeleteObjectVersion`, recovery ledger |

### 5.2 Probe Verification Steps

1. Confirm bucket versioning is enabled and OCI S3-compatibility endpoint serves valid TLS (`>= TLS 1.2`).
2. Using the **Writer** principal, upload 2 versions for synthetic canary key `canary/<uuid>/original.pdf` plus an unrelated sibling key `canary/<uuid>/original.pdf-sibling`.
3. Using the **separate authorized Synthetic Fixture Setup Actor** (NOT the Writer principal), issue a non-versioned `DeleteObject` on `canary/<uuid>/original.pdf` to create 1 synthetic delete marker. Verify the **Writer** principal receives HTTP `403` when attempting `DeleteObject` or `DeleteObjectVersion` on the same canary key.
4. Verify the **Cleanup** principal receives HTTP `403` when attempting `ListObjectVersions` or `PutObject`, and the **Verifier** principal receives HTTP `403` when attempting `DeleteObjectVersion`.
5. Verify the **Recovery Ledger** principal receives HTTP `403` when attempting any document-bucket delete.
6. Run the **Verifier** pagination continuity check across multi-page `ListObjectVersions` and `ListMultipartUploads` results (confirm `KeyMarker`/`VersionIdMarker` ordering and zero skipped markers on OCI's S3 API).
7. Run the **Cleanup** principal against the exact canary key versions **only** after verifying the synthetic write fence / oracle reports settled (no in-flight PUT or multipart upload).
8. Re-run **Verifier** `ListObjectVersions` + `ListMultipartUploads`:
   - Canary key returns zero versions and zero delete markers (not merely `HEAD 404`).
   - Sibling key `canary/<uuid>/original.pdf-sibling` remains intact.
9. Remove/revoke the temporary **Synthetic Fixture Setup Actor** credentials immediately after the canary probe finishes, and record redacted HTTP status codes, pagination behavior, and timing evidence (no access keys, signatures, or object payloads).

**Stop conditions:**
- Any principal succeeds on a denied operation (`2xx` instead of `403`).
- OCI returns ambiguous/missing pagination continuation markers (`NextKeyMarker`/`NextVersionIdMarker`).
- Unrelated sibling object disappears or is modified.
- Any cost/billing alert or non-free-tier SKU is required.

---

## 6. Post-Acceptance Gate Closure

After Phases A–D pass and evidence is reviewed by independent engineering lead + owner:

1. Record exact receipts (SHA-256 hashes, sanitized data-digest match confirmation, timestamps, MySQL/OCI versions, redacted principal matrix) in `docs/04-planning/PROJECT_STATUS.md`.
2. Request separate owner authorization to enable the production cleanup worker (`entrypoints/worker.ts`) and close consolidated `BFR-01`–`04` acceptance.
