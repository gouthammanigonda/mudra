# Mudra — Business Rules

- ID: DOC-008
- Work package: WP-0103
- Revision: v0.2
- Approval: Proposed — review pending
- Execution: In progress
- Accountable role: Product owner
- Updated: 2026-12-01 (IST)
- Canonical location: docs/01-product/BUSINESS_RULES.md
- Governing scope: [DOC-006 Product Vision](PRODUCT_VISION.md), [DOC-007 Feature Catalog v0.11](FEATURE_CATALOG.md), approved.

## Purpose and review sequence
Specify observable product behavior and invariants before UI/architecture design. Rules marked proposed need approval; existing approved scope is not reopened by this draft. Technical mechanisms and exact schema/API contracts belong to System Design. Acceptance criteria and priorities are finalized in WP-0104.

| Batch | Review area | Feature references |
|---|---|---|
| 01 | Identity, document roles and invitation access | FEAT-001/002/004/006/008/009/011/012 |
| 02 | Upload, draft, recipient and field configuration; AI placement | FEAT-003–007 |
| 03 | Signing, viewer permissions, submission and privacy | FEAT-006/008/009 |
| 04 | Lifecycle, finalization, actions, retention and events | FEAT-007/010–012 |
| 05 | Theme management, validation, scope and accessibility | FEAT-013–015 |

## Batch 01 — Identity and authorization (owner selections recorded; batch approval pending)

Selections submitted by product owner on 2026-12-01 IST (2026-11-30 UTC). REQ-001–003 await explicit Batch 01 approval.

<a id="req-001"></a>
### REQ-001 — Identity and account access
Related: FEAT-001, FEAT-002.
Approved scope: email/password and Google sign-in, verified email before document initiation, account recovery, profile name/password where supported.
Owner-selected rules: an unverified account may access verification/recovery/profile and read its own account settings, but cannot initiate documents or obtain account-based recipient access by an unverified email match. Secure guest invitation access remains separate from account verification. Do not merge identities based solely on an unverified email or display name. Account-linking and session mechanics remain for System Design. Password-account verification links expire 24 hours after issuance; password reset links expire 30 minutes after issuance. Exact reissue behavior remains open.

<a id="req-002"></a>
### REQ-002 — Per-document roles and isolation
Related: FEAT-002, FEAT-004, FEAT-006, FEAT-008, FEAT-009, FEAT-011, FEAT-012.
Approved scope: document ownership is document-specific; recipients are signers or viewers; no platform admin. Owner may also be a signer. Owner sees placeholders until successful finalization; signers see only own assigned values and other signers' placeholders; viewers see original sent PDF then final PDF. Owner alone sees management actions and activity logs.
Owner-selected rules: deny by default; authorize every document/file/field/action server-side based on authenticated identity or valid scoped invitation, role and lifecycle. Owner-as-signer uses own signer permission only for own assigned values, not permission to inspect other recipients' values. A registered recipient sees only assigned received documents matched by verified identity. Guest has access only to the invited document and assigned role, never account dashboard/settings/logs. No cross-document access by changing an ID.

<a id="req-003"></a>
### REQ-003 — Invitation and request validity
Related: FEAT-002, FEAT-007, FEAT-008, FEAT-009, FEAT-011.
Approved scope: secure invitation link, no mandatory guest signup or additional OTP; server checks validity, expiration, revocation and state; resend and expiry supported. Link possession is not proof of intended person's identity.
Owner-selected rules: signing request expires 14 days after activation; individual guest invitation access link expires 7 days after issuance or earlier cancellation/request expiry for active signing access. Manual resend issues a replacement link for the same recipient and revokes the previous link; does not extend signing request lifetime. Cancelled/expired requests prohibit new signing/submissions and signing invitation resends; retain owner status/history. Completion closes signing write access. Send a separate read-only final access link valid for 7 days after issuance in the completion email; authorized registered users retain final access subject to retention policy. Owner can manually reissue an expired final access link for an authorized recipient of a completed document.
Proposed operational clarifications for review: link revocation must also prevent continued access via sessions derived solely from that link; replacement signing links cannot authorize signing past the original request deadline; final access reissue grants read/download only, never signing, and does not reopen the request. At the exact expiry instant, access requiring that validity is denied. Registered recipients with valid verified account access are not blocked solely by expiry of a guest invitation, but remain subject to the request deadline and role/state checks. Token/session mechanics, rate limits and storage belong to System Design; exact retention, expiry/finalization races and final link reissue mechanics remain open.

## Decisions outstanding
Batch 01: owner selections recorded; explicit approval of v0.2 pending. Operational clarifications are proposed; account link reissue mechanics, retention and lifecycle boundary cases remain open as noted above. Batches 02–05 remain to be drafted/reviewed. No application implementation authorized.
