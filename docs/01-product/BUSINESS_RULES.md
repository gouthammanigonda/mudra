# Mudra — Business Rules

- ID: DOC-008
- Work package: WP-0103
- Revision: v0.5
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

## Batch 01 — Identity and authorization (approved)

Selections submitted by product owner on 2026-12-01 IST (2026-11-30 UTC). REQ-001–003 and the operational clarifications approved by product owner on 2026-12-01 IST (2026-11-30 UTC), exact revision v0.2; explicitly open technical and lifecycle details remain open.

<a id="req-001"></a>
### REQ-001 — Identity and account access
Related: FEAT-001, FEAT-002.
Approved scope: email/password and Google sign-in, verified email before document initiation, account recovery, profile name/password where supported.
Approved rules: an unverified account may access verification/recovery/profile and read its own account settings, but cannot initiate documents or obtain account-based recipient access by an unverified email match. Secure guest invitation access remains separate from account verification. Do not merge identities based solely on an unverified email or display name. Account-linking and session mechanics remain for System Design. Password-account verification links expire 24 hours after issuance; password reset links expire 30 minutes after issuance. Exact reissue behavior remains open.

<a id="req-002"></a>
### REQ-002 — Per-document roles and isolation
Related: FEAT-002, FEAT-004, FEAT-006, FEAT-008, FEAT-009, FEAT-011, FEAT-012.
Approved scope: document ownership is document-specific; recipients are signers or viewers; no platform admin. Owner may also be a signer. Owner sees placeholders until successful finalization; signers see only own assigned values and other signers' placeholders; viewers see original sent PDF then final PDF. Owner alone sees management actions and activity logs.
Approved rules: deny by default; authorize every document/file/field/action server-side based on authenticated identity or valid scoped invitation, role and lifecycle. Owner-as-signer uses own signer permission only for own assigned values, not permission to inspect other recipients' values. A registered recipient sees only assigned received documents matched by verified identity. Guest has access only to the invited document and assigned role, never account dashboard/settings/logs. No cross-document access by changing an ID.

<a id="req-003"></a>
### REQ-003 — Invitation and request validity
Related: FEAT-002, FEAT-007, FEAT-008, FEAT-009, FEAT-011.
Approved scope: secure invitation link, no mandatory guest signup or additional OTP; server checks validity, expiration, revocation and state; resend and expiry supported. Link possession is not proof of intended person's identity.
Approved rules: signing request expires 14 days after activation; individual guest invitation access link expires 7 days after issuance or earlier cancellation/request expiry for active signing access. Manual resend issues a replacement link for the same recipient and revokes the previous link; does not extend signing request lifetime. Cancelled/expired requests prohibit new signing/submissions and signing invitation resends; retain owner status/history. Completion closes signing write access. Send a separate read-only final access link valid for 7 days after issuance in the completion email; authorized registered users retain final access subject to retention policy. Owner can manually reissue an expired final access link for an authorized recipient of a completed document.
Approved operational clarifications: link revocation must also prevent continued access via sessions derived solely from that link; replacement signing links cannot authorize signing past the original request deadline; final access reissue grants read/download only, never signing, and does not reopen the request. At the exact expiry instant, access requiring that validity is denied. Registered recipients with valid verified account access are not blocked solely by expiry of a guest invitation, but remain subject to the request deadline and role/state checks. Token/session mechanics, rate limits and storage belong to System Design; exact retention, expiry/finalization races and final link reissue mechanics remain open.

## Batch 02 — Document preparation (approved)

Selections submitted by product owner on 2026-12-01 IST (2026-11-30 UTC), based on v0.3. REQ-004–009 and persistent undo/redo clarifications approved by product owner on 2026-12-01 IST (2026-11-30 UTC), exact revision v0.4; explicitly open details remain open.

<a id="req-004"></a>
### REQ-004 — PDF validation and file limits
Related: FEAT-003, FEAT-005.
Approved scope: multiple PDFs, 25 MB combined, preview/reorder/remove, progress/cancel/retry.
Approved rules: 25 MB = 25,000,000 bytes, inclusive; up to 10 files and 50 total pages per request; PDF only, verify actual format and safe parse server-side rather than trusting filename or MIME. Reject corrupt, password-protected or encrypted PDFs and unsafe active content that cannot be safely processed; no silent conversion. Require at least one successfully uploaded valid PDF before leaving upload step. Invalid files do not count toward accepted total; concurrent/in-progress uploads reserve capacity and must be rechecked on the server. Preserve accepted files when another upload fails. Duplicate files allowed only as intentional separate instances, with warning. Original files preserved and configured page order used for final output. Exact security scanning and processing limits belong to System Design.

