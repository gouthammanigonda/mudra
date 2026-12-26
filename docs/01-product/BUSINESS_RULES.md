# Mudra — Business Rules

> **Canonical visual references (owner direction, 2026-12-01 IST):** [Design system HTML](../../design-reference/design-system.html) · [All 26 screens — revision 02](../../design-reference/index.html). These two Git-tracked HTML files are the sole current visual source of truth. Approved requirements, business rules, permissions and screen/flow specifications still govern behavior; prototypes do not override them. Historical design-tool artifacts and source-archive copies are not alternative authorities.

- ID: DOC-008
- Work package: WP-0103
- Revision: v0.12
- Approval: Approved — product owner, 2026-12-01 IST (2026-11-30 UTC), v0.10 consolidated baseline plus explicitly approved session-only undo/redo amendment in v0.11 (conversation); all unrelated rules remain approved.
- Execution: Done
- Accountable role: Product owner
- Updated: 2026-12-06 (IST)
- Canonical location: docs/01-product/BUSINESS_RULES.md
- Governing scope: [DOC-006 Product Vision](PRODUCT_VISION.md), [DOC-007 Feature Catalog v0.12](FEATURE_CATALOG.md), approved.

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

Selections submitted by product owner on 2026-12-01 IST (2026-11-30 UTC), based on v0.3. REQ-004–009 originally approved in v0.4. Product owner approved the session-only undo/redo amendment on 2026-12-01 IST (2026-11-30 UTC), superseding only the persistent-history portions of REQ-005/007 and related wording in REQ-014; all other rules remain approved. Prior revisions remain in Git.

<a id="req-004"></a>
### REQ-004 — PDF validation and file limits
Related: FEAT-003, FEAT-005.
Approved scope: multiple PDFs, 25 MB combined, preview/reorder/remove, progress/cancel/retry.
Approved rules: 25 MB = 25,000,000 bytes, inclusive; up to 10 files and 50 total pages per request; PDF only, verify actual format and safe parse server-side rather than trusting filename or MIME. Reject corrupt, password-protected or encrypted PDFs and unsafe active content that cannot be safely processed; no silent conversion. Require at least one successfully uploaded valid PDF before leaving upload step. Invalid files do not count toward accepted total; concurrent/in-progress uploads reserve capacity and must be rechecked on the server. Preserve accepted files when another upload fails. Duplicate files allowed only as intentional separate instances, with warning. Original files preserved and configured page order used for final output. Exact security scanning and processing limits belong to System Design.

<a id="req-005"></a>
### REQ-005 — Draft persistence and file changes
Related: FEAT-003, FEAT-005, FEAT-007.
Approved rules: save draft after first valid upload; autosave 2 seconds after last meaningful edit, plus explicit Save as draft; show saving/saved/failed states, do not claim saved before acknowledgement. Persist files/order, recipients, current field configuration and title/message; resume the last confirmed draft with all saved fields and their properties, positions and assignments intact. Editor undo/redo history is session-only, never part of persisted draft data; on reopening a draft initialize an empty history using the restored configuration as baseline. On failed save, retain unsaved edits in current session and offer retry; warn before leaving with unsaved changes. Reject stale conflicting updates instead of silently overwriting a newer saved draft; exact conflict UI/implementation later. Reorder files/pages by stable identity so fields follow their original page; removing a file automatically removes associated fields without additional confirmation as one coherent operation; replacing a file requires explicit removal/re-add, no silent coordinate transfer. Draft edits only; sent configuration immutable. Autosave does not send a request.

**LAST-PDF-01 v0.1 — owner approved 2026-12-26 IST against `05da47686a76413195a4e975d0b68cf2f15522ad`.** A saved draft must retain at least one accepted PDF. Reject removal of its last accepted PDF without changing the draft, regardless of associated fields. An upload in progress does not count. To replace the only PDF, upload and accept the replacement first if existing limits permit. Deleting the entire draft requires a separate, explicitly confirmed action.

<a id="req-006"></a>
### REQ-006 — Recipient configuration
Related: FEAT-004, FEAT-006, FEAT-007.
Approved rules: require recipient name, valid email and exactly one role per email within a request; compare trimmed email case-insensitively for duplicate detection without collapsing aliases or plus-addresses. Maximum 10 recipients total including owner, any combination of signers/viewers; at least one signer required to send. I am the signer adds authenticated owner's verified identity once, can coexist with external recipients, and removing it follows normal recipient removal. Every signer must have at least one required Signature or Initials field. Viewers cannot own editable fields. Removing a recipient automatically removes assigned fields; never silently transfer fields. Signer-to-viewer conversion automatically removes assigned fields atomically; no additional confirmation or forced reassignment. Owner-only signer with viewers still sends viewer access and signs via own signing experience; exact activation timing for owner alongside external signers reviewed in Batch 03. Recipient validation must be enforced server-side.

<a id="req-007"></a>
### REQ-007 — Field configuration and editor invariants
Related: FEAT-004, FEAT-005, FEAT-008.
Approved rules: support eight approved field types. Common properties: stable ID, page identity, rectangle, signer assignment, required flag and optional label; type-specific properties reviewed below. Fields default required, owner may mark optional; at least one required signing field per signer under REQ-006. Signature/Initials have no owner-supplied signature value; Name/Email may prefill recipient details editable by signer; Date defaults to signer-local current date editable by signer; Text supports optional placeholder and default maximum length of 500 characters; Checkbox default unchecked, required means must check; Radio group belongs to same signer, at least two options before sending (incomplete groups allowed in drafts), one selection maximum, required group means exactly one choice. Radio group is field semantics, not deferred editor grouping. Exact date format, text bounds and value validation in Batch 03. All fields remain within page boundaries, maintain placement across zoom/reload, have usable minimum dimensions (type-specific values during design); cross-page move updates page and rectangle together; reject out-of-bounds placement or constrain drag/resize before commit. Selected overlap policy (CR-001): permit partial and complete overlap between manually placed fields on the same page, including fields assigned to different signers; warn non-blockingly on positive-area intersections, including complete overlap; adjacent edges alone do not warn. Save, Continue, Send and self-only activation remain allowed if all other rules pass. Each field remains independently accessible through selection and keyboard/signing navigation. Final output uses deterministic layer order independent of signing completion order; all submitted values are rendered, subject to the approved readability and integrity checks. One completed gesture or batch operation = one undo step; copy/duplicate uses distinct field IDs, preserves valid signer/type properties, no signing values; multi-select is temporary; undo/redo history capped at 50 operations per current editor session; keep it in memory only; new edit clears redo. Keyboard shortcuts must not intercept normal text-input editing. Automatic text fitting cannot silently truncate or render illegible text; exact thresholds later. Coordinate storage/rendering strategy belongs to System Design.
Approved session-history amendment (supersedes previous persistent-history clarifications): maintain at most 50 reversible operations across undo/redo in the current editor session; discard the oldest on overflow and discard redo branch on new edit. Explicit save and autosave do not reset history while the same editor session remains open. Refresh, tab closure or leaving the editor ends that session and clears both undo and redo history. On resume, the last server-confirmed field configuration becomes the new baseline with empty undo/redo; old fields remain editable and new changes to them are undoable within the new session. Undo/redo changes the current configuration and triggers normal 2-second autosave; do not persist history or its pointer in backend/database, browser persistent storage or cross-device synchronization. Stale configuration writes are still rejected; incompatible in-memory history must be invalidated or coherently reconciled after file/recipient changes or conflicting revision recovery, without resurrecting invalid references. History cannot reopen an activated document, restore signing values or bypass permissions. Exact in-memory representation and conflict UI remain for System Design. Unsaved edits are not guaranteed to survive reload/closure; existing failed-save and leave-warning rules apply.

