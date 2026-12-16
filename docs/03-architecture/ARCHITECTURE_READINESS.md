# Mudra — G3 readiness register

DOC-028 v0.4 · WP-0305 · 2026-12-06 IST · G3 CONDITIONALLY APPROVED — implementation authorized; residual checks mandatory.

[Roadmap](../04-planning/MASTER_ROADMAP.md) · [Testing](TEST_STRATEGY.md) · [Deployment](DEPLOYMENT_STRATEGY.md) · [Security](security/SECURITY_CONSOLIDATION.md) · [API](API_CONTRACTS.md) · [Physical schema](database/PHYSICAL_SCHEMA.md)

Design baseline: G0–G2 approved; WP-0301/0302/0303 direction complete; 27 app tables plus generated auth tables, 46 REST operations, canonical 26 screens unchanged. WP-0304 test and deployment direction recorded; feasibility not closed. INR 0 budget explicitly owner-approved. Historical ADR-089–093 delegation retained as provenance; consolidated baseline now owner-approved conditionally.

| ID | Required evidence | Status |
|---|---|---|
| F-01 | Pinned Better Auth MySQL schema, account linking, expiry/revocation and CSRF bootstrap | Schema, session expiry/revocation and cross-origin probe passed; linking and application CSRF/inactivity mechanisms remain |
| F-02 | Independent OpenAPI standards validation and exact role/error/payload reconciliation | Independent standards validation passed; semantic reconciliation remains |
| F-03 | PDF.js geometry roundtrip, pdf-lib/fontkit render fidelity, bounded parser and mark fixtures | Native geometry and text position probes passed; representative visual fidelity remains |
| F-04 | Verified free persistent host, private MySQL/worker/storage, cost caps and sender-domain/email compatibility | Conditional candidate approved; provider feasibility pending |
| F-05 | Local AI field detection fixtures; external provider only if safe and genuinely free | Local algorithm plausibility passed; full tests WP-0407 |
| F-06 | Independent purge ledger durability, recovery and key lifecycle feasibility | Node key-version and authenticated replay probe passed; independent destination and complete ledger protocol pending |

Existing structural inspection at 5d61ada: 46 operations, 49 schemas, no missing local refs, closed-object required keys, required path parameters or unknown security scheme refs found; not independent OpenAPI validation. No provider account, paid resources or production code. Isolated runtime probes recorded below.

Implementation slices after explicit G3: WP-0401 foundation and CI; 0402 identity; 0403 upload/private PDF; 0404 editor; 0405 request/lifecycle; 0406 signing/finalization; 0407 supporting dashboard/themes/AI; 0408 integration. Each requires corresponding acceptance evidence; no production implementation before G3. Runtime release checks remain separate from architecture feasibility. Residual conditions explicitly accepted at G3; do not mark them verified until evidence exists. Owner review restored; no intermediate approval needed for already approved work.


[Reference feasibility evidence](FEASIBILITY_EVIDENCE.md): 160 affine roundtrips, AES-GCM roundtrip and three tamper rejections, synthetic purge replay model passed. Container lacks approved Node 24, MySQL, Docker and independent validator. Historical checkpoint: G3 was blocked.

<a id="g3-01"></a>
## G3-01 — Owner approved 2026-12-06 IST
Exact baseline 148dacac0a0313742e54b35c0e93c39c1b750870. Approved: isolated free CI; prioritize authentication/API/PDF proofs; evaluate zero-cost hosting without purchases; place implementation-level tests in respective phases without removing architecture-critical security checks. F-01 retains schema and mechanisms proof (full auth matrix WP-0402); F-02 independent spec validation and contract reconciliation; F-03 native geometry and representative output proof (full renderer/hostile-input matrix WP-0403/0404/0406); F-04 credible free topology and cost/sender compatibility, actual live verification WP-0601/0602; F-05 local algorithm plausibility before G3, full detection tests WP-0407; F-06 credible independent ledger and key lifecycle design before G3, real restore drills WP-0502/0601. No waived requirements. [CI probe](../../.github/workflows/pre-g3-feasibility.yml) is isolated, synthetic only, no production code. Run #1 completed; see evidence register for exact scope and limitations. Exact direct candidate dependency versions are probe-only, not final stack pins; transitive lockfile, container digest and exact Node patch not yet frozen.