<a id="req-005"></a>
### REQ-005 — Draft persistence and file changes
Related: FEAT-003, FEAT-005, FEAT-007.
Approved rules: save draft after first valid upload; autosave 2 seconds after last meaningful edit, plus explicit Save as draft; show saving/saved/failed states, do not claim saved before acknowledgement. Persist files/order, recipients, field configuration, editor undo/redo history and title/message; resume last confirmed draft including saved history. On failed save, retain unsaved edits in current session and offer retry; warn before leaving with unsaved changes. Reject stale conflicting updates instead of silently overwriting a newer saved draft; exact conflict UI/implementation later. Reorder files/pages by stable identity so fields follow their original page; removing a file with fields requires confirmation and removes associated fields as one coherent operation; replacing a file requires explicit removal/re-add, no silent coordinate transfer. Draft edits only; sent configuration immutable. Autosave does not send a request.

<a id="req-006"></a>
### REQ-006 — Recipient configuration
Related: FEAT-004, FEAT-006, FEAT-007.
Approved rules: require recipient name, valid email and exactly one role per email within a request; compare trimmed email case-insensitively for duplicate detection without collapsing aliases or plus-addresses. Maximum 10 recipients total including owner, any combination of signers/viewers; at least one signer required to send. I am the signer adds authenticated owner's verified identity once, can coexist with external recipients, and removing it follows normal recipient removal. Every signer must have at least one required Signature or Initials field. Viewers cannot own editable fields. Removing signer or converting to viewer when assigned fields exist requires explicit reassignment to eligible signer or removal, never silently transfers fields. Owner-only signer with viewers still sends viewer access and signs via own signing experience; exact activation timing for owner alongside external signers reviewed in Batch 03. Recipient validation must be enforced server-side.

<a id="req-007"></a>
### REQ-007 — Field configuration and editor invariants
Related: FEAT-004, FEAT-005, FEAT-008.
Approved rules: support eight approved field types. Common properties: stable ID, page identity, rectangle, signer assignment, required flag and optional label; type-specific properties reviewed below. Fields default required, owner may mark optional; at least one required signing field per signer under REQ-006. Signature/Initials have no owner-supplied signature value; Name/Email may prefill recipient details editable by signer; Date defaults to signer-local current date editable by signer; Text supports optional placeholder and default maximum length of 500 characters; Checkbox default unchecked, required means must check; Radio group belongs to same signer, at least two options, one selection maximum, required group means exactly one choice. Radio group is field semantics, not deferred editor grouping. Exact date format, text bounds and value validation in Batch 03. All fields remain within page boundaries, maintain placement across zoom/reload, have usable minimum dimensions (type-specific values during design); cross-page move updates page and rectangle together; reject out-of-bounds placement or constrain drag/resize before commit. Selected overlap policy: warn on overlaps and block sending unresolved overlapping editable fields; adjacent edges allowed. One completed gesture or batch operation = one undo step; copy/duplicate uses distinct field IDs, preserves valid signer/type properties, no signing values; multi-select is temporary; undo/redo history capped at 50 operations per draft and persisted across refresh and resume; new edit clears redo. Keyboard shortcuts must not intercept normal text-input editing. Automatic text fitting cannot silently truncate or render illegible text; exact thresholds later. Coordinate storage/rendering strategy belongs to System Design.
Approved persistence clarifications: save the editor history and current undo/redo position consistently with the corresponding draft revision, restore both undo and redo availability after refresh/resume, and reject stale writes to either history or configuration rather than mixing revisions. Undo/redo operations themselves are meaningful draft edits and are autosaved. Keep at most 50 reversible operations across the undo/redo timeline, dropping the oldest when a new operation exceeds the limit; new edits after undo discard the redo branch. History applies to editor operations only and cannot reopen a sent document, restore signing values, or bypass current file/recipient validity. Changes outside editor history (such as file removal or recipient removal/reassignment) must invalidate incompatible history or be represented as coherent reversible changes without resurrecting invalid references; exact approach remains open. Persistence format, storage cost, cross-device synchronization and concurrency mechanics are deferred to System Design.

<a id="req-008"></a>
### REQ-008 — AI-assisted field suggestions
Related: FEAT-005.
Approved scope: explicit opt-in, owner review, no silent recipient assignment, manual fallback, batch undo, external processing disclosure and consent.
Approved rules: scan only selected current draft PDFs on explicit action; show progress, allow cancellation and distinguish no detections from failure. AI produces candidate field types and rectangles only, not actual values, signatures or recipient identity. Reject invalid page/type/geometry, out-of-bounds or duplicate/overlapping candidates; do not overwrite existing fields. Preview suggestions, accept individually or as batch, discard others, assign recipients manually before send; one accepted batch is one undoable operation. If document changes during scan, reject stale results and offer rerun. No automatic scan on upload. External provider, scanned PDF support, quotas, confidence and privacy/retention architecture remain for System Design; no dependency selected.

