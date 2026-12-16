# WP-0403 — PDF byte ingress candidate

2026-12-16 IST · BE-A · STOR-03, STOR-07, CON-07, MICRO-02/03/07 and F-03.

Owner authorized the independent PDF validation batch in conversation (09:57:47 UTC).
Base develop `3c6fdffdcceceed3712ae3b1caf8801fc9c92e99` includes API execution plan v0.3. The independent
mock cleanup PR #109 and account-deletion PR #92 remain separate.

## Scope of this first increment

- Stream bytes to a caller-supplied private staging sink through Node pipeline.
- Screen the leading PDF signature even across chunk boundaries, enforce the
  caller-provided byte ceiling, count actual bytes, and compute SHA-256.
- Preserve backpressure; reject text-decoded inputs, incomplete signature,
  excess bytes, transport failure, cancellation and expired stream deadline.
- Return metadata only after the pipeline finishes. This is not a parser,
  storage durability acknowledgement, reservation, document acceptance,
  sanitization, API operation or authorization decision.
- A future authorized caller must derive the cap from the live reservation
  and pinned snapshot, apply approved operational deadlines and concurrency,
  close admission on deletion, use immutable private attempt keys and clean
  up partial staging objects with the approved reference-safe protocol.
  Never treat a valid prefix or checksum as proof that the PDF is safe.

The synthetic tests deliberately use a PDF-like byte sequence, not a
structurally valid PDF. A pinned independent parser and isolated hostile-input
and geometry fixtures remain required before document acceptance. The
historical feasibility pins are not production dependencies. No new dependency,
product limit, migration, API route, Scalar contract, production deployment,
or gate change in this increment.

Verification: eight Vitest cases authored; exact pinned Node 24/pnpm 10.11.0
environment unavailable in this session (direct Git DNS failed, Node 22 only).
Draft candidate requires pinned formatter/full preflight and normal CI.
No new test results claimed. See DOC-023 STOR-03/07, DOC-028 F-03 and DOC-027
MICRO-02/03/07. Next: select/review parser compatibility and resource
isolation, validate representative and hostile synthetic PDFs, then connect
the private storage/staging adapter. DEL-P03/UP-S05/RET-02 remain binding
before conflicting writes.

## Pinned preflight — 2026-12-16 IST

[Run 49771793755](https://github.com/gouthammanigonda/mudra/actions/runs/49771793755) at `9d251ae23ca8dba7d6d6100c240dbd30f9d88bd7` passed locked install, Prettier, types, lint, boundaries, tests and build after runner-local formatting. All eight ingress cases passed, 238 total unit tests across workspaces (98 server). Exact formatted source blob 7c32a2dd125a345d41e9803b97832ff4202439ae unchanged; formatted test blob 3036274e0834e5f6f2b529b78d4aba8a4ea26231. Commit exact formatter output and remove temporary workflow; normal CI required on resulting head. No parser or HTTP acceptance inferred.

Owner reiterated actionable errors on 2026-12-16 IST (10:12:45 UTC); see [PR comment](https://github.com/gouthammanigonda/mudra/pull/110#issuecomment-7766982789). Existing DOC-019 error envelope and codes govern HTTP mapping; safe messages derived from verified causes and policy, never raw parser or provider exceptions. Negative HTTP tests and Scalar examples remain required.

## Verified combined candidate

Exact head `32b2731a50c2569a0d02c580299d057e892b1b3e` passed engineering [49777800067](https://github.com/gouthammanigonda/mudra/actions/runs/49777800067), private staging [49777800026](https://github.com/gouthammanigonda/mudra/actions/runs/49777800026) and auth rehearsal [49777800081](https://github.com/gouthammanigonda/mudra/actions/runs/49777800081). Synchronize owner-approved ENG-01–10 from PR #114 without altering tested source. Fresh normal CI required. P0 shared account guard and combined migration provider remain binding; no document writes.

## Next independent increment — validation composition

2026-12-16 IST, develop 4d385fdf5f3156525d6d307186d4de94bed7e03d. STOR-03/07, PDF-VAL-01, CON-06, F-03. Reuse inspectPdfStructure and verifyPageGeometry; do not introduce a parser, dependency, duplicate structural check or public API. After verified stored-byte input, run the existing structural check first, require a completed separate content-policy verdict, then require matching bounded native/rendered geometry observations. Short-circuit on rejection, cancellation or unavailable stages; treat ambiguous structure/process failure conservatively. A success identifies verified internal inspection only, not authorization, publication or upload acceptance. The caller must provide the same immutable isolated input to all stages and own shared admission, termination and resource controls. Typed internal ports represent actual future worker observations; synthetic unit fixtures verify orchestration only, not production parsing. No production QPDF 12.4.3, hostile input, new wire code, schema, provider or release waiver. Geometry PR #142 has separate actual synthetic evidence; final integration CI pending. P0 DEL-P03/UP-S05/RET-02 remains binding.
