# WP-0403 PDF parser feasibility — candidate

2026-12-16 IST. BE-A; STOR-03/07, CON-06, F-03, MICRO-03/07.
Separate probe based on develop `3c6fdffdcceceed3712ae3b1caf8801fc9c92e99`. Byte ingress remains PR #110.
Existing isolated feasibility dependencies only: pdf-lib 1.17.1 and pdfjs-dist
5.4.149; no server dependency or public API change. These historical candidate
versions are not production pins. No external PDF or customer data.

Three synthetic probes: compare raw native boxes and effective renderer view
across rotations, negative origins, crop intersection and UserUnit; observe
document-level JavaScript and attachment indicators without executing them;
check header-only input and record tolerant-parser behavior. A positive signal
does not demonstrate comprehensive detection. Actual encrypted PDF, indirect
and nested actions, annotations/forms, malformed cross references, page-tree
cycles, compressed resource exhaustion, strict structural policy, dependency
audit, no-network sandbox and bounded worker admission remain mandatory.
The synthetic CI deadline and V8 heap cap are not production isolation or
proof of native RSS bounds. No user-facing upload acceptance decision or
sanitizer claim. No new product limits, dependencies, routes or schema.

Existing DOC-019 error contract: verified malformed/password-protected PDFs
map to INVALID_PDF, verified unsafe content to UNSAFE_PDF, temporary parser
or resource failure to TEMPORARY_UNAVAILABLE as applicable. Never return raw
parser diagnostics. Exact HTTP mapping, safe remediation text and negative
HTTP tests belong to real upload integration, not this probe.

## Verified first probe run

