# Identity security decisions

[Design system](../../../design-reference/design-system.html) · [Screens](../../../design-reference/index.html)

Owner approved SEC-01–06 without changes for exact [DOC-021 v0.1](../security/IDENTITY_AND_SESSIONS.md) at `1db7c16d950a6eedd642dbe3756ddde127d58b61`, 2026-12-02 IST. Library capabilities and provisional settings remain subject to verification.

<a id="adr-065"></a>
## ADR-065 — SEC-01

Revision v0.1; Approved; owner; 2026-12-02 IST. Decision: Better Auth and safe account linking. Options: approved approach versus custom or less restrictive mechanisms described in DOC-021. Rationale and consequences: DOC-021 SEC-01; actual configuration and tests pending. Supersession: none.

<a id="adr-066"></a>
## ADR-066 — SEC-02

Revision v0.1; Approved; owner; 2026-12-02 IST. Decision: Verification and recovery with revocation. Options: approved approach versus custom or less restrictive mechanisms described in DOC-021. Rationale and consequences: DOC-021 SEC-02; actual configuration and tests pending. Supersession: none.

<a id="adr-067"></a>
## ADR-067 — SEC-03

Revision v0.1; Approved; owner; 2026-12-02 IST. Decision: Opaque cookie sessions and provisional lifetimes. Options: approved approach versus custom or less restrictive mechanisms described in DOC-021. Rationale and consequences: DOC-021 SEC-03; actual configuration and tests pending. Supersession: none.

<a id="adr-068"></a>
## ADR-068 — SEC-04

Revision v0.1; Approved; owner; 2026-12-02 IST. Decision: Same-origin CSRF and browser protection. Options: approved approach versus custom or less restrictive mechanisms described in DOC-021. Rationale and consequences: DOC-021 SEC-04; actual configuration and tests pending. Supersession: none.

<a id="adr-069"></a>
## ADR-069 — SEC-05

Revision v0.1; Approved; owner; 2026-12-02 IST. Decision: Provisional abuse limits and secret management. Options: approved approach versus custom or less restrictive mechanisms described in DOC-021. Rationale and consequences: DOC-021 SEC-05; actual configuration and tests pending. Supersession: none.

<a id="adr-070"></a>
## ADR-070 — SEC-06

Revision v0.1; Approved; owner; 2026-12-02 IST. Decision: Mandatory security verification. Options: approved approach versus custom or less restrictive mechanisms described in DOC-021. Rationale and consequences: DOC-021 SEC-06; actual configuration and tests pending. Supersession: none.

