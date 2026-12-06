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
