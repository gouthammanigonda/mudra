# Feasibility evidence — 2026-12-06 IST

Pre-G3 isolated reference experiments, not production implementation. Baseline e03a40aabe9cd617f8be47cb0f1ada5d93c1499b. Executed in temporary assistant container using installed Python packages; no paid resources, no real documents.

| Check | Actual outcome | Limits |
|---|---|---|
| F-03 affine reference | 160/160 round trips within 0.001 coordinate units; PyMuPDF rotation matrix and scale inverse, rotations 0/90/180/270, full and inset crop boxes, zoom .5/1/1.5/2/3, four points | Not PDF.js, not native PDF-space transform or finalization proof; no fontkit, UserUnit, rendered signature comparison or hostile input fixtures |
| F-06 AES-GCM reference | 256-bit generated key, 12-byte random nonce, synthetic plaintext and AAD: roundtrip passed; modified ciphertext, AAD and nonce each rejected with InvalidTag | Python cryptography, not Node implementation, no key rotation or nonce lifetime proof |
| F-06 recovery model | Temporary JSON snapshot of A/B and fsync'd local JSONL purge record for A: replay denies A, retains B; repeat result equal; missing ledger rejected | Model only, not independent provider durability, crash consistency, ledger completeness, backup or database restore proof |

Environment check: Node v22.16.0, npm 10.9.2; approved Node 24 unavailable in this environment. mysql/mysqld/docker not found on PATH. openapi_spec_validator not installed; jsonschema installed. Direct git ls-remote failed DNS resolution of github.com. GitHub connector available. No claim package registries were individually tested. F-01/F-02/F-04/F-05 remain open. Independent OpenAPI validation, pinned JS dependencies, actual MySQL, PDF finalizer, provider and local AI fixtures require further evidence.

No G3 approval or release readiness inferred. Reference experiment source in [script](../../scripts/feasibility_reference.py). Run with Python and installed PyMuPDF and cryptography, no external services. Results above obtained by executing equivalent inline source in the container; repository script not separately executed.

G3-01 staging split: see DOC-028 v0.3. Full acceptance tests remain mandatory in their assigned phases.

## Official documentation evaluation
- Better Auth MySQL adapter and schema migration support documented: https://better-auth.com/docs/adapters/mysql and https://better-auth.com/docs/concepts/database. MySQL matched-row semantics must remain enabled. Session refresh may extend expiration; absolute lifetime/inactivity must be explicitly enforced and verified (https://better-auth.com/docs/concepts/session-management). Not runtime evidence.
- Oracle Always Free compute is a candidate for persistent Compose services; idle instances may be reclaimed, capacity and account eligibility unresolved: https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm. No host selected or provisioned. Sender identity, free HTTPS/subdomain, storage/backup independence and cost controls remain open.
- Pre-G3 CI added under G3-01; inspect actual run before marking any new test passed.

## GitHub Actions run #1 — observed completed success
[Run](https://github.com/gouthammanigonda/mudra/actions/runs/47565781441), head 8e1822c595dd3685f4b496fafd8dc446dcdd29e2. Job contracts 145817102593 and isolated-stack 145817102943 both successful; inspected logs. Graph validator reported 238 nodes, 1149 edges, IDs/endpoints/hierarchy/cycles/paths/anchors/links PASS. openapi-spec-validator 0.7.2 command successful. Node v24.22.3, mysql2 3.14.3, Better Auth 1.6.0, pdf-lib 1.17.1, PDF.js 5.4.149. Generated account/session/user/verification tables, basic signup/session/logout test passed; native PDF.js viewport 80 roundtrips and embedded text extraction passed. Node test summary 2 passed, 0 failed. No fontkit/interaction/render comparison or full auth security proof. No final lockfile or exact image digest. No production test claim.

## F-04 provider evaluation — proposed, not selected
Oracle Always Free non-upgraded account: persistent VM/block storage candidate; idle reclamation, capacity, identity/payment verification and region availability remain conditions. https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm and https://www.oracle.com/cloud/free/faq/. Free DuckDNS hostname with ACME TLS possible, https://www.duckdns.org/spec.jsp. Resend still requires verified sender domain for arbitrary recipients. Brevo alternative documents temporary compliant sender replacement for free/unverified sender domains, https://help.brevo.com/hc/en-us/articles/14925263522578-Comply-with-Gmail-Yahoo-and-Microsoft-s-requirements-for-email-senders ; free plan and transactional activation eligibility require verification, plus webhook signatures, idempotency, fragment preservation and privacy. No provider switch authorized, no account created. Independent backup/ledger destination remains unresolved. Owner review required for material provider selection.

## G3-02 decision and second probe batch
Owner approved conditional infrastructure direction in DOC-027 v0.2; prior provider evaluation retained as historical evidence. Added synthetic auth origin and expiry checks, native PDF text-position and deterministic label detection checks, Node AES-GCM/key-version and authenticated purge-ledger reference checks. These probes are not production mechanisms, real restore evidence, Google OAuth integration, or complete PDF visual fidelity. Results pending actual CI. No paid provisioning.

## Run #2 — verified
Commit e3dd64b90bbca7a46c99d1db1be9c74753508da7, [CI run](https://github.com/gouthammanigonda/mudra/actions/runs/47566786152), jobs 145820237581 and 145820237917. Both success; logs report graph 239/1152, OpenAPI OK, Node 24.22.3, four tests passed zero failed. Auth probe now checks foreign-origin logout rejection, expiration and fresh revocation. PDF tests verify native positions and 80 roundtrips, local label heuristic 3 suggestions and one negative. Recovery tests verify key versions, context tampering and authenticated replay model, not independent durability or ledger completeness. No final dependency lock or provider acceptance. F-05 plausibility complete; full detection acceptance still required. No new material decisions.