<a id="req-009"></a>
### REQ-009 — Pre-send validation and review
Related: FEAT-003, FEAT-004, FEAT-005, FEAT-006, FEAT-007.
Approved rules: nonblank title (1–120 characters after trim), optional recipient message up to 1000 characters, at least one valid uploaded PDF, valid unique recipients, at least one signer, valid assigned fields including required signing field per signer, no unassigned/viewer fields or unresolved overlaps, all relevant uploads and draft saves complete. Server repeats validation against the exact saved configuration being sent. Show review of files, recipients and fields before explicit Send; prevent duplicate activation from repeated clicks/retries. Failed validation remains draft and identifies correction; successful activation locks configuration and starts 14-day request lifetime per REQ-003. Delivery failures do not silently change recipient signing status; exact activation/delivery recovery rules in Batch 04. Self-only flow uses explicit Finish Signing rather than self-invitation; detailed signing sequence in Batch 03.

## Batch 03 — Recipient experience (proposed for review)

<a id="req-010"></a>
### REQ-010 — Signing journey and field navigation
Related: FEAT-005, FEAT-006, FEAT-008.
Approved scope: highlight assigned fields, required-field progress, next/previous, auto-scroll, zoom/page navigation, autosave/resume, review and completion.
Proposed: only assigned fields editable; other signers' fields remain read-only placeholders without values. Initial navigation starts at first incomplete required field, ordered by configured page order then top-to-bottom and left-to-right for ties (exact row grouping during UI design). Allow direct click/tap of own fields, next/previous across own fields including optional ones, skip optional fields, and navigate directly to missing/invalid fields from review. Required progress counts valid required fields and required radio groups once each, not individual radio options; optional fields excluded from denominator but invalid nonblank optional values block submission. Prefilled valid values count toward progress but are not submitted until explicit Finish Signing; no automatic submission when progress reaches 100%. Maintain field positions and original PDF appearance at all zoom levels. Mobile signing supports touch and keyboard-accessible alternatives. Exact focus/scroll behavior and progress UI during design.

<a id="req-011"></a>
### REQ-011 — Signer field value validation
Related: FEAT-005, FEAT-008, FEAT-010.
Proposed: server validates assigned field type, configuration, value, recipient and active state; client mirrors checks for usability. Signature/Initials required values must be nonempty confirmed signing marks, not placeholder text; optional blank values allowed. Name prefilled from configured recipient name, editable, nonblank if required, max 120 Unicode characters; no restrictive alphabet-only regex. Email prefilled from configured recipient email, editable, valid email syntax, max 254 characters; editing PDF field never changes account identity, recipient address or invitation destination. Date defaults to local calendar date when first initialized, editable, valid real calendar date, displayed in DD/MM/YYYY (proposed), no automatic change on later resume; use distinct canonical date representation in System Design, not an inferred timestamp. Text default max 500 characters per REQ-007, optional placeholder is not a value; required text cannot be whitespace-only. Required checkbox must be checked, optional checkbox may remain unchecked. Required radio group exactly one valid option; optional group zero or one, with clear selection action. Optional populated fields must satisfy same type constraints. Preserve user-entered values without silent truncation; if text cannot fit at approved legibility threshold, report validation issue and block submission until corrected. Exact Unicode counting rules, supported date format and bounds, text fitting thresholds and field rendering remain design/architecture decisions.

<a id="req-012"></a>
### REQ-012 — Signature and initials creation
Related: FEAT-006, FEAT-008, FEAT-010.
Approved scope: typed/drawn/uploaded signatures, multiple font styles, ink color, preview, clear/redraw and reuse within same signing session; no permanent account signature profile.
Proposed: same creation methods for Signature and Initials, keep distinct reusable marks for each type. Typed marks require nonblank text; propose three curated signature font styles and black/blue ink options for typed/drawn marks. Drawn mark must contain visible strokes; touch and mouse supported. Uploaded mark PNG/JPEG only, maximum 2 MB (2,000,000 bytes), safe decoding and image dimension/pixel bounds to be determined in System Design; preserve image appearance and transparency where supported, no forced recoloring. Reject blank/invalid images and unsupported types; preview scaled to field with preserved aspect ratio. Applying requires explicit user confirmation; clearing an unconfirmed editor draft does not erase already applied marks. Reuse within same document-recipient signing session via explicit Apply, not automatic fill of all signature fields; changing reusable mark does not retroactively change previously applied fields. Proposed resume behavior: saved applied field marks remain available to that signer until submission and can be reused explicitly within the same request after refresh/resume; do not persist an independent reusable library or share across documents/recipients. Temporary un-applied marks need not survive refresh. After submission, discard reusable session controls, retain submitted evidence and finalized content per retention rules. Exact font choices, image dimensions, mark length and secure representation remain open.