## CI evidence
[Run 47565781441](https://github.com/gouthammanigonda/mudra/actions/runs/47565781441), commit 8e1822c595dd3685f4b496fafd8dc446dcdd29e2, both jobs successful. Graph 238 nodes/1149 edges, independent OpenAPI validator 0.7.2 passed; Node 24.22.3, Better Auth 1.6.0 and MySQL 8.4 generated four auth tables and basic session lifecycle passed; PDF.js 5.4.149/pdf-lib 1.17.1 80 native coordinate roundtrips and text extraction passed. Two Node tests passed, zero failed. Not full security or visual fidelity evidence. G3 remains blocked. [Evidence](FEASIBILITY_EVIDENCE.md).

## G3-02 checkpoint
Owner approved DOC-027 v0.2 conditional infrastructure direction at 7e8bb6338c5bad03c21abe0294768a1e892ee5ea, 2026-12-06 IST. [Decision](DEPLOYMENT_STRATEGY.md#g3-02). F-04 preferred candidate chosen, compatibility and cost controls unverified. F-06 independent backup destination remains unresolved. Additional isolated probes for F-01/F-03/F-05/F-06 added under G3-01; execution results verified below. Historical checkpoint: G3 not yet approved.

## CI run #2 evidence — 2026-12-06 IST
[Run 47566786152](https://github.com/gouthammanigonda/mudra/actions/runs/47566786152), commit e3dd64b90bbca7a46c99d1db1be9c74753508da7. Both jobs completed successfully; logs inspected. Graph 239 nodes/1152 edges, OpenAPI validator OK. Four Node tests passed, zero failed: MySQL/auth schema and session lifecycle including cross-origin logout rejection, expired session rejection and fresh logout; 80 native PDF roundtrips; four text positions, three bounded local label suggestions and one negative fixture; versioned AES-GCM and authenticated replay reference. F-05 architecture-level local plausibility satisfied under G3-01, not full feature acceptance. F-01/02/03/04/06 remaining conditions above are not closed. Historical checkpoint: G3 pending owner review; no provider or production code.

<a id="g3-final"></a>
## G3 final conditional approval — 2026-12-06 IST
Owner explicitly approved DOC-028 v0.4, decisions G3-A–F, against 4ca92f743f48c02a36b14e259b7098313624e388 (2026-12-05 20:48:29 UTC). No requirements, security or zero-cost conditions waived.

| ID | Approved decision |
|---|---|
| G3-A | Consolidated frontend/backend/worker architecture and conditional technology selections |
| G3-B | 27 application tables plus auth tables, 46 REST operations, recorded reconciliations |
| G3-C | Security direction with mandatory verification |
| G3-D | Residual risks assigned to mandatory checkpoints below |
| G3-E | INR 0 budget and conditional deployment direction, no paid provisioning |
| G3-F | Authorize PHASE-004 starting WP-0401 engineering foundation |

| Condition | Mandatory checkpoint (not a pass) |
|---|---|
| F-01 | Google linking, CSRF, inactivity and recovery-token security before WP-0402 identity acceptance |
| F-02 | Exact payloads, role permissions and error contracts before respective API implementation |
| F-03 | Representative visual fidelity, custom fonts and safe input processing before WP-0403/0404/0406 acceptance as applicable |
| F-04 | Free hosting, email delivery and cost controls before hosted deployment |
| F-05 | Full local detection acceptance WP-0407; initial plausibility passed |
| F-06 | Independent recovery ledger, key lifecycle and restore drills before G5 release approval |

Failing architecture assumptions reopen impacted decisions before dependent functionality. No live data, provider account, deployment, or paid provisioning authorized. G3 is not G4/G5/G6, production security certification, or evidence of full feature acceptance. Owner review of material changes remains mandatory. Initial CI evidence remains at the exact tested commits; no new tests claimed by this approval.

<!-- mudra-graph
[
  {
    "id": "DOC-028",
    "type": "document",
    "title": "G3 readiness register",
    "edges": [
      {
        "to": "DOC-027",
        "type": "depends_on"
      },
      {
        "to": "DOC-026",
        "type": "depends_on"
      },
      {
        "to": "DOC-025",
        "type": "depends_on"
      },
      {
        "to": "DOC-019",
        "type": "depends_on"
      },
      {
        "to": "DOC-017",
        "type": "depends_on"
      }
    ]
  },
  {
    "id": "G3-01",
    "type": "decision",
    "title": "Pre-G3 feasibility scope and execution",
    "anchor": "g3-01",
    "edges": [
      {
        "to": "DOC-028",
        "type": "relates_to"
      },
      {
        "to": "DOC-026",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "G3-A",
    "type": "decision",
    "title": "Architecture",
    "anchor": "g3-final",
    "edges": [
      {
        "to": "DOC-028",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "G3-B",
    "type": "decision",
    "title": "Database and API",
    "anchor": "g3-final",
    "edges": [
      {
        "to": "DOC-028",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "G3-C",
    "type": "decision",
    "title": "Security",
    "anchor": "g3-final",
    "edges": [
      {
        "to": "DOC-028",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "G3-D",
    "type": "decision",
    "title": "Residual verification checkpoints",
    "anchor": "g3-final",
    "edges": [
      {
        "to": "DOC-028",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "G3-E",
    "type": "decision",
    "title": "Conditional deployment",
    "anchor": "g3-final",
    "edges": [
      {
        "to": "DOC-028",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "G3-F",
    "type": "decision",
    "title": "Implementation authorization",
    "anchor": "g3-final",
    "edges": [
      {
        "to": "DOC-028",
        "type": "relates_to"
      }
    ]
  }
]
-->


## CR-002 — owner-approved recovery gate amendment
CR-002 v0.1 RCV-01–03 approved by product owner (2026-12-07 IST, 2026-12-06 21:32:51 UTC, explicit go-ahead following review), proposal commit 485e60403e60aca77370abf281d77422d57d6ae0; implementation and F-01/F-02 acceptance remain pending.
See [approved CR-002](../04-planning/PROJECT_STATUS.md#cr-002) for exact contract. The baseline now includes 28 application tables plus four library tables; 46 Mudra REST operations unchanged. Library-owned hashing, token validation and sessions remain; controlled latest-only digest gate, atomic single-use claim, fail-closed ambiguous results, fixed same-origin confirmation and no raw-token logging. No new public payload contract or UI change approved. Historical counts and approvals remain historical. Verify issuance/consumption ordering, expiry, replay, account isolation, delivery, revocation and raw-route bypass before enabling recovery.

G3-B schema count amended by explicit CR-002 approval; F-01/F-02 remain mandatory and open.

## Approved recovery HTTP contract v0.1 — 2026-12-07 IST
Recovery HTTP contract v0.1 HTTP-REC-01–04 explicitly approved by product owner 2026-12-07 IST (2026-12-06 23:11:48 UTC), against proposal commit `f193340cf48f8f0c681f237698dc068122998d7e`. [Exact approved contract](../04-planning/PROJECT_STATUS.md#recovery-http-contract-v01--f-02-review-approved). Four controlled /api/auth recovery/verification operations separate from unchanged 46 /api/v1 operations; token-only fragment, explicit POST confirmation, authenticated verification resend with session-bound CSRF, public bootstrap header and generic responses. No raw library bypass. No schema, scope, visual or paid provider change. Implementation and acceptance pending; F-01/F-02 remain binding.

## Approved core authentication HTTP contract v0.1 — 2026-12-07 IST
Core authentication HTTP contract v0.1 CORE-01–03 explicitly approved by product owner 2026-12-07 IST (2026-12-07 17:03:27 UTC), against proposal commit `50e7f00034914775a86caa219616723dcdf58da6`. [Exact approved contract](../04-planning/PROJECT_STATUS.md#core-authentication-http-contract-v01--f-02-review-approved). Four controlled core operations, standard safe envelopes, session-bound CSRF bootstrap on existing session read and independent logout; Option A immediate registration/session with narrowly accepted residual duplicate-signup enumeration risk and provisional durable quotas. This exception is limited to signup; generic password recovery and login protections remain mandatory. Four recovery operations and 46 domain operations unchanged. Implementation/acceptance pending; F-01/F-02 remain binding.

## Approved registered session activity — 2026-12-08 IST

Owner explicitly approved DOC-021 v0.2 SA-01–03 on 2026-12-08 IST (07:55:16 UTC, conversation). SA-01: explicit allowlist of qualifying session activities. SA-02: only admitted, authenticated verification resend extends inactivity in the current identity routes. SA-03: passive requests, rejected requests and background work never extend inactivity. No change to seven-day absolute or 24-hour inactivity limits, independent sessions, payloads, schema or UI. See DOC-021 v0.2 / ADR-067. Only authenticated admitted verification resend touches the clock; existing HTTP envelopes/statuses and OpenAPI operations unchanged. Implementation candidate and F-01/F-02 verification pending.

## Approved sensitive-operation contract v0.1 — RA-01–04

Owner explicitly approved sensitive-operation contract v0.1 RA-01–04 exactly as proposed at `0434546832077d89a132dccd9013ceb0f091b998`, 2026-12-08 IST (08:56:34 UTC, conversation). Current-password proof for this operation, strict verified credential-account POST, rotation/revocation, shared per-user credential guard, safe errors and provisional durable limits. No Google linking approval, new UI, schema, dependency or paid resource. Implementation/acceptance pending; F-01/F-02 remain binding. [Exact approved contract](../04-planning/PROJECT_STATUS.md#reauth-http-v01).

## Approved RT-01 reset-link invalidation v0.1

Owner explicitly approved RT-01 reset-link invalidation v0.1 exactly as proposed at `5a7ddd47a143a4b7ce96515da320ee4c35e4526b`, 2026-12-08 IST (14:52:39 UTC, conversation). Successful authenticated password change atomically consumes outstanding RESET_PASSWORD gate on same pinned credential transaction. Failed change or rollback preserves gate; unrelated accounts, verification purpose and guest grants unaffected; fresh reset remains possible. No schema/UI change; F-01/F-02 acceptance pending. [Exact approved amendment](../04-planning/PROJECT_STATUS.md#identity-reset-link-amendment).

## Approved Google authentication contract v0.1 — GA-01–05

Owner explicitly approved Google authentication contract v0.1 GA-01–05 exactly as proposed at `f4f5e12e76c5983360074a786ea0821225c7cfdc`, 2026-12-08 IST (18:17:37 UTC, conversation). Guarded server authorization-code flow, independent verified claims, authoritative mailbox classification and restricted verification, controlled Google start/callback, minimal provider data, no implicit linking; explicit linking remains disabled until separately reviewed. Sequential execution through WP-0403 within approved scope, mandatory verification at each checkpoint; no public mount before acceptance, paid provisioning, new UI/schema/dependency or waiver of F-01/F-02/F-03. Implementation and verification pending. [Exact approved contract](../04-planning/PROJECT_STATUS.md#google-auth-contract-v01).

## WP-0402 Google sign-in checkpoint — 2026-12-09 IST

Owner-approved GA-01–04 verified in [combined CI #232](https://github.com/gouthammanigonda/mudra/actions/runs/48136339416) and integrated as PR #26. The isolated Express/MySQL tests use synthetic provider and email responses. The GA-03 OpenAPI passed independent validation. Explicit Google linking disposition, exact profile contract, live provider and end-to-end browser acceptance remain open. See the [exact evidence and approval checklist](../04-planning/PROJECT_STATUS.md#wp-0402-google-http-checkpoint). F-01/F-02 remain mandatory.

## WP-0402 explicit Google linking checkpoint — 2026-12-09 IST

Owner-approved LINK-01A–05 integrated as PR #32 after [CI #247](https://github.com/gouthammanigonda/mudra/actions/runs/48160284972). Synthetic provider and MySQL tests proved same-session linking, credential checks, rollback on physical connection loss and recovery racing the provider exchange. [Remaining live acceptance checks](../04-planning/PROJECT_STATUS.md#wp-0402-google-link-contract-v01) remain mandatory for F-01/F-02.

Owner approval — 2026-12-10 IST (2026-12-09 20:10:14 UTC). The product owner explicitly approved F-02 resolution v0.1 at `219803d8a9ef333512a8b2756a1bff28c1b00203`: F02-A02-P1 Option A, conditional on pinned Better Auth compatibility verification, and F02-A03-P1 safe unexpected logout error mapping. Preserve 12–128 Unicode code points for new credentials and 1–128 for current proof; no application normalization/trimming, no custom hash, no schema/dependency or raw route change. The conditional candidate uses shared Zod schemas and a library-internal 256 UTF-16 unit ceiling; not accepted until real pinned library/MySQL end-to-end and standard CI pass. Unexpected upstream logout errors after valid admission map to 503 TEMPORARY_UNAVAILABLE, except recognized 429; no cookie or claim of revocation. Public auth mount and F-01/F-02 acceptance remain gated. [Approved decision and evidence](../04-planning/PROJECT_STATUS.md#f02-resolution-v01).


**Approved F02-A02-P1/A03-P1 compatibility candidate verification — 2026-12-10 IST. At `1ab9c13387dd7aa9efda11967cf95c7add0710ef`, [pinned compatibility run](https://github.com/gouthammanigonda/mudra/actions/runs/48397344978) and [full engineering CI](https://github.com/gouthammanigonda/mudra/actions/runs/48397345000) both passed. 132 Vitest tests (13 server, 107 web, 12 shared); six migrations, existing identity/loopback smoke tests, OpenAPI validation, graph 248 nodes/1182 edges and dependency severity gate passed. Strict real-library/MySQL probe proved registration/login 12/64/65/128 supplementary code points, BMP/mixed max, 6/129 rejection, profile 120-code-point roundtrip, 65-code-point change, 128-code-point reset, old credential rejection, session rotation/revocation, invalid payload preserving reset link, replay denial, different-suffix rejection, max-length Google-link password proof, synthetic cancellation and raw reset route denial. All executed assertions and shutdown passed. The 256-unit internal library ceiling is operationally compatible with controlled 128-code-point inputs in these fixtures; library hashing implementation source grep was inconclusive, no hash algorithm change claimed. Logout 503/429 branches tested with synthetic upstream responses. Google provider linking/cancellation in this probe is synthetic, not new live evidence. No application normalization/trimming, custom hash, dependency, schema, production mount or capacity limit changes. Test separation resolved the previous recovery-admission failure without altering production behavior. Temporary formatter workflow removed; final standard CI on exact clean candidate required before integration. Frontend validation parity, hosted proxy/logging, restricted mailbox live path and formal F-01/F-02 review remain open. No WP-0403.**

F02-GOOGLE-RATE-01 v0.1 Option A approved at `cbdc54d0dcc730510758adebeb07190ebd503038` on 2026-12-13 IST. [Exact decision and candidate evidence](../04-planning/PROJECT_STATUS.md#f02-google-rate-01-v01--owner-approval). F-02 verification remains pending; no public activation.


### WP-0402 closure — 2026-12-15 IST

Owner explicitly approved F-01 (private identity scope), F-02 (frontend contract and visual/accessibility parity), and WP-0402 closure on 2026-12-15 IST (08:50:52 UTC) at exact review revision `cd2f47bb922d8695568dcbe2b619193b4c4a1890`. [PR #57 approval](https://github.com/gouthammanigonda/mudra/pull/57#issuecomment-7729137767) and [merge into main](https://github.com/gouthammanigonda/mudra/commit/21abc6892660aba1a0cacb95985001110f52be2c) verified. Exact review CI: [foundation](https://github.com/gouthammanigonda/mudra/actions/runs/49496698978), [frontend](https://github.com/gouthammanigonda/mudra/actions/runs/49496699003), [private image](https://github.com/gouthammanigonda/mudra/actions/runs/49496699048), [preview rehearsal](https://github.com/gouthammanigonda/mudra/actions/runs/49496698982) all passed. Owner-operated private AUTH-T20, controlled rotation and credential readback retained; public log reopen regression passed in isolation. Prior six-screen visual disposition and VoiceOver remain owner-reported at recorded scope. Historical private log gap unrecoverable; no independent SSH, timer-scheduling or full workload proof.

REL-AUTH-01 remains proposed and unapproved. Before public application activation, resolve downstream collector/retention, effective staged proxy and artifact parity, missing hosted Resend application delivery delta, spam placement, manual deletion/retention and COST-01 free-usage disposition, staged rollback and release-path checks. Public listener remains information-only based on last evidence. No credential cleanup, paid provisioning, F-03 waiver, security exception or further feature scope approved. Conditional G3 remains unchanged. WP-0403 configuration foundation is next; reconcile approved CFG-R01–05/CR-003 review and isolated prototype PRs #47–48 against current main before integration, then implement under existing entry requirements. No document feature implementation or entry acceptance claimed.

### F-03 — PDF-VAL-01 conditional approval

Owner-approved PDF-VAL-01 v0.1 at `9a4f58266fb488eedf70f24f5e9a2d9f2e1025b2` (2026-12-16 IST, 11:40:11 UTC). QPDF 12.4.3 is the conditional independent structure candidate, not a sanitizer or production approval. F-03, STOR-03/07 and MICRO-03/07 remain binding. [ADR-012](decisions/ADR-006-016-technology-stack.md#adr-012).
Synthetic ARM/x86 results are verified, representative workloads and production isolation remain pending.
