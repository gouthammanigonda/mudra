# Mudra — Business Rules

- ID: DOC-008
- Work package: WP-0103
- Revision: v0.1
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

## Batch 01 — Identity and authorization (proposed for review)

<a id="req-001"></a>
### REQ-001 — Identity and account access
Related: FEAT-001, FEAT-002.
Approved scope: email/password and Google sign-in, verified email before document initiation, account recovery, profile name/password where supported.
Proposed rules: an unverified account may access verification/recovery/profile and read its own account settings, but cannot initiate documents or obtain account-based recipient access by an unverified email match. Secure guest invitation access remains separate from account verification. Do not merge identities based solely on an unverified email or display name. Account-linking and session mechanics remain for System Design. Proposed password-account verification and password reset links expire after 24 hours and 30 minutes respectively; exact reissue behavior remains open.

<a id="req-002"></a>
### REQ-002 — Per-document roles and isolation
Related: FEAT-002, FEAT-004, FEAT-006, FEAT-008, FEAT-009, FEAT-011, FEAT-012.
Approved scope: document ownership is document-specific; recipients are signers or viewers; no platform admin. Owner may also be a signer. Owner sees placeholders until successful finalization; signers see only own assigned values and other signers' placeholders; viewers see original sent PDF then final PDF. Owner alone sees management actions and activity logs.
Proposed rules: deny by default; authorize every document/file/field/action server-side based on authenticated identity or valid scoped invitation, role and lifecycle. Owner-as-signer uses own signer permission only for own assigned values, not permission to inspect other recipients' values. A registered recipient sees only assigned received documents matched by verified identity. Guest has access only to the invited document and assigned role, never account dashboard/settings/logs. No cross-document access by changing an ID.

<a id="req-003"></a>
### REQ-003 — Invitation and request validity
Related: FEAT-002, FEAT-007, FEAT-008, FEAT-009, FEAT-011.
Approved scope: secure invitation link, no mandatory guest signup or additional OTP; server checks validity, expiration, revocation and state; resend and expiry supported. Link possession is not proof of intended person's identity.
Proposed rules for owner review: signing request expires 30 days after activation; individual invitation access link expires after 7 days or earlier cancellation/request expiry for active signing access. Manual resend issues a replacement link for the same recipient and revokes the previous link; does not extend signing request lifetime. Cancelled/expired requests prohibit new signing/submissions and resends; retain owner status/history. Completion closes signing write access; propose a separate read-only final access link valid for 7 days sent in completion email, with authorized registered users retaining final access subject to retention policy. Invitation token/session enforcement, rate limits and storage are System Design decisions. Exact completed guest access/reissue and request expiry boundary remain open for review.

## Decisions outstanding
Batch 01: verify account/link validity periods, resend rotation and final access policy. Batches 02–05 remain to be drafted/reviewed. No application implementation authorized.