<a id="req-013"></a>
### REQ-013 — Signing autosave, resume and submission
Related: FEAT-002, FEAT-006, FEAT-007, FEAT-008, FEAT-010, FEAT-012.
Proposed: autosave own draft values 2 seconds after last meaningful change (including signature application), show pending/saving/saved/failed; restore last confirmed own values on authorized resume; warn before leaving with unsaved edits, preserve current-session values on transient failure and allow retry; do not overwrite newer revision with stale updates. Unconfirmed marks not saved as applied values. Guest link replacement preserves saved signing progress for the same recipient but revokes prior link-derived access per REQ-003. Progress and autosave never equal submission. Review own fields and remaining required issues; explicit Finish Signing is required, no separate consent modal/checkbox per approved FEAT-008. Before submit ensure all changes saved or atomically included in validated submission; server validates final values, current access, active state, recipient not already submitted, and exact configuration/revision. On success atomically lock that signer's values, record one submission event, update recipient status, trigger finalization only when all required signers submitted; repeat identical submission returns existing success without duplicate event/finalization, conflicting later changes rejected. If response lost, reconcile actual backend status rather than unlock/re-submit blindly. Validation/network failure must not mark Signed without confirmed success. No edits after successful submission, including via another tab, stale autosave or renewed link. Proposed post-submission while others pending: signer can read own submitted values and other placeholders while valid authorized access remains, not edit/download incomplete PDF. Cancellation/expiry and finalization races, retry mechanics and retention reviewed in Batch 04/System Design.

<a id="req-014"></a>
### REQ-014 — Owner-as-signer timing and self-sign flow
Related: FEAT-004, FEAT-006, FEAT-007, FEAT-008, FEAT-010.
Approved scope: I am the signer adds owner alongside other recipients, parallel signing, direct self-only finalization without self-invitation; owner-only signer with viewers still sends viewer access.
Proposed: if owner plus any external recipients (signers or viewers), owner prepares and reviews configuration, explicitly sends/activates request and receives immediate authenticated access to own signer experience; external invitations are issued without waiting for owner submission; no signing invitation to owner. Owner can sign at any point while active; owner submission is required for completion if assigned signer. If only recipient is owner-as-signer, review valid configuration then enter own signing experience without email invitation; propose lock configuration/start request lifetime on explicit transition to signing (not ordinary draft autosave), with Finish Signing triggering automatic backend finalization. No extra manual finalization button. Owner management preview remains placeholders; own signing route is the only place to inspect own values before finalization. Exact self-only abandonment/cancellation and notification behavior remain for Batch 04. Alternative owner signs before external send would require careful handling of frozen configuration and submission; not selected yet.

<a id="req-015"></a>
### REQ-015 — Viewer and post-completion access
Related: FEAT-002, FEAT-008, FEAT-009, FEAT-010, FEAT-011, FEAT-012.
Approved scope: authorized viewers read original sent PDF before finalization and final PDF after successful finalization, page navigation/zoom/fit, viewed event, final-only download; no editing/signing, owner logs or completion dependency. Owner and signer privacy per REQ-002; final access per REQ-003.
Proposed: viewers see original PDF without editable overlays or recipient values; cannot use signing or preparation actions. Signers see own values and other signers' placeholders during active signing and after own submission while access valid; no other values before successful finalization, including during Finalizing/failure. Viewer activity never delays finalization. After completion, all authorized recipients may view/download the final PDF; guest access uses separate 7-day read-only link, owner may reissue expired link; registered access remains subject to authorization and retention. Before completion no recipient download action or original-file download endpoint; rendering necessarily sends content to authorized client, not a guarantee against saving/screenshots. Proposed cancelled/expired behavior: revoke recipient access to unfinished documents, including existing guest sessions and registered recipient routes; owner retains management access and history; exact lifecycle transitions, retention, viewed/download event semantics and finalization failure handling reviewed in Batch 04.

## Decisions outstanding
Batch 01 approved; account link reissue mechanics, retention and lifecycle boundary cases remain open as noted above. Batch 02 approved, including persistent editor history clarifications; technical persistence and conflict handling, precise history behavior for file/recipient changes, field-specific dimensions and validation, AI architecture and delivery lifecycle remain open as noted above. Batch 03 proposed: review field validation, signature creation/reuse, navigation, autosave/submission, owner signing timing and recipient access. Batches 04–05 remain to be drafted/reviewed. No application implementation authorized.