<a id="req-008"></a>
### REQ-008 — AI-assisted field suggestions
Related: FEAT-005.
Approved scope: explicit opt-in, owner review, no silent recipient assignment, manual fallback, batch undo, external processing disclosure and consent.
Approved rules: scan only selected current draft PDFs on explicit action; show progress, allow cancellation and distinguish no detections from failure. AI produces candidate field types and rectangles only, not actual values, signatures or recipient identity. Reject invalid page/type/geometry, out-of-bounds or duplicate/overlapping candidates; do not overwrite existing fields. Preview suggestions, accept individually or as batch, discard others, assign recipients manually before send; one accepted batch is one undoable operation. If document changes during scan, reject stale results and offer rerun. No automatic scan on upload. External provider, scanned PDF support, quotas, confidence and privacy/retention architecture remain for System Design; no dependency selected.

<a id="req-009"></a>
### REQ-009 — Pre-send validation and review
Related: FEAT-003, FEAT-004, FEAT-005, FEAT-006, FEAT-007.
Approved rules: nonblank title (1–120 characters after trim), optional recipient message up to 1000 characters, at least one valid uploaded PDF, valid unique recipients, at least one signer, valid assigned fields including required signing field per signer, no unassigned/viewer fields; overlapping fields are advisory only, all relevant uploads and draft saves complete. Server repeats validation against the exact saved configuration being sent. Show review of files, recipients and fields before explicit Send; prevent duplicate activation from repeated clicks/retries. Failed validation remains draft and identifies correction; successful activation locks configuration and starts 14-day request lifetime per REQ-003. Delivery failures do not silently change recipient signing status; exact activation/delivery recovery rules in Batch 04. Self-only flow uses explicit Finish Signing rather than self-invitation; detailed signing sequence in Batch 03.

## Batch 03 — Recipient experience (approved)

Selections submitted by product owner on 2026-12-01 IST (2026-11-30 UTC), based on v0.5. REQ-010–015 approved by product owner on 2026-12-01 IST (2026-11-30 UTC), based on v0.6 plus explicit Option B self-only decision and bulk-apply safeguards; explicitly open details remain open.

<a id="req-010"></a>
### REQ-010 — Signing journey and field navigation
Related: FEAT-005, FEAT-006, FEAT-008.
Approved scope: highlight assigned fields, required-field progress, next/previous, auto-scroll, zoom/page navigation, autosave/resume, review and completion.
Approved rules: only assigned fields editable; other signers' fields remain read-only placeholders without values. Initial navigation starts at first incomplete required field, ordered by configured page order then top-to-bottom and left-to-right for ties (exact row grouping during UI design). Allow direct click/tap of own fields, next/previous across own fields including optional ones, skip optional fields, and navigate directly to missing/invalid fields from review. Required progress counts valid required fields and required radio groups once each, not individual radio options; optional fields excluded from denominator but invalid nonblank optional values block submission. Prefilled valid values count toward progress but are not submitted until explicit Finish Signing; no automatic submission when progress reaches 100%. Maintain field positions and original PDF appearance at all zoom levels. Mobile signing supports touch and keyboard-accessible alternatives. Exact focus/scroll behavior and progress UI during design.

<a id="req-011"></a>
### REQ-011 — Signer field value validation
Related: FEAT-005, FEAT-008, FEAT-010.
Approved rules: server validates assigned field type, configuration, value, recipient and active state; client mirrors checks for usability. Signature/Initials required values must be nonempty confirmed signing marks, not placeholder text; optional blank values allowed. Name prefilled from configured recipient name, editable, nonblank if required, max 120 Unicode characters; no restrictive alphabet-only regex. Email prefilled from configured recipient email, editable, valid email syntax, max 254 characters; editing PDF field never changes account identity, recipient address or invitation destination. Date defaults to local calendar date when first initialized, editable, valid real calendar date, displayed in DD/MM/YYYY, no automatic change on later resume; use distinct canonical date representation in System Design, not an inferred timestamp. Text default max 500 characters per REQ-007, optional placeholder is not a value; required text cannot be whitespace-only. Required checkbox must be checked, optional checkbox may remain unchecked. Required radio group exactly one valid option; optional group zero or one, with clear selection action. Optional populated fields must satisfy same type constraints. Preserve user-entered values without silent truncation; if text cannot fit at approved legibility threshold, report validation issue and block submission until corrected. Exact Unicode counting rules, supported date bounds, text fitting thresholds and field rendering remain design/architecture decisions.

<a id="req-012"></a>
### REQ-012 — Signature and initials creation
Related: FEAT-006, FEAT-008, FEAT-010.
Approved scope: typed/drawn/uploaded signatures, multiple font styles, ink color, preview, clear/redraw and reuse within same signing session; no permanent account signature profile.
Approved rules: same creation methods for Signature and Initials, keep distinct reusable marks for each type. Typed marks require nonblank text; three curated signature font styles and black/blue ink options for typed/drawn marks. Drawn mark must contain visible strokes; touch and mouse supported. Uploaded mark PNG/JPEG only, maximum 2 MB (2,000,000 bytes), safe decoding and image dimension/pixel bounds to be determined in System Design; preserve image appearance and transparency where supported, no forced recoloring. Reject blank/invalid images and unsupported types; preview scaled to field with preserved aspect ratio. Applying requires explicit user confirmation; clearing an unconfirmed editor draft does not erase already applied marks. Reuse within same document-recipient signing session via explicit Apply to an individual field or an optional explicit Apply to all matching assigned fields action; no automatic application without confirmation. Changing reusable mark does not retroactively change previously applied fields. Approved bulk-apply clarification: scope to same signer, same document and same field type (Signature or Initials), fill empty matching fields only by default, preserve already applied values unless individually replaced, and show affected field count before confirmation. Never apply to another signer or submit automatically. Selected resume behavior: saved applied field marks remain available to that signer until submission and can be reused explicitly within the same request after refresh/resume; do not persist an independent reusable library or share across documents/recipients. Temporary un-applied marks need not survive refresh. After submission, discard reusable session controls, retain submitted evidence and finalized content per retention rules. Exact font choices, image dimensions, mark length and secure representation remain open.

