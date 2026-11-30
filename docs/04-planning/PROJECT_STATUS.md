# Project status

- Phase: PHASE-001 — Product Discovery (in progress).
- PHASE-000: Done — G0 approved by product owner, 2026-11-29 (conversation, message UTC).
- WP-0001: Done — all five governance documents approved.
- WP-0002: Done — local bootstrap and GitHub synchronization verified; all 11 remote file hashes matched at commit 94b22e02be8b6709415bdcd62ae75d372a5ef9af.
- G0: Approved. G1: Pending.
- WP-0101: Done — DOC-006 Product Vision v0.3 approved by product owner, 2026-11-29 (conversation UTC).
- WP-0102: Done — DOC-007 v0.11 consolidated scope approved by product owner, 2026-12-01 IST (2026-11-30 UTC); 15 feature records preserved and documentation/graph checks passed.
- Current: WP-0103 — [Business Rules](../01-product/BUSINESS_RULES.md), DOC-008 v0.1 proposed; Batch 01 identity, roles and invitation access in review; subsequent batches pending.
- Next: WP-0104 — Requirements Approval, after Business Rules approval.
- Confirmed: Mudra, resume-oriented e-signature product, React, Node.js, MySQL.
- Owner direction captured: individuals, self-signing and requested signing, account and link access, signer/viewer permissions, document-owner-only management and log visibility (no platform admin), document statuses, default and custom themes; frontend emphasis. Detailed scope and business rules remain open.
- Module 01: Approved by product owner, 2026-11-30 IST. Better Auth self-hosted with custom React UI, Node.js and MySQL approved; Resend proposed. Account authentication estimated 16–32 focused hours; detailed configuration and invitation authorization design remain open.
- Module 02 approved by product owner, 2026-11-30 IST: multiple PDFs (25 MB combined), hybrid draft saving, unified recipient screen with top-right “I am the signer”, parallel signing, eight field types, selected advanced editor interactions, separate review and email invitations, direct self-sign finalization. No three-mode selector, sequential signing, grouping, alignment or snapping. Option A confirmed: owner is added as signer while additional signers/viewers remain allowed; exact signing timing and lifecycle rules remain open.
- Module 03 approved by product owner, 2026-11-30 IST: guided signing, autosave/resume, typed/drawn/uploaded signatures, review and completion, no separate electronic consent feature or permanent signature profile; viewer accesses original and final PDF, final-only download; other signers' placeholders read-only, values private until finalization; explicit Finish Signing action after review remains required.
- Module 02 AI amendment approved by product owner, 2026-11-30 IST: opt-in AI field detection/placement; manual editing retained; owner review and recipient assignment; provider, cost and technical architecture deferred to System Design. No AI dependency selected.
- Module 04 approved by product owner, 2026-11-30 IST: dashboard/list/details, selected document actions and lifecycle, owner preview original PDF plus placeholders until successful finalization (recipient values hidden), automatic backend finalization to one merged PDF, original preservation, integrity verification/retry, completion email and activity events. No cryptographic signing, post-send editing, automatic reminders, recipient decline or downloadable log report. Detailed action/status rules and technical design remain open.
- Module 05 approved by product owner, 2026-12-01 IST (2026-11-30 UTC): token hierarchy and reusable accessible components; Ant Design with Mudra-specific layer approved; Storybook proposed for System Design; five built-in themes and three custom themes per user; controlled token customization, live previews and management, JSON import/export/versioning, backend persistence/browser caching/cross-device synchronization, contrast validation; personal themes for registered users and default for guests; responsive signing/viewing and desktop-first preparation, original PDF appearance preserved. Detailed token values, visual designs and technical contracts remain open.
- Open: detailed per-document authorization rules, detailed feature requirements, UI, additional libraries, architecture, infrastructure.
- GitHub: public repository gouthammanigonda/mudra. No application code or hosting.

## Verification
Bootstrap graph validation was reported passed locally; remote file hashes matched the validated baseline. Current documentation change set checked with equivalent JavaScript checks: unique IDs, valid edge types/endpoints, containment parents, cycles, paths, explicit anchors and relative Markdown links across the 14-file planned tree; all 15 feature records unchanged. Python script not executed in this connector session. No application tests apply yet.
