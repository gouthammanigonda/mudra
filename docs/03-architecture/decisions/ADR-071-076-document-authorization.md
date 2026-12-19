# Document authorization decisions

[Design system](../../../design-reference/design-system.html) · [Screens](../../../design-reference/index.html)

Owner approved AUTHZ-01–06 without changes for exact [DOC-022 v0.1](../security/DOCUMENT_AUTHORIZATION.md) at `b1858ecb0a02758e824cfc5e42befa584c2559da`, 2026-12-02 IST. Conditional transport and timing choices remain subject to verification.

<a id="adr-071"></a>
## ADR-071 — AUTHZ-01

Revision v0.1; Approved; owner; 2026-12-02 IST. Decision: Explicit owner, account-recipient and guest contexts. Alternatives and rationale: DOC-022 AUTHZ-01; implementation, compatibility and security tests pending. Supersession: none.

<a id="adr-072"></a>
## ADR-072 — AUTHZ-02

Revision v0.1; Approved; owner; 2026-12-02 IST. Decision: Role, lifecycle and scoped response projections. Alternatives and rationale: DOC-022 AUTHZ-02; implementation, compatibility and security tests pending. Supersession: none.

<a id="adr-073"></a>
## ADR-073 — AUTHZ-03

Revision v0.1; Approved; owner; 2026-12-02 IST. Decision: Opaque 256-bit invitations, digests and separate guest sessions. Alternatives and rationale: DOC-022 AUTHZ-03; implementation, compatibility and security tests pending. Supersession: none.

<a id="adr-074"></a>
## ADR-074 — AUTHZ-04

Revision v0.1; Approved; owner; 2026-12-02 IST. Decision: Expiry, replacement, revocation and final grants. Alternatives and rationale: DOC-022 AUTHZ-04; implementation, compatibility and security tests pending. Supersession: none.

<a id="adr-075"></a>
## ADR-075 — AUTHZ-05

Revision v0.1; Approved; owner; 2026-12-02 IST. Decision: Guest activity and access-context contracts. Alternatives and rationale: DOC-022 AUTHZ-05; implementation, compatibility and security tests pending. Supersession: none.

<a id="adr-076"></a>
## ADR-076 — AUTHZ-06

Revision v0.1; Approved; owner; 2026-12-02 IST. Decision: Mandatory authorization verification. Alternatives and rationale: DOC-022 AUTHZ-06; implementation, compatibility and security tests pending. Supersession: none.

<!-- mudra-graph
[
  {
    "id": "ADR-071",
    "type": "decision",
    "title": "Explicit owner, account-recipient and guest contexts",
    "anchor": "adr-071",
    "edges": [
      {
        "to": "DOC-022",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-072",
    "type": "decision",
    "title": "Role, lifecycle and scoped response projections",
    "anchor": "adr-072",
    "edges": [
      {
        "to": "DOC-022",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-073",
    "type": "decision",
    "title": "Opaque 256-bit invitations, digests and separate guest sessions",
    "anchor": "adr-073",
    "edges": [
      {
        "to": "DOC-022",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-074",
    "type": "decision",
    "title": "Expiry, replacement, revocation and final grants",
    "anchor": "adr-074",
    "edges": [
      {
        "to": "DOC-022",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-075",
    "type": "decision",
    "title": "Guest activity and access-context contracts",
    "anchor": "adr-075",
    "edges": [
      {
        "to": "DOC-022",
        "type": "relates_to"
      }
    ]
  },
  {
    "id": "ADR-076",
    "type": "decision",
    "title": "Mandatory authorization verification",
    "anchor": "adr-076",
    "edges": [
      {
        "to": "DOC-022",
        "type": "relates_to"
      }
    ]
  }
]
-->

## DEL v0.1 — partial supersession of ADR-071/072/075

Owner approved the account-deletion and account-bound recipient authorization direction in conversation, 2026-12-16 IST (2026-12-15 19:25:13 UTC). This approves product direction, not an exact technical contract revision, implementation acceptance or deployment. Decision direction: replace email-only persistent account-recipient authorization with verified account-ID binding; preserve independent guest grants. Reject blocking account deletion as a substitute for access isolation and reject separate signing origin for this scope. Rationale: reassigned email may identify a different person; a new account must not inherit retained documents. Trade-off: binding state and safe deletion/activation coordination are needed; historical reassociation deferred. ADR-073/074 guest link rules and all role/lifecycle restrictions remain. Exact schema and API candidate pending review; no runtime acceptance.