<a id="req-013"></a>
### REQ-013 — Signing autosave, resume and submission
Related: FEAT-002, FEAT-006, FEAT-007, FEAT-008, FEAT-010, FEAT-012.
Approved rules: autosave own draft values 2 seconds after last meaningful change (including signature application), show pending/saving/saved/failed; restore last confirmed own values on authorized resume; warn before leaving with unsaved edits, preserve current-session values on transient failure and allow retry; do not overwrite newer revision with stale updates. Unconfirmed marks not saved as applied values. Guest link replacement preserves saved signing progress for the same recipient but revokes prior link-derived access per REQ-003. Progress and autosave never equal submission. Review own fields and remaining required issues; explicit Finish Signing is required, no separate consent modal/checkbox per approved FEAT-008. Before submit ensure all changes saved or atomically included in validated submission; server validates final values, current access, active state, recipient not already submitted, and exact configuration/revision. On success atomically lock that signer's values, record one submission event, update recipient status, trigger finalization only when all required signers submitted; repeat identical submission returns existing success without duplicate event/finalization, conflicting later changes rejected. If response lost, reconcile actual backend status rather than unlock/re-submit blindly. Validation/network failure must not mark Signed without confirmed success. No edits after successful submission, including via another tab, stale autosave or renewed link. Selected post-submission behavior while others pending: signer can read own submitted values and other placeholders while valid authorized access remains, not edit/download incomplete PDF. Cancellation/expiry and finalization races, retry mechanics and retention reviewed in Batch 04/System Design.

<a id="req-014"></a>
### REQ-014 — Owner-as-signer timing and self-sign flow
Related: FEAT-004, FEAT-006, FEAT-007, FEAT-008, FEAT-010.
Approved scope: I am the signer adds owner alongside other recipients, parallel signing, direct self-only finalization without self-invitation; owner-only signer with viewers still sends viewer access.
Approved rules: Option A for mixed-recipient requests: when the owner's verified email is included as a signer alongside any external recipient, treat the owner as a regular signer with the same signing workflow, permissions, invitation delivery and parallel timing as other signers. No signing priority, special signing route or mandatory owner-first signing; send the owner the standard invitation and allow normal account-based recipient access. Ownership management permissions remain separate under REQ-002. Owner submission is required for completion if assigned signer. Owner-only signer with external viewers uses the ordinary send flow as well. No duplicate recipient entry when the owner is added using the control or entered by verified email. Existing selected rule for self-only: lock configuration on entering signing experience after review, not on ordinary draft save; no self-invitation; explicit Finish Signing triggers automatic backend finalization, no manual finalization action. Owner management preview remains placeholders; own assigned values are visible in signing context only. Exact self-only abandonment/cancellation and completion notifications remain for Batch 04.
Approved self-only interaction: Option B, normal PDF preparation in Step 3 followed by the reusable recipient signing experience in Step 4 instead of email composition, after configuration review. Preserve configured fields; preparation history is session-only under amended REQ-007 and resets when leaving the editor; lock configuration and activate self-only signing on explicit transition after review, retain title validation, no self-invitation, explicit Finish Signing and automatic backend finalization. Combined placement/value entry (Option A) and automatic deletion of empty fields are not selected. Do not reset history on empty-field interactions; reset only at editor session boundaries under REQ-007. The same signing component behavior applies to self-only and other signing requests.
Reference checked 2026-12-01 IST: https://help.dropbox.com/view-edit/how-to-self-sign-a-document confirms drag/drop and prompting for signature/initials in self-signing; https://help.dropbox.com/view-edit/dropbox-sign-editor documents general undo/redo but not the reported self-only empty-field removal/history reset. Authenticated product interaction was not tested; exact behavior remains unverified.

<a id="req-015"></a>
### REQ-015 — Viewer and post-completion access
Related: FEAT-002, FEAT-008, FEAT-009, FEAT-010, FEAT-011, FEAT-012.
Approved scope: authorized viewers read original sent PDF before finalization and final PDF after successful finalization, page navigation/zoom/fit, viewed event, final-only download; no editing/signing, owner logs or completion dependency. Owner and signer privacy per REQ-002; final access per REQ-003.
Approved rules: viewers see original PDF without editable overlays or recipient values; cannot use signing or preparation actions. Signers see own values and other signers' placeholders during active signing and after own submission while access valid; no other values before successful finalization, including during Finalizing/failure. Viewer activity never delays finalization. After completion, all authorized recipients may view/download the final PDF; guest access uses separate 7-day read-only link, owner may reissue expired link; registered access remains subject to authorization and retention. Before completion no recipient download action or original-file download endpoint; rendering necessarily sends content to authorized client, not a guarantee against saving/screenshots. Selected cancelled/expired behavior: revoke recipient access to unfinished documents, including existing guest sessions and registered recipient routes; owner retains management access and history; exact lifecycle transitions, retention, viewed/download event semantics and finalization failure handling reviewed in Batch 04.

## Batch 04 — Document lifecycle (approved)

Selections submitted by product owner on 2026-12-01 IST (2026-11-30 UTC), based on v0.7. REQ-016–021 and operational clarifications approved by product owner on 2026-12-01 IST (2026-11-30 UTC), exact revision v0.8; explicitly open details remain open.

<a id="req-016"></a>
### REQ-016 — Document lifecycle and transition guards
Related: FEAT-003, FEAT-006, FEAT-007, FEAT-008, FEAT-010, FEAT-011.
Approved rules: Draft -> Awaiting signatures on explicit validated activation (including self-only Step 4 transition). Awaiting signatures -> Partially signed when at least one but not all signers submit. Last required signer submission atomically moves active request to Finalizing; one-signer request skips Partially signed. Finalizing -> Completed only when verified final PDF is stored and available; Finalizing -> Finalization failed on exhausted processing attempts, retry returns to Finalizing. Awaiting signatures/Partially signed -> Cancelled by owner or Expired at 14-day deadline. No transition from terminal Completed/Cancelled/Expired back to active or draft. Draft may be deleted. Expiry applies to unfinished signing, not finalization after all submissions accepted. A submission is accepted only while active and strictly before deadline, using authoritative server time and atomic state checks; cancellation and last submission compete for one valid transition, first committed eligible transition wins. Once Finalizing, cancellation/expiry cannot invalidate accepted submissions. No viewer blocks completion. Archive is separate owner visibility flag, not lifecycle status. Exact transaction, scheduler and recovery implementation belongs to System Design.