<!-- mudra-graph
[
  {
    "id": "ADR-065",
    "type": "decision",
    "title": "Better Auth and safe account linking",
    "anchor": "adr-065",
    "edges": [
      {
        "to": "DOC-021",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-066",
    "type": "decision",
    "title": "Verification and recovery with revocation",
    "anchor": "adr-066",
    "edges": [
      {
        "to": "DOC-021",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-067",
    "type": "decision",
    "title": "Opaque cookie sessions and provisional lifetimes",
    "anchor": "adr-067",
    "edges": [
      {
        "to": "DOC-021",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-068",
    "type": "decision",
    "title": "Same-origin CSRF and browser protection",
    "anchor": "adr-068",
    "edges": [
      {
        "to": "DOC-021",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-069",
    "type": "decision",
    "title": "Provisional abuse limits and secret management",
    "anchor": "adr-069",
    "edges": [
      {
        "to": "DOC-021",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-070",
    "type": "decision",
    "title": "Mandatory security verification",
    "anchor": "adr-070",
    "edges": [
      {
        "to": "DOC-021",
        "type": "relates_to"
      }
    ]
  }
]
-->


## CR-002 — owner-approved recovery gate amendment
CR-002 v0.1 RCV-01–03 approved by product owner (2026-12-07 IST, 2026-12-06 21:32:51 UTC, explicit go-ahead following review), proposal commit 485e60403e60aca77370abf281d77422d57d6ae0; implementation and F-01/F-02 acceptance remain pending.
See [approved CR-002](../../04-planning/PROJECT_STATUS.md#cr-002) for exact contract. The baseline now includes 28 application tables plus four library tables; 46 Mudra REST operations unchanged. Library-owned hashing, token validation and sessions remain; controlled latest-only digest gate, atomic single-use claim, fail-closed ambiguous results, fixed same-origin confirmation and no raw-token logging. No new public payload contract or UI change approved. Historical counts and approvals remain historical. Verify issuance/consumption ordering, expiry, replay, account isolation, delivery, revocation and raw-route bypass before enabling recovery.

ADR-066 amendment: RCV-01–03 approved; original v0.1 decision retained and strengthened, not superseded by a different authentication library.

## Approved recovery HTTP contract v0.1 — 2026-12-07 IST
Recovery HTTP contract v0.1 HTTP-REC-01–04 explicitly approved by product owner 2026-12-07 IST (2026-12-06 23:11:48 UTC), against proposal commit `f193340cf48f8f0c681f237698dc068122998d7e`. [Exact approved contract](../../04-planning/PROJECT_STATUS.md#recovery-http-contract-v01--f-02-review-approved). Four controlled /api/auth recovery/verification operations separate from unchanged 46 /api/v1 operations; token-only fragment, explicit POST confirmation, authenticated verification resend with session-bound CSRF, public bootstrap header and generic responses. No raw library bypass. No schema, scope, visual or paid provider change. Implementation and acceptance pending; F-01/F-02 remain binding.
ADR-066 and ADR-068 implementation contract amendment; controlled named routes replace direct library token access, without changing library hashing or session ownership. Prior versions remain historical.

## Approved core authentication HTTP contract v0.1 — 2026-12-07 IST
Core authentication HTTP contract v0.1 CORE-01–03 explicitly approved by product owner 2026-12-07 IST (2026-12-07 17:03:27 UTC), against proposal commit `50e7f00034914775a86caa219616723dcdf58da6`. [Exact approved contract](../../04-planning/PROJECT_STATUS.md#core-authentication-http-contract-v01--f-02-review-approved). Four controlled core operations, standard safe envelopes, session-bound CSRF bootstrap on existing session read and independent logout; Option A immediate registration/session with narrowly accepted residual duplicate-signup enumeration risk and provisional durable quotas. This exception is limited to signup; generic password recovery and login protections remain mandatory. Four recovery operations and 46 domain operations unchanged. Implementation/acceptance pending; F-01/F-02 remain binding.
ADR-067/068 implementation contract amendment; separate sessions, same-origin bootstrap and logout. No change to Better Auth session ownership.

## ADR-067 amendment — SA-01–03 (v0.2)

Owner explicitly approved DOC-021 v0.2 SA-01–03 on 2026-12-08 IST (07:55:16 UTC, conversation). SA-01: explicit allowlist of qualifying session activities. SA-02: only admitted, authenticated verification resend extends inactivity in the current identity routes. SA-03: passive requests, rejected requests and background work never extend inactivity. No change to seven-day absolute or 24-hour inactivity limits, independent sessions, payloads, schema or UI. See [DOC-021 v0.2](../security/IDENTITY_AND_SESSIONS.md#sa-01-03). The explicit route allowlist replaces blanket refresh; clock updates follow successful admission, not every authentication check. Original decision and graph ID retained. Verification pending.

## Approved sensitive-operation contract v0.1 — RA-01–04

Owner explicitly approved sensitive-operation contract v0.1 RA-01–04 exactly as proposed at `0434546832077d89a132dccd9013ceb0f091b998`, 2026-12-08 IST (08:56:34 UTC, conversation). Current-password proof for this operation, strict verified credential-account POST, rotation/revocation, shared per-user credential guard, safe errors and provisional durable limits. No Google linking approval, new UI, schema, dependency or paid resource. Implementation/acceptance pending; F-01/F-02 remain binding. [Exact approved contract](../../04-planning/PROJECT_STATUS.md#reauth-http-v01).

## Approved RT-01 reset-link invalidation v0.1

Owner explicitly approved RT-01 reset-link invalidation v0.1 exactly as proposed at `5a7ddd47a143a4b7ce96515da320ee4c35e4526b`, 2026-12-08 IST (14:52:39 UTC, conversation). Successful authenticated password change atomically consumes outstanding RESET_PASSWORD gate on same pinned credential transaction. Failed change or rollback preserves gate; unrelated accounts, verification purpose and guest grants unaffected; fresh reset remains possible. No schema/UI change; F-01/F-02 acceptance pending. [Exact approved amendment](../../04-planning/PROJECT_STATUS.md#identity-reset-link-amendment).

## Approved Google authentication contract v0.1 — GA-01–05

Owner explicitly approved Google authentication contract v0.1 GA-01–05 exactly as proposed at `f4f5e12e76c5983360074a786ea0821225c7cfdc`, 2026-12-08 IST (18:17:37 UTC, conversation). Guarded server authorization-code flow, independent verified claims, authoritative mailbox classification and restricted verification, controlled Google start/callback, minimal provider data, no implicit linking; explicit linking remains disabled until separately reviewed. Sequential execution through WP-0403 within approved scope, mandatory verification at each checkpoint; no public mount before acceptance, paid provisioning, new UI/schema/dependency or waiver of F-01/F-02/F-03. Implementation and verification pending. [Exact approved contract](../../04-planning/PROJECT_STATUS.md#google-auth-contract-v01).

Owner approval — 2026-12-10 IST (2026-12-09 20:10:14 UTC). The product owner explicitly approved F-02 resolution v0.1 at `219803d8a9ef333512a8b2756a1bff28c1b00203`: F02-A02-P1 Option A, conditional on pinned Better Auth compatibility verification, and F02-A03-P1 safe unexpected logout error mapping. Preserve 12–128 Unicode code points for new credentials and 1–128 for current proof; no application normalization/trimming, no custom hash, no schema/dependency or raw route change. The conditional candidate uses shared Zod schemas and a library-internal 256 UTF-16 unit ceiling; not accepted until real pinned library/MySQL end-to-end and standard CI pass. Unexpected upstream logout errors after valid admission map to 503 TEMPORARY_UNAVAILABLE, except recognized 429; no cookie or claim of revocation. Public auth mount and F-01/F-02 acceptance remain gated. [Approved decision and evidence](../../04-planning/PROJECT_STATUS.md#f02-resolution-v01).
