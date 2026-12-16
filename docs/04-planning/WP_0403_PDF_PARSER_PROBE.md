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
