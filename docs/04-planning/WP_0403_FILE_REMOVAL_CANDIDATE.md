# WP-0403 BE-A2 — isolated file removal checkpoint

Status: In progress, disposable development candidate; not an accepted endpoint.

Base: `2da12ce0b5838aaafd666c4020270c36969eedbc` (develop).
Authority: REQ-004/005/007, DOC-019 DELETE /documents/:id/files/:fileId,
CON-02/07, DOC-023, UP-S05 and RET-02, API execution plan v0.4.

The independent field-free slice uses the existing account authority and
configuration/retention helpers, parent lock, exact revision and scoped file/page
writes. It compacts positions in ascending order, verifies derived quota deltas
and retains storage and replay records. No provider call, physical deletion,
schema change, permanent migration registration, shared helper refactor or route
mount. It is restricted to the disposable combined fresh CI schema.

Outstanding: actual field/radio-group persistence and atomic confirmed removal;
last-file lifecycle reconciliation; durable reference-aware orphan cleanup with
the existing cleanup owner; full removal/reorder and deletion-fence concurrency;
actual HTTP acceptance including account CSRF and approved RevisionResult.
Coordinate BFR-02 PR #159 and BE-A1 before integration. Do not infer a public
route or acceptance from this partial candidate. Exact CI results and pinned
formatter readback are required before review-ready submission.