<a id="req-017"></a>
### REQ-017 — Recipient progress and invitation delivery
Related: FEAT-002, FEAT-007, FEAT-008, FEAT-009, FEAT-011, FEAT-012.
Approved rules: signer progress Pending -> Viewed -> In progress -> Signed; direct jumps allowed if actual event occurs, no regression on resend or reopening. Viewed when authorized PDF successfully displayed; In progress on first meaningful field interaction/save or explicit start (not prefill alone); Signed only after server-confirmed submission. Viewer Pending/Viewed only; access revocation separate from historical progress. Document signing progress = submitted signers / total assigned signers, not individual field completion; viewers excluded. Delivery status separate: queued, provider accepted, delivered (only with evidence), failed/bounced, unknown when no confirmation. Activation succeeds when validated immutable request and intended invitation records are durably recorded; email delivery failure does not undo activation or start another request. Show failed delivery and permit eligible manual resend. Resend replaces/revokes old link under REQ-003, preserves progress and deadline; 60-second per-recipient cooldown and max 5 owner-initiated resends per recipient per rolling 24 hours. Eligible active recipients: unsigned signers and viewers (including already viewed viewers) needing access; signed signers may receive replacement read-only access to own submitted values while active, under same rate limits (owner-selected refinement to pending-only resend). Completed final-link reissue separate, same selected limits. Exact provider retries, status evidence and rate-limit implementation later.

<a id="req-018"></a>
### REQ-018 — Owner actions, duplication and archive
Related: FEAT-003, FEAT-004, FEAT-005, FEAT-010, FEAT-011, FEAT-012.
Approved rules: owner may view management details/logs and duplicate any existing retained document, including failed/expired/archived. Resume/rename/delete only Draft. Cancel only active Awaiting signatures/Partially signed after confirmation; optional cancellation reason max 500 characters, no recipient values exposed; notify all external recipients of cancellation , revoke unfinished recipient access under REQ-015. Self-only active cancellation follows same rule, no self-invitation; no return to editable draft after activation. Duplicate creates independent new Draft with copies/references to preserved original PDFs in same order, recipient configuration and field definitions, but no entered/signing values, submitted marks, invitation tokens, activity history, undo/redo history or prior lifecycle; title Copy of [title] truncated to valid length; owner reviews before send. Archive only Completed/Cancelled, restore archived; archive hides from default owner list/dashboard but does not change lifecycle, ownership or recipient access. Expired/failed not archivable unless scope amended. Final download only Completed and authorized. Finalization retry as owner action only after automatic attempts exhausted, no editing or manual finalization. Permanent delete through UI only Draft, with confirmation and safe cleanup; sent document retention handled separately.

<a id="req-019"></a>
### REQ-019 — Automatic finalization and recovery
Related: FEAT-006, FEAT-008, FEAT-010, FEAT-011, FEAT-012.
Approved scope: automatic backend finalization after all signers submit, preserved originals, one merged PDF, embed submitted values, flatten Mudra fields, verify output, retry and completion email; no cryptographic digital signing.
Approved rules: freeze submitted values and configured original order; generate exactly one canonical final artifact per completed request, preserving original page content and geometry and embedding all submitted values (blank optional fields omitted, no editor placeholders). Validate readable PDF, expected page count/order, successful field rendering and output integrity before publishing; SHA-256 checksum selected for stored output integrity, not digital signing or tamper-proof claim; exact verification architecture later. Never expose intermediate output or mark Completed before durable verified artifact available. Initial attempt plus 2 automatic retries (3 total), with backoff; if exhausted show Finalization failed, preserve submissions, allow owner manual retry without resigning, same 60-second cooldown and max 5 manual retries per rolling 24h. No concurrent duplicate finalization or duplicate completion events/artifact. Retry after partial storage failure reconciles canonical artifact. Exact backoff, worker design, PDF library and storage deferred. Completion email to owner and all assigned recipients, deduplicate same email, include separate read-only final link for recipients per REQ-003; owner can use account. Send self-only completion email to owner. Completion email failures do not revert Completed; expose delivery failure and allow owner reissue eligible final link. Notification delivery is separate from PDF state.

<a id="req-020"></a>
### REQ-020 — Document listing, dashboard and retention
Related: FEAT-001, FEAT-002, FEAT-003, FEAT-010, FEAT-011.
Approved rules: All combines owned and authorized received records without duplicate row for owner-as-recipient; Owned and Received reflect relationships (owner-as-recipient may appear in both tabs). Default list excludes owner-archived items; separate Archived filter for owner, recipient visibility unaffected. Cancelled/expired received records show minimal title/status only to verified assigned account, no original/field content or access action; guest access revoked. Dashboard summary cards: Drafts, Awaiting/Partially signed (active), Completed, Action required (own pending signer tasks), with owned status counts excluding archived; recent 5 visible documents sorted by last meaningful update; search title case-insensitive substring; status and inclusive date range filter on creation date by default; sort title or created/updated date; default latest updated first with deterministic tie-breaker; default 10 rows/page, options 10/25/50. Authorization applied before filtering/counts/pagination. Selected retention for portfolio demo: drafts retained until owner deletes or 30 days inactivity; completed/cancelled/expired documents and associated original/final files/submissions/logs retained 90 days after terminal transition then purged; archive does not extend retention. Failed finalization retained for 90 days after failure, with advance notice before purge; successful recovery follows completed-document retention. No indefinite production retention promise. Show retention deadline and advance notice where feasible; purge revokes access and removes associated data safely, backups/cache cleanup policy and account deletion design later. Public demo synthetic documents only. Retention periods approved; exact notice timing and cleanup architecture remain open; no production legal compliance claim.

<a id="req-021"></a>
### REQ-021 — Activity timeline and event semantics
Related: FEAT-007, FEAT-008, FEAT-009, FEAT-010, FEAT-011, FEAT-012.
Approved rules: owner-only chronological activity timeline, newest first by default, server timestamps and stable ordering, actor role/identity label and safe metadata. Events: document created; meaningful configuration update (manual save or debounced persisted revision, coalesce repetitive edits; no pointer/keystroke logs); request activated; invitation queued/provider accepted/delivered/failed and manual resend; document viewed (first successful authorized display per recipient per request/version, not every refresh); signing started (first meaningful interaction), signature submitted once; cancellation/expiry; finalization started/retried/failed/succeeded; final download served (each authorized successful download request, not proof saved locally); archive/restore and final access reissue selected supporting events. Record system actor for automated transitions. No raw signature images, signing values, access tokens, passwords or sensitive PDF contents in logs; no owner ability to edit/delete individual events. Deduplicate event retries by logical operation; distinguish confirmed delivery from provider acceptance. Logs follow document retention; no downloadable audit report or legally certified audit trail. Event schema, transactional guarantees, timestamp storage and exact update coalescing later.

