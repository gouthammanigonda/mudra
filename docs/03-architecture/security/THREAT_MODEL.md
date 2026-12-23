# Mudra — Threat model and operation security matrix

[Design system](../../../design-reference/design-system.html) · [26 screens](../../../design-reference/index.html)

DOC-024 v0.1 · WP-0303 Batch 04 · 2026-12-06 IST · Approved by product owner, 2026-12-06 IST · Design only

Governing records: [Identity](IDENTITY_AND_SESSIONS.md), [Authorization](DOCUMENT_AUTHORIZATION.md), [Storage](PRIVATE_STORAGE.md), [OpenAPI](../openapi.json), [Schema](../database/PHYSICAL_SCHEMA.md). No UI change. Review references: [OWASP authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) and [upload controls](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).

## THR-01 — Boundaries and misuse cases

The browser crosses into the same-origin API. The API resolves identity and document role before reading MySQL or streaming private objects. A separate worker consumes durable jobs, handles untrusted files in isolation and calls external providers. Backups and operator recovery form a separate access boundary.

| Risk | Required evidence before release |
|---|---|
| A guest or account reads another signer’s data | Swap document, recipient and resource IDs across two synthetic accounts. Verify denial and no leaked metadata or cached bytes. |
| An old link survives replacement | Race exchange and a new range request against revocation. Verify every request begun after commit is denied. Previously delivered bytes remain exposed. |
| A document exhausts the worker or triggers external traffic | Exercise malformed files and decoded image limits. Verify bounded termination, no parser network access and recovery of the next job. |
| A stale worker publishes an incorrect PDF | Expire its lease during finalization. Only the current generation may publish after independent integrity and geometry checks. |
| Logs, mail or AI expose secrets | Use synthetic canaries in tokens and marks. Inspect traces, queues and provider payloads. Allow only the intended mail token at the authorized delivery boundary. |
| Cleanup destroys a retained duplicate or a restore revives deleted data | Interrupt deletion, retry and restore in isolation. Verify surviving references and purge replay before reopening access. |

## THR-02 — Operation security matrix

Cover all 46 operation IDs in OpenAPI v0.3.0-proposal (v0.1 approved baseline was 45). Deny unknown contexts. Apply DOC-021 origin and CSRF checks to browser writes, validate inputs, limit abuse and suppress sensitive logs. DOC-022 governs exact projections. Exercise allowed and denied variants for every operation. Better Auth routes and background jobs require separate tests outside this inventory.

| Operation IDs | Access boundary | Example acceptance check |
|---|---|---|
| `getMe`, `patchMe` | Account only | Reject profile edits targeting someone else or changing protected identity fields. |
| `getDashboard`, `getDocuments` | Registered owner or verified recipient | Filter before counting and paging. A received document must never expose owner controls or private values. |
| `getDocumentsById` | Owner only | Reject recipient or unrelated account; no private values. |
| `deleteDocumentsById`, `deleteDocumentsByIdFilesByFileId`, `putDocumentsByIdFilesOrder`, `getDocumentsByIdDraft`, `putDocumentsByIdDraft` | Owner, draft only | Reject foreign file IDs and stale revisions. Race deletion against a save and require one consistent result. |
| `postDocumentsUploads`, `postDocumentsByIdUploads` | Verified initiator, own target if existing | Reject spoofed bytes and concurrent quota overruns. Failed first upload leaves no usable draft. |
| `postDocumentsByIdAiRuns`, `getDocumentsByIdAiRunsByRunId`, `postDocumentsByIdAiRunsByRunIdCancel` | Draft owner, matching run | Require explicit scan and provider consent where applicable. Discard cancelled or stale results. |
| `postDocumentsByIdActivate`, `postDocumentsByIdDuplicate`, `postDocumentsByIdCancel`, `postDocumentsByIdArchive`, `postDocumentsByIdRestore`, `postDocumentsByIdRetryFinalization` | Owner, eligible lifecycle state | Check each transition under lock. Replay must not duplicate effects. Copies omit values and history. |
| `postDocumentsByIdRecipientsByRecipientIdResend`, `postDocumentsByIdRecipientsByRecipientIdFinalAccess` | Owner, bound recipient | Reject cross-document recipient substitution. Enforce cooldown and purpose. Replacement invalidates prior guest access within scope. |
| `getDocumentsByIdActivity`, `getDocumentsByIdFilesByFileIdContent`, `getDocumentsByIdFinal` | Owner, retained resource | Deny recipient access to management routes. Authorize every range. Final bytes require successful publication. |
| `postRecipientAccessExchange` | Valid grant at exchange | Reject wrong purpose, expiry and revoked generations. Loading the landing page alone must not consume access. |
| `postRecipientAccessLogout` | Guest context only | Verify strict origin/CSRF, revoke current guest, idempotent absent session, preserve account and other devices. |
| `getRecipientDocumentsByIdContext`, `getRecipientDocumentsByIdPagesByPageIdContent`, `postRecipientDocumentsByIdViewed` | Bound recipient within permitted scope | Reject mismatched context or page. Final-only access cannot read originals. Deduplicate first-view events. |
| `getRecipientDocumentsByIdSigning`, `getRecipientDocumentsByIdMarksByMarkIdContent` | Authorized signer | Restrict values and marks to self. Reject viewer and foreign mark IDs even in the same request. |
| `postRecipientDocumentsByIdStart`, `putRecipientDocumentsByIdValues`, `postRecipientDocumentsByIdMarks`, `postRecipientDocumentsByIdSubmit` | Assigned unsigned signer, active request | Check field assignment, deadline and revision. Reject changes after submission and concurrent duplicate effects. |
| `getRecipientDocumentsByIdFinal` | Eligible recipient account or final grant | Require completed and retained artifact. Reject invitation-only credentials. |
| `getThemes`, `postThemes`, `putThemesById`, `deleteThemesById`, `putThemesPreference` | Account-scoped themes | Reject foreign IDs, stale edits, preset mutation and unsafe token values. |
| `postWebhooksEmail` | Verified email provider | Reject altered payloads before processing. Deduplicate replayed events. |
| `getHealthLive`, `getHealthReady` | Operational probes | Expose minimal status only. Simulate database failure and check that errors contain no credentials. |