[49773075589](https://github.com/gouthammanigonda/mudra/actions/runs/49773075589) at `71087c77bf00c8ebf338d6311711a22bb9f94e74`: Node 24.22.3, pdf-lib 1.17.1 and pdfjs-dist 5.4.149, 3 passed / 0 failed. Header-only pdf-lib outcome rejected; PDF.js reported object indexing warning and rejected the test. Standard engineering CI 49773087564 passed. This is not strict structural or complete unsafe-content validation.

## Second probe increment

Added actual blank AES-256 password-protected synthetic PDF (base64 fixture generated locally using PyMuPDF, dummy passwords only, verified needs_pass=1), and ordinary existing text-form fixture. Observe password rejection without attempting decryption, and readable benign form metadata without active-action signals. No automatic form flattening or approval of supported-form policy inferred. New tests pending. Preserve current develop mock cleanup and re-run exact candidate. Do not merge the temporary workflow; review production dependency decision separately.

## Verified second probe run

[49778045123](https://github.com/gouthammanigonda/mudra/actions/runs/49778045123) at `4170c21748e81851f9ece1440718e0165467d095`: five passed, zero failed on Node 24.22.3 with unchanged historical candidate dependency versions. Encrypted fixture rejected by both libraries; ordinary form readable by both, no JavaScript or attachment signals. PDF.js emitted a standard-font-data warning; no visual fidelity claim. Standard engineering CI still running at evidence capture.

## Third probe increment

Bounded, iterative parsed-object signal collection for indirect/chained action dictionaries and attachments. No action execution, raw input string scanning or stream decoding. Synthetic cases cover chained JavaScript, a low object-visit budget failure, ordinary form negative control and parser recovery behavior after intentionally corrupted startxref. The 1000-visit fixture budget is not a proposed production limit. Signal presence requires policy evaluation; signal absence does not imply safety. Cross-reference repair, object traversal completeness, strict allowlist, resource isolation, dependency pin/audit and exact error mapping remain open. Do not accept uploads based on this prototype. New tests pending.

## Verified third probe and disposition

[49778643030](https://github.com/gouthammanigonda/mudra/actions/runs/49778643030) at `4be916fad385e81e0a96f02d10fa270a6093a70f`: eight passed, zero failed; engineering [49778651718](https://github.com/gouthammanigonda/mudra/actions/runs/49778651718) passed. CORRUPT_XREF_OUTCOMES={"pdfLib":"loaded:1","pdfJs":"loaded:1"}. Both libraries recovered the invalid startxref, even with selected strict options. A successful parse is insufficient. The object signal probe detects the synthetic indirect action and budget failure, not all active content. No complete strict validator, production isolation, production dependency or API acceptance established. Remove temporary workflow, preserve source and fixture bytes and reconcile ENG-01–10/P0. Do not keep expanding probes without resolving strict validation feasibility and the shared dependency. Next production dependency and strict-structure mechanism require evidence and material review; no custom full PDF parser assumed.

## QPDF feasibility (owner authorized 2026-12-16 IST, 11:33:50 UTC)

Approval is for isolated feasibility only, not production selection. Use upstream [12.4.3 release](https://github.com/qpdf/qpdf/releases/tag/v12.4.3), published 2026-12-05, exact architecture-specific ZIP SHA-256 as reported by GitHub release API (see temporary workflow). Older distro version under [CVE-2026-147285 evaluation](https://ubuntu.com/security/CVE-2026-147285); no blanket security assurance for upstream either. Public-repository standard hosted runners, no paid provisioning. Run x86_64 and aarch64 synthetic probes: classic/xref-stream valid PDF, corrupted startxref, header-only, protected and empty-user-password encrypted PDFs, existing text form, active-content negative control, 50 blank pages. Independently check encryption; a clean structure result does not imply safe content. Record per-command peak RSS and elapsed time under probe-only address-space/CPU/time bounds, extracted ZIP footprint; no raw diagnostic messages in logged results. No user data, no app dependencies or Docker/Oracle changes. Download digest equality is not independent publisher signature validation. Runner does not establish production sandbox/no-network policy, representative workload or full Micro acceptance. No release authorization. Results pending.

## QPDF verified evidence and decision candidate PDF-VAL-01 v0.1

Exact probe `3c60cd3d2f901cacf388fb61381f92f581f461a3`, [49787415799](https://github.com/gouthammanigonda/mudra/actions/runs/49787415799), both jobs succeeded on 2026-12-16 IST. Archive digest and QPDF 12.4.3 version verified. ARM job 153385947502: maximum measured RSS 9208 KiB (8.99 MiB), extracted archive 10444 KiB; x86 job 153385948131: maximum measured RSS 10724 KiB (10.47 MiB), extracted archive 11092 KiB. All measured commands reported elapsed 0.00 s at timer resolution, not a zero-latency claim. Valid classic and stream xref, ordinary form, 50 blank pages passed; corrupt startxref and header-only rejected with exit 2. Password-protected fixture rejected by structure check; encrypted empty-user-password fixture passed structure check but separate encryption check reported encrypted. Active-content fixture also passed structure check as expected; this is evidence that QPDF alone is insufficient. No representative complex workload, production network isolation, cgroup/native memory ceiling, signature verification or full vulnerability clearance established. Probe resource limits are not production limits.

**PDF-VAL-01 v0.1 — PROPOSED for owner decision:** adopt QPDF 12.4.3 as the conditional independent structural validation candidate under existing STOR-03/07 and TECH-08; retain PDF.js/pdf-lib for their existing duties, explicitly separate encryption and content-policy gates; never repair/rewrite the source as an admission shortcut. Fail closed on structure warnings/errors, classify encryption separately, and treat timeouts/resource/process failures as temporary processing errors where appropriate. Pin verified release artifacts by architecture; require upstream provenance verification, current vulnerability review, isolated non-root/no-network worker, bounded output/time/memory/CPU, one combined expensive-operation admission, full representative/hostile fixture and Micro acceptance before production activation. Exact runtime dependency and operational budget approval remains required. Alternatives: existing libraries alone fail the demonstrated malformed input; custom parser adds high maintenance/security burden; additional Python runtime adds operational cost. QPDF has no license fee, but binary footprint, security patch maintenance and resource costs are real. No new public codes, schema, infrastructure, provider or paid service. Owner approved feasibility only at 11:33:50 UTC, not this adoption. Remove temporary workflow, retain reproducible synthetic script and evidence; standard CI required. P0 account/migration handoff remains binding; PR #119 merged to deletion branch at de82a6bc9e3d6b2a5fd8d35176885c45de2dcac9, not develop; no shared write authorization inferred.

## Owner approval

Owner explicitly approved PDF-VAL-01 v0.1 on 2026-12-16 IST (11:40:11 UTC), exactly at `9a4f58266fb488eedf70f24f5e9a2d9f2e1025b2`. QPDF 12.4.3 is the conditional independent structural validation candidate; retain separate encryption/content and geometry gates, immutable original bytes, pinned provenance, security review, isolated non-root/no-network execution, shared admission and measured resource acceptance. No production installation or exact operational budget approval. P0 authority/migration prerequisites unchanged.
Proposal TECH-08 citation is a clerical cross-reference: DOC-013 TECH-07 / ADR-012 governs PDF validation; TECH-08 governs external services. No decision change.

## Verified structural gate checkpoint

Exact candidate `545958a8bb0cbba896f8f2fe66663a292ff50370` passed pinned [preflight 49788630886](https://github.com/gouthammanigonda/mudra/actions/runs/49788630886), including all seven structural-policy tests, 245 workspace unit tests (105 server), build, formatting, types, lint, module boundaries, and generated graph (250 nodes, 1197 edges; generation/check/tests/validation). Runner output confirms source and test unchanged. Generated graph blob 7f58dc85c2a722761af2dcc55731147c59c64af8 matches exact runner bytes. Remove temporary workflow and require fresh normal CI. The policy is unmounted and uses an injected executor contract only. Actual QPDF executor, provenance, production sandbox and complete unsafe-content/geometry gates remain pending. Structural exit 2 is a rejection of admission, not proof of corruption; ambiguous I/O/process errors must map to temporary unavailability. Encryption-check exit 2 with diagnostics must never be treated as clean unencrypted input; real executor classification for malformed input versus unreadable source is still required before HTTP mapping. No new HTTP operation.

## Integrated policy and bounded child lifecycle candidate

PR #113 exact head 3e8358cd9e380349bdfdd9af0a454d68351656ac passed engineering 49789785828, private staging 49789785826 and auth rehearsal 49789785860; merged develop `45211bd17ae0acecdca939a19da6977ba0b390d2`. Verified policy blob 1f6f23d4df816117848300e846dfd6f0a478a66c. Next isolated infrastructure adapter launches only the configured absolute executable with fixed inspection arguments and server-owned input.pdf, no shell or inherited environment, bounded aggregate output without retaining it, supplied timeout, SIGKILL/cancellation and close-based completion. Tests use synthetic local child processes; no application route, worker composition, install or production isolation claim. Outer sandbox, executable provenance, immutable staging and resource admission are mandatory caller/deployment responsibilities; actual QPDF end-to-end, ambiguous exit classification, resource/cgroup/no-network and representative content/geometry acceptance remain open. Timeout and output test values are fixtures, not approved production ceilings. P0 shared account/migration work not modified. Candidate tests pending.

## Bounded executor preflight evidence

Exact candidate `0518d5cf795f1bf7b5c65efa5981f0d6762e2c32`: [49791202609](https://github.com/gouthammanigonda/mudra/actions/runs/49791202609) passed pinned formatting, type/lint/boundary checks, build and 252 workspace unit tests (112 server, including all seven synthetic process lifecycle tests). Standard engineering 49791211043 failed solely at formatting qpdf-executor.ts before subsequent gates; private staging 49791211087 and auth rehearsal 49791211146 passed. Apply exact runner-formatted source/test blobs, remove temporary preflight and require fresh normal CI. Actual QPDF binary integration and outer worker sandbox remain separate mandatory checks.

## Actual executable rehearsal increment

Invoke the actual typed executor and structural policy with hash-pinned QPDF 12.4.3 on ARM hosted runner. Eight cases: classic/xref-stream valid, damaged/header-only malformed, actual password encryption, empty-user-password encryption, active-content structural control and missing input. Assert fail-closed dispositions and original SHA-256 preservation; record only operation, status and diagnostic-presence, never text. Corrupt and missing cases intentionally permit rejection or unavailability pending precise classification; these are not HTTP error acceptance tests. Probe-only prlimit bounds (256 MiB virtual address space, 5 CPU seconds), wall timeout/output cap, synthetic fixtures, no new app dependency or infrastructure. Not an isolated production worker or approved operational limits. Actual results pending; remove temporary workflow before integration.

## Actual QPDF executor verified

Exact head `fb42611adcb7a85664b7010e3e3598f635a77624`: [49793789412](https://github.com/gouthammanigonda/mudra/actions/runs/49793789412), job 153407848572, ARM64 digest and QPDF 12.4.3 verified; all eight scenarios passed, original SHA-256 unchanged. Clean classic/stream inputs: encryption exit 2 without diagnostic, structure exit 0 without diagnostic. Both encrypted cases: encryption exit 0, no diagnostic. Malformed xref, header-only and missing input: encryption exit 2 WITH diagnostic, all fail closed as unavailable. Active JavaScript control passes structural check only. All three normal workflows passed (49793799649 engineering, 49793799633 staging, 49793799645 auth). Remove temporary workflow and verify final candidate CI. No production sandbox or HTTP error acceptance inferred.

Error distinction: QPDF CLI exit 2 is ambiguous, see https://qpdf.readthedocs.io/en/stable/cli.html. Do not convert all diagnostic-bearing failures to INVALID_PDF, or use unverified text matching. Keep conservative temporary-unavailable mapping for ambiguous results until independent reliable classification. QPDF native API exposes structured damage/system categories (https://github.com/qpdf/qpdf/blob/v12.4.3/include/qpdf/Constants.h and qpdf-c.h); investigate only if needed after checking existing parser evidence, avoid adding a native bridge without material review. Next bounded worker isolation proof on synthetic input (nonroot/no-network, read-only source, CPU/memory/pid ceilings, cleanup), plus unsafe-content/geometry acceptance. P0 account authority and combined migration integration remain binding; no new schema, provider, production install or operating limits approved.

## Executor integrated; isolated worker feasibility increment

PR #121 exact head 62503bbe143ada5a72c9a1fee7e2ab1e49626038 passed engineering 49795387351, staging 49795387398 and auth 49795387282; merged into develop `0fa3efa6f0501547e90b7fa6459eceb920a353f4`. Source blob 6fbcd18554df8c476f40f4286882591d41bf87f4 verified. Next synthetic-only ARM Docker rehearsal uses existing Node 24 Bookworm runtime candidate with digest readback, hash-pinned QPDF, only compiled executor/policy modules and synthetic read-only inputs; no repository/host credentials/socket mounted. Verify effective uid/gid, capability set, no-new-privileges, seccomp, loopback-only interfaces and no IPv4 routes, cgroup v2 memory/swap/CPU/pids, filesystem restrictions, bounded scratch and actual QPDF outcomes plus input checksum and container cleanup. Fixture values 256 MiB memory, 0.5 CPU, 32 pids, 16 MiB scratch, 60s container timeout are experimental only, not approved production limits; no stress or representative workload claim. Existing Docker runtime is reused on free public-repo hosted ARM runner; no production socket access or deployment design selection. No external traffic attempted. If effective controls cannot be verified, fail closed. Preserve separate content/geometry, exact error mapping, provenance/vulnerability review, shared admission and P0 authority/migration gates. No new runtime dependencies or paid resources. Results pending; temporary workflow removed before merge.