### Approved operational clarifications
- Retention and access: show the applicable purge deadline to the owner; final-link issuance/reissue cannot extend document retention, and access ends at the earlier of link expiry or purge. A failed-finalization retry does not reset the 90-day failure retention clock merely by failing again; use the first exhausted failure timestamp. Successful recovery starts the completed-document retention period. A retry/purge race must not publish an artifact after the document has been purged; exact coordination and notice lead time remain open.
- Duplication: new document and recipient/field identities; preserve the original file content independently of source-document retention (safe shared storage references are a possible implementation). Purging or deleting the source must not break the new draft. Revalidate the copied configuration before activation.
- Resends: apply the selected per-recipient rolling limit and cooldown to manual reissues, including completed read-only link reissues; enforce server-side. Replacement links for submitted signers cannot grant write access. A failed email delivery does not roll back activation or restore revoked credentials. Exact provider retry and rate-limit accounting mechanics remain open.
- Cancellation notices: reason is optional; plain-text reason in external cancellation notice when supplied, with owner review before confirmation. No signing link or recipient values in cancellation notice.
- Retention notice timing, purge mechanics, backup/cache cleanup, precise retry scheduling, PDF verification and provider delivery evidence remain for later design. No production retention or certified audit guarantees.

## Batch 05 — Design system and theming (approved)

Selections submitted by product owner on 2026-12-01 IST (2026-11-30 UTC), based on v0.9. REQ-022–026 and operational clarifications approved by product owner on 2026-12-01 IST (2026-11-30 UTC), exact revision v0.10; explicitly deferred decisions remain open.

<a id="req-022"></a>
### REQ-022 — Theme scope and preset selection
Related: FEAT-013, FEAT-014.
Approved scope: five immutable built-in presets including Light and Dark, instant switching, system appearance preference, persistence and reset; registered users have personal themes, guests use default.
Approved rules: Light is initial default for new accounts, guests and unauthenticated authentication screens. System mode maps to Light/Dark according to operating system and updates when that preference changes; it is not a sixth preset. Registered users may choose any built-in preset, System mode or own saved custom theme; personal preference applies across all authenticated screens including signing/viewing. Guest invitation context uses default regardless of owner theme or cached preference from another account. Logout clears account-specific cache from shared browser and restores public default. Built-ins cannot be renamed, edited or deleted; customize by creating a new theme based on a preset. Exact three additional palettes, names, public screen appearance and token values finalized during UI/UX Design.

<a id="req-023"></a>
### REQ-023 — Controlled tokens and accessibility validation
Related: FEAT-013, FEAT-015.
Approved scope: primitive/semantic/component hierarchy, centralized reusable Mudra layer over Ant Design, controlled editable color, typography, radius, spacing/density and shadow tokens; no arbitrary CSS, component-level overrides or font upload.
Approved rules: user-editable values use allowlisted keys, types and bounded ranges; derive component tokens from semantic tokens consistently. Colors opaque six-digit hex (no arbitrary CSS strings); font family from supported list, weights from supported font weights, density and shadows from curated presets; density Compact/Default/Comfortable. Base font size and border radius customization ranges explicitly deferred to UI/UX Design; no numerical bounds approved for either. Other exact ranges and supported fonts remain design decisions. Validate client and server on save/import/apply; preview may display invalid combinations with clear warnings, but cannot save/apply them. Target relevant WCAG 2.2 AA checks: normal text contrast at least 4.5:1, large text at least 3:1, relevant UI component boundaries and meaningful graphical objects at least 3:1 against adjacent colors, with applicable exceptions; verify actual derived states and token pairs, not all possible color combinations. Status meaning also conveyed by labels/icons, keyboard focus visible, no color-only errors. Do not claim certification. Theme changes do not change original PDF appearance, field geometry, assigned recipient identity/color semantics or signature ink. Exact contrast pair matrix, component state test coverage, responsive breakpoints and typography finalized during design; Storybook remains proposed.

<a id="req-024"></a>
### REQ-024 — Theme Studio and custom theme management
Related: FEAT-014, FEAT-015.
Approved scope: three saved custom themes per registered user, live preview, create/edit/rename/duplicate/delete/save/apply/reset, sample dashboard and form.
Approved rules: new custom draft starts from one built-in preset; name trimmed, 1–40 characters, case-insensitively unique among own custom themes, no reserved built-in names; preview isolated from global active preference until explicit Apply. Save stores a valid custom theme without automatically selecting it; Provide separate Save and Save & Apply actions. If editing the currently active theme, require Save & Apply for committing token changes so the saved configuration and active appearance remain consistent; name-only rename does not change appearance. Apply only valid saved themes or built-in/System preference. Reset unsaved changes restores last saved values (base preset for new unsaved draft); Reset to base preset replaces draft values with base tokens, preserves name/identity, requires explicit save/apply. Reset application theme selects default without deleting custom themes. Create/duplicate/import new theme consumes one slot, edit/rename does not; block fourth save on server even with concurrent requests, allow preview without consuming a slot. Delete requires confirmation; if deleting active custom theme, switch to its valid base preset (fallback Light if unavailable) atomically with deletion. No theme history/undo feature, public marketplace or sharing links. Warn before discarding unsaved edits. Duplicate creates new identity/name and copies token values; no automatic application. Exact UI interactions remain for UI/UX Design; active-theme token changes require Save & Apply as selected.

<a id="req-025"></a>
### REQ-025 — Versioned JSON import and export
Related: FEAT-015.
Approved scope: JSON import/export, schema validation, preview before save, configuration versioning.
Approved rules: export saved valid custom configuration containing schema version, display name, base preset identifier and allowlisted token values only; no account identifiers, credentials, unrelated settings or executable content. Import JSON only, maximum 100 KB (100,000 bytes), inclusive, validate parse, required keys/types/ranges, supported schema version and accessibility; reject unknown token keys, unsupported future versions and malformed or unsafe content with specific errors. Support older versions only via explicit tested migrations; no silent lossy migration. Imported theme enters preview, never automatically saves/applies; user names it and explicitly saves as new theme within three-slot limit. If name collision, require unique name; no silent overwrite. Export/import round trip preserves supported token values. Exact schema, migration policy and parser security architecture in System Design.

<a id="req-026"></a>
### REQ-026 — Theme persistence and synchronization
Related: FEAT-014, FEAT-015.
Approved scope: backend persistence, browser caching, cross-device synchronization and persisted active preference.
Approved rules: backend confirmed account theme configuration and active preference are authoritative; account-scoped browser cache enables fast startup with last confirmed valid preference. On authenticated load/reconnect reconcile with server; fetch latest preference on window focus or explicit settings refresh, no mandatory real-time push. System mode resolves locally on each device. Save/apply/delete/rename operations require server confirmation for persistent success; on failure retain last confirmed active preference and unsaved studio edits for retry, do not claim saved. Reject stale conflicting writes using revision checks, prompt reload latest and retain unsaved changes for review; no silent last-write-wins. If cached active theme missing/deleted/invalid or incompatible, use valid default until reconciliation; prevent another account's cache from flashing on shared browser. Logout removes account-scoped cached configuration. No offline editing/sync queue requirement; exact cache strategy, synchronization cadence and API/database contracts deferred. Theme operations never modify document data, signatures or PDF rendering.