## THR-03 — Proposed database reconciliation

Add notification_secret to the 25-table baseline. Propose notification ID as primary key and restricted foreign key, grant ID bound to the same notification, purpose and generation, ciphertext, nonce, authentication tag, key version and indexed UTC expiry. Enforce unique nonce per key version and verify authenticated context before delivery. Delete the payload on acceptance, terminal outcome or invalidation. Cap uncertain delivery at the earlier of 24 hours or grant expiry. Test key rotation, tampering, retries and obsolete generations.

Add recipient_session.last_activity_at for inactivity enforcement. Validate grant generation and session binding together. Confirm exact keys, data types, migration order, restricted database roles, rate-limit persistence and recovery ledger in consolidation. Evaluate separate signing-value encryption against a database-only breach and key recovery costs. No schema migration or additional encryption decision here.

## THR-04 — Proposed API reconciliation

Keep 45 operations during review. Specify registered cookie, guest cookie and explicit context selection per operation. A selector alone grants nothing. Document origin and CSRF requirements for exchange and mutations, generic denial responses and private no-store headers. Verify PDF.js page delivery against a single-range alternative, including 206/416 and revocation. Resolve guest logout and context selection before freezing the contract. Any added endpoint requires explicit change review.

## THR-05 — Evidence and exit conditions

Track each test by operation or worker, actor, lifecycle, fixture, expected result, actual result and evidence link. Prioritize unauthorized disclosure, invalid signing, corrupt publication and data loss as release blockers. Record remaining risks including compromised mailboxes, authorized copying and provider retention. Require an owner decision on unresolved design trade-offs at consolidated review. Carry deployment and restore drills into WP-0304. No controls have been runtime-tested here.

## Owner review

Review THR-01 boundaries, THR-02 matrix, THR-03 schema direction, THR-04 API direction and THR-05 evidence requirements. Approval would authorize consolidation only. G3 remains separate.
 

## Approval and clarification

THR-01–05 approved without changes at `c88f498a95aa3225d1cfd4caa1c876e354b1d095`. [ADR-084–088](../decisions/ADR-084-088-threat-model.md). Approval authorizes consolidation only. The grouped getDocumentsById row is inconsistent with approved owner-only DOC-019; no recipient access expansion is authorized. Correction and new schema/API proposals are in [DOC-025](SECURITY_CONSOLIDATION.md).


Reconciliation v0.2 under delegated authority: 46 operations including guest logout; owner detail correction restores approved DOC-019 boundary. Historical review statements refer to 45-operation baseline. [DOC-025](SECURITY_CONSOLIDATION.md) governs current details.

<!-- mudra-graph
[
  {
    "id": "DOC-024",
    "type": "document",
    "title": "Threat model and operation security matrix",
    "edges": [
      {
        "to": "DOC-017",
        "type": "depends_on"
      },
      {
        "to": "DOC-019",
        "type": "depends_on"
      },
      {
        "to": "DOC-021",
        "type": "depends_on"
      },
      {
        "to": "DOC-022",
        "type": "depends_on"
      },
      {
        "to": "DOC-023",
        "type": "depends_on"
      }
    ]
  }
]
-->


## CR-002 — owner-approved recovery gate amendment
CR-002 v0.1 RCV-01–03 approved by product owner (2026-12-07 IST, 2026-12-06 21:32:51 UTC, explicit go-ahead following review), proposal commit 485e60403e60aca77370abf281d77422d57d6ae0; implementation and F-01/F-02 acceptance remain pending.
See [approved CR-002](../../04-planning/PROJECT_STATUS.md#cr-002) for exact contract. The baseline now includes 28 application tables plus four library tables; 46 Mudra REST operations unchanged. Library-owned hashing, token validation and sessions remain; controlled latest-only digest gate, atomic single-use claim, fail-closed ambiguous results, fixed same-origin confirmation and no raw-token logging. No new public payload contract or UI change approved. Historical counts and approvals remain historical. Verify issuance/consumption ordering, expiry, replay, account isolation, delivery, revocation and raw-route bypass before enabling recovery.

## DEL v0.1 — threat delta candidate

Owner approved the account-deletion and account-bound recipient authorization direction in conversation, 2026-12-16 IST (2026-12-15 19:25:13 UTC). This approves product direction, not an exact technical contract revision, implementation acceptance or deployment. Add threats: reassigned mailbox inheriting old account rights; stale cookie/reset/verification/OAuth callback resurrecting identity; wrong-provider subject or proof replay; CSRF and deletion denial-of-service; partial cleanup/orphaned objects; backup restore resurrection; ownerless worker/notification races; cross-account cached data. Required mitigations: immutable account binding, fresh purpose-bound proof, server authorization/fencing, safe cleanup and bounded ledger, account-scoped cache disposal, guest separation and existing scoped grant validity. Residual risk: bearer invitation possession and mailbox/account takeover are not proof of person identity. Exact new operation matrix and security test IDs pending contract approval.