### Approved operational clarifications
- Instant switching means no full page reload; apply a valid selected appearance promptly while distinguishing pending persistence from confirmed success. On failure restore the last confirmed valid active preference and retain unsaved Studio changes. Save & Apply for active-theme token changes must not leave a partial persisted update.
- Deleting an active theme and choosing its valid base preset must be one consistent operation. Resetting application appearance does not delete saved themes. System is a preference mode, not an editable base preset.
- JSON import may preview structurally valid but inaccessible colors with warnings in an isolated preview; cannot save/apply until corrected. Structurally invalid or unsafe files are rejected before preview. Enforce the size and three-theme limits on the server, not only the UI. The exact schema, validation pair matrix and allowed numeric ranges must be finalized before implementation.
- Reconciliation on load, reconnect and focus must not silently overwrite unsaved Studio edits or another account's appearance. Exact request ordering/cache implementation remains for System Design.

## Decisions outstanding
Batch 01 approved; account link reissue mechanics, retention and lifecycle boundary cases remain open as noted above. Batch 02 approved with session-only editor history amendment superseding persistent history; technical draft persistence and conflict handling, precise in-memory history behavior for file/recipient changes, field-specific dimensions and validation, AI architecture and delivery lifecycle remain open as noted above. Batch 03 approved including Option B self-only Step 4 signing and bulk-apply safeguards. Mixed-recipient owner receives normal signer invitation and experience, with no special signing treatment. Exact font/image bounds, field fitting, lifecycle races and retention remain open. Batch 04 approved including operational clarifications; exact notice timing, retry/purge coordination and technical mechanisms remain open. Batch 05 approved including operational clarifications. Font-size and radius customization ranges deferred to UI/UX Design. Exact palettes, typography, supported tokens/ranges, contrast pair matrix and component inventory remain for UI/UX Design; schema, cache and persistence implementation and Storybook decision remain for System Design. All five batches and 26 requirement records individually approved. Consolidated Business Rules v0.10 approved by product owner and amended in approved v0.11 (session-only undo/redo); WP-0103 complete after applicable documentation verification. WP-0104 prepares measurable acceptance criteria and priorities without reopening approved scope. No application implementation authorized.


## CR-001 — Owner-approved overlap amendment (2026-12-06 IST)
<a id="cr-001"></a>
Owner explicitly approved Option B, DOC-008 v0.12 and DOC-009 v0.3, against 70a59174b9876aa0d8cb43deae93da6bed04c3fc, 2026-12-06 08:59:24 UTC. Supersedes only REQ-007/009 overlap send block; REQ-019 deterministic rendering obligation clarified, not permission to hide values. Keep warnings in editor and review, allow sending and self-only activation, independent field access, no out-of-bounds or authorization relaxation. REQ-008 AI candidate overlap rejection unchanged. Exact stable render order to be reconciled with existing finalizer contract before implementation; no schema change authorized or required by this amendment. Other rules and gates remain approved.


## Runtime product limits planning amendment — 2026-12-11 IST
Owner-approved [CFG-01–10 direction](../03-architecture/DEPLOYMENT_STRATEGY.md#runtime-product-limits): central runtime configuration for applicable product quotas, with narrowly scoped project-owner-only modification and no public administration UI. Exact Micro limits and changes to REQ-004 and related numeric rules require separate approval; existing approved values and document ownership permissions remain effective.

<!-- mudra-graph
[
  {
    "id": "DOC-008",
    "type": "document",
    "title": "Business Rules",
    "edges": [
      {
        "to": "DOC-007",
        "type": "relates_to"
      },
      {
        "to": "REQ-001",
        "type": "contains"
      },
      {
        "to": "REQ-002",
        "type": "contains"
      },
      {
        "to": "REQ-003",
        "type": "contains"
      },
      {
        "to": "REQ-004",
        "type": "contains"
      },
      {
        "to": "REQ-005",
        "type": "contains"
      },
      {
        "to": "REQ-006",
        "type": "contains"
      },
      {
        "to": "REQ-007",
        "type": "contains"
      },
      {
        "to": "REQ-008",
        "type": "contains"
      },
      {
        "to": "REQ-009",
        "type": "contains"
      },
      {
        "to": "REQ-010",
        "type": "contains"
      },
      {
        "to": "REQ-011",
        "type": "contains"
      },
      {
        "to": "REQ-012",
        "type": "contains"
      },
      {
        "to": "REQ-013",
        "type": "contains"
      },
      {
        "to": "REQ-014",
        "type": "contains"
      },
      {
        "to": "REQ-015",
        "type": "contains"
      },
      {
        "to": "REQ-016",
        "type": "contains"
      },
      {
        "to": "REQ-017",
        "type": "contains"
      },
      {
        "to": "REQ-018",
        "type": "contains"
      },
      {
        "to": "REQ-019",
        "type": "contains"
      },
      {
        "to": "REQ-020",
        "type": "contains"
      },
      {
        "to": "REQ-021",
        "type": "contains"
      },
      {
        "to": "REQ-022",
        "type": "contains"
      },
      {
        "to": "REQ-023",
        "type": "contains"
      },
      {
        "to": "REQ-024",
        "type": "contains"
      },
      {
        "to": "REQ-025",
        "type": "contains"
      },
      {
        "to": "REQ-026",
        "type": "contains"
      }
    ]
  },
  {
    "id": "REQ-001",
    "type": "requirement",
    "title": "Identity and account access",
    "anchor": "req-001",
    "edges": [
      {
        "to": "FEAT-001",
        "type": "specifies"
      },
      {
        "to": "FEAT-002",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-002",
    "type": "requirement",
    "title": "Per-document roles and isolation",
    "anchor": "req-002",
    "edges": [
      {
        "to": "FEAT-002",
        "type": "specifies"
      },
      {
        "to": "FEAT-004",
        "type": "specifies"
      },
      {
        "to": "FEAT-006",
        "type": "specifies"
      },
      {
        "to": "FEAT-008",
        "type": "specifies"
      },
      {
        "to": "FEAT-009",
        "type": "specifies"
      },
      {
        "to": "FEAT-011",
        "type": "specifies"
      },
      {
        "to": "FEAT-012",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-003",
    "type": "requirement",
    "title": "Invitation and request validity",
    "anchor": "req-003",
    "edges": [
      {
        "to": "FEAT-002",
        "type": "specifies"
      },
      {
        "to": "FEAT-007",
        "type": "specifies"
      },
      {
        "to": "FEAT-008",
        "type": "specifies"
      },
      {
        "to": "FEAT-009",
        "type": "specifies"
      },
      {
        "to": "FEAT-011",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-004",
    "type": "requirement",
    "title": "PDF validation and file limits",
    "anchor": "req-004",
    "edges": [
      {
        "to": "FEAT-003",
        "type": "specifies"
      },
      {
        "to": "FEAT-005",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-005",
    "type": "requirement",
    "title": "Draft persistence and file changes",
    "anchor": "req-005",
    "edges": [
      {
        "to": "FEAT-003",
        "type": "specifies"
      },
      {
        "to": "FEAT-005",
        "type": "specifies"
      },
      {
        "to": "FEAT-007",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-006",
    "type": "requirement",
    "title": "Recipient configuration",
    "anchor": "req-006",
    "edges": [
      {
        "to": "FEAT-004",
        "type": "specifies"
      },
      {
        "to": "FEAT-006",
        "type": "specifies"
      },
      {
        "to": "FEAT-007",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-007",
    "type": "requirement",
    "title": "Field configuration and editor invariants",
    "anchor": "req-007",
    "edges": [
      {
        "to": "FEAT-004",
        "type": "specifies"
      },
      {
        "to": "FEAT-005",
        "type": "specifies"
      },
      {
        "to": "FEAT-008",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-008",
    "type": "requirement",
    "title": "AI-assisted field suggestions",
    "anchor": "req-008",
    "edges": [
      {
        "to": "FEAT-005",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-009",
    "type": "requirement",
    "title": "Pre-send validation and review",
    "anchor": "req-009",
    "edges": [
      {
        "to": "FEAT-003",
        "type": "specifies"
      },
      {
        "to": "FEAT-004",
        "type": "specifies"
      },
      {
        "to": "FEAT-005",
        "type": "specifies"
      },
      {
        "to": "FEAT-006",
        "type": "specifies"
      },
      {
        "to": "FEAT-007",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-010",
    "type": "requirement",
    "title": "Signing journey and field navigation",
    "anchor": "req-010",
    "edges": [
      {
        "to": "FEAT-005",
        "type": "specifies"
      },
      {
        "to": "FEAT-006",
        "type": "specifies"
      },
      {
        "to": "FEAT-008",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-011",
    "type": "requirement",
    "title": "Signer field value validation",
    "anchor": "req-011",
    "edges": [
      {
        "to": "FEAT-005",
        "type": "specifies"
      },
      {
        "to": "FEAT-008",
        "type": "specifies"
      },
      {
        "to": "FEAT-010",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-012",
    "type": "requirement",
    "title": "Signature and initials creation",
    "anchor": "req-012",
    "edges": [
      {
        "to": "FEAT-006",
        "type": "specifies"
      },
      {
        "to": "FEAT-008",
        "type": "specifies"
      },
      {
        "to": "FEAT-010",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-013",
    "type": "requirement",
    "title": "Signing autosave, resume and submission",
    "anchor": "req-013",
    "edges": [
      {
        "to": "FEAT-002",
        "type": "specifies"
      },
      {
        "to": "FEAT-006",
        "type": "specifies"
      },
      {
        "to": "FEAT-007",
        "type": "specifies"
      },
      {
        "to": "FEAT-008",
        "type": "specifies"
      },
      {
        "to": "FEAT-010",
        "type": "specifies"
      },
      {
        "to": "FEAT-012",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-014",
    "type": "requirement",
    "title": "Owner-as-signer timing and self-sign flow",
    "anchor": "req-014",
    "edges": [
      {
        "to": "FEAT-004",
        "type": "specifies"
      },
      {
        "to": "FEAT-006",
        "type": "specifies"
      },
      {
        "to": "FEAT-007",
        "type": "specifies"
      },
      {
        "to": "FEAT-008",
        "type": "specifies"
      },
      {
        "to": "FEAT-010",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-015",
    "type": "requirement",
    "title": "Viewer and post-completion access",
    "anchor": "req-015",
    "edges": [
      {
        "to": "FEAT-002",
        "type": "specifies"
      },
      {
        "to": "FEAT-008",
        "type": "specifies"
      },
      {
        "to": "FEAT-009",
        "type": "specifies"
      },
      {
        "to": "FEAT-010",
        "type": "specifies"
      },
      {
        "to": "FEAT-011",
        "type": "specifies"
      },
      {
        "to": "FEAT-012",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-016",
    "type": "requirement",
    "title": "Document lifecycle and transition guards",
    "anchor": "req-016",
    "edges": [
      {
        "to": "FEAT-003",
        "type": "specifies"
      },
      {
        "to": "FEAT-006",
        "type": "specifies"
      },
      {
        "to": "FEAT-007",
        "type": "specifies"
      },
      {
        "to": "FEAT-008",
        "type": "specifies"
      },
      {
        "to": "FEAT-010",
        "type": "specifies"
      },
      {
        "to": "FEAT-011",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-017",
    "type": "requirement",
    "title": "Recipient progress and invitation delivery",
    "anchor": "req-017",
    "edges": [
      {
        "to": "FEAT-002",
        "type": "specifies"
      },
      {
        "to": "FEAT-007",
        "type": "specifies"
      },
      {
        "to": "FEAT-008",
        "type": "specifies"
      },
      {
        "to": "FEAT-009",
        "type": "specifies"
      },
      {
        "to": "FEAT-011",
        "type": "specifies"
      },
      {
        "to": "FEAT-012",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-018",
    "type": "requirement",
    "title": "Owner actions, duplication and archive",
    "anchor": "req-018",
    "edges": [
      {
        "to": "FEAT-003",
        "type": "specifies"
      },
      {
        "to": "FEAT-004",
        "type": "specifies"
      },
      {
        "to": "FEAT-005",
        "type": "specifies"
      },
      {
        "to": "FEAT-010",
        "type": "specifies"
      },
      {
        "to": "FEAT-011",
        "type": "specifies"
      },
      {
        "to": "FEAT-012",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-019",
    "type": "requirement",
    "title": "Automatic finalization and recovery",
    "anchor": "req-019",
    "edges": [
      {
        "to": "FEAT-006",
        "type": "specifies"
      },
      {
        "to": "FEAT-008",
        "type": "specifies"
      },
      {
        "to": "FEAT-010",
        "type": "specifies"
      },
      {
        "to": "FEAT-011",
        "type": "specifies"
      },
      {
        "to": "FEAT-012",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-020",
    "type": "requirement",
    "title": "Document listing, dashboard and retention",
    "anchor": "req-020",
    "edges": [
      {
        "to": "FEAT-001",
        "type": "specifies"
      },
      {
        "to": "FEAT-002",
        "type": "specifies"
      },
      {
        "to": "FEAT-003",
        "type": "specifies"
      },
      {
        "to": "FEAT-010",
        "type": "specifies"
      },
      {
        "to": "FEAT-011",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-021",
    "type": "requirement",
    "title": "Activity timeline and event semantics",
    "anchor": "req-021",
    "edges": [
      {
        "to": "FEAT-007",
        "type": "specifies"
      },
      {
        "to": "FEAT-008",
        "type": "specifies"
      },
      {
        "to": "FEAT-009",
        "type": "specifies"
      },
      {
        "to": "FEAT-010",
        "type": "specifies"
      },
      {
        "to": "FEAT-011",
        "type": "specifies"
      },
      {
        "to": "FEAT-012",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-022",
    "type": "requirement",
    "title": "Theme scope and preset selection",
    "anchor": "req-022",
    "edges": [
      {
        "to": "FEAT-013",
        "type": "specifies"
      },
      {
        "to": "FEAT-014",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-023",
    "type": "requirement",
    "title": "Controlled tokens and accessibility validation",
    "anchor": "req-023",
    "edges": [
      {
        "to": "FEAT-013",
        "type": "specifies"
      },
      {
        "to": "FEAT-015",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-024",
    "type": "requirement",
    "title": "Theme Studio and custom theme management",
    "anchor": "req-024",
    "edges": [
      {
        "to": "FEAT-014",
        "type": "specifies"
      },
      {
        "to": "FEAT-015",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-025",
    "type": "requirement",
    "title": "Versioned JSON import and export",
    "anchor": "req-025",
    "edges": [
      {
        "to": "FEAT-015",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "REQ-026",
    "type": "requirement",
    "title": "Theme persistence and synchronization",
    "anchor": "req-026",
    "edges": [
      {
        "to": "FEAT-014",
        "type": "specifies"
      },
      {
        "to": "FEAT-015",
        "type": "specifies"
      }
    ]
  },
  {
    "id": "CR-001",
    "type": "decision",
    "title": "Manual field overlap advisory policy",
    "anchor": "cr-001",
    "edges": [
      {
        "to": "REQ-007",
        "type": "relates_to"
      },
      {
        "to": "REQ-009",
        "type": "relates_to"
      },
      {
        "to": "REQ-019",
        "type": "relates_to"
      },
      {
        "to": "DOC-009",
        "type": "relates_to"
      },
      {
        "to": "WP-0404",
        "type": "relates_to"
      },
      {
        "to": "WP-0405",
        "type": "relates_to"
      },
      {
        "to": "WP-0406",
        "type": "relates_to"
      },
      {
        "to": "ADR-050",
        "type": "relates_to"
      }
    ]
  }
]
-->

## DEL v0.1 — approved account lifecycle amendment

Owner approved the account-deletion and account-bound recipient authorization direction in conversation, 2026-12-16 IST (2026-12-15 19:25:13 UTC). This approves product direction, not an exact technical contract revision, implementation acceptance or deployment.

- DEL-01 (REQ-001, REQ-020): permit permanent deletion regardless of owned or received document status, with explicit irreversible warning and fresh identity verification. Remove account identity, credentials, all account sessions/recovery access, personal preferences/reusable marks and unsent drafts; distinguish pending durable cleanup from completed deletion. Retain only necessary bounded deletion/security evidence and disclosed backup/provider copies subject to existing policies. Re-registration creates a new immutable account ID.
- DEL-03/05 (REQ-002, REQ-003, REQ-020): email is for communication and initial recipient identification, not sufficient for persistent registered-recipient authorization. Bind registered access to the specific verified account ID; a deleted account's old associations must never be automatically inherited by a new account with the same email. Existing email-only matching statements are superseded for future recipient access, listings, counts and direct endpoints. Initial association and ordinary guest-to-account behavior require exact contract review; historical reassociation on resend is deferred.
- DEL-04 (REQ-003, REQ-015–021): retain sent requests, original recipient records, document-bound values/marks, immutable submissions and final PDFs, independent valid guest grants and lifecycle/retention processing. Delete only personal copies, never another user's document or evidence. Existing recipients retain only their scoped valid access. Owner deletion removes owner-management privileges permanently, stops owner-directed notifications, and does not cancel sent requests; workers continue authorized finalization, expiry and purge. Ownerless failed requests follow existing bounded retention; no replacement owner or new admin feature. If the deleted owner is also an unsigned required signer, do not waive required fields or sign on their behalf; normal expiry applies. Draft deletion and unfinished upload cleanup use fenced, reference-safe cleanup. No automatic restoration of former ownership.
- DEL-06/07: resend follows existing state, expiry, role and quota rules and does not alter signed PDFs or automatically attach detached account history. Guest links remain bearer access, not proof of real-world identity. Same-origin architecture and separate account/guest contexts retained.

The [technical candidate](../03-architecture/security/IDENTITY_AND_SESSIONS.md#del-v01--technical-contract-candidate) must be reviewed before executable changes. These amendments do not change existing document retention durations or waive release gates.

## Approved retention configuration amendment — REQ-020

Owner explicitly approved DOC-029 v0.2 RET-01–06 exactly at `b1e7b22bcaf2a663b12d74273368b61277c5d066` (PR #100), 2026-12-16 IST (2026-12-15 21:18:57 UTC, conversation). Implementation and verification authorized within owning work packages and existing release gates. No change to effective defaults or numeric policy; no production migration, public activation or gate waiver.

The five durations retain 30/90-day defaults and become independently centralized product policy. Later changes require separate approval and apply prospectively under RET-02; pinned draft duration survives meaningful edits, and existing terminal/failure deadlines do not change. Archive, retry and owner detachment never extend retention. See [DOC-029 v0.2](../03-architecture/RUNTIME_CONFIGURATION.md#retention-configuration-amendment--doc-029-v02-proposed-scope-approved).

## WP-0404-DRAFT v0.2

WP-0404-DRAFT v0.2 — owner-approved business amendment, 2026-12-27 IST. Remove PDFs and their associated fields atomically without additional confirmation; remove recipients and their assigned fields automatically. Allow incomplete radio groups in drafts; enforce at least two options before sending. Preserve LAST-PDF-01 and canonical HTML designs. No entry, migration registration, resource-limit or release approval inferred.

### WP-0404-DRAFT v0.2 — isolated implementation approval

Owner explicitly approved WP-0404-DRAFT v0.2 against `ee5ae39165ddcdb2659953a3183f207413c33a65` on 2026-12-27 IST: isolated backend implementation; DRAFT-01–03 retrieval, persistence and revision handling; provisional limits of 1,048,576 UTF-8 bytes, 500 fields, 250 radio groups and 10 recipients subject to performance validation; automatic removal of assigned fields on signer-to-viewer conversion; disposable testing of 0024–0026 only. Preserve LAST-PDF-01, canonical HTML, WP-0403 acceptance and F-03, account fences and all release gates. Permanent allocation/registration, hosted migration and public activation remain unapproved.
