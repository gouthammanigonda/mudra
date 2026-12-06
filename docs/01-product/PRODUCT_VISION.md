# Mudra — Product Vision

> **Canonical visual references (owner direction, 2026-12-01 IST):** [Design system HTML](../../design-reference/design-system.html) · [All 26 screens — revision 02](../../design-reference/index.html). These two Git-tracked HTML files are the sole current visual source of truth. Approved requirements, business rules, permissions and screen/flow specifications still govern behavior; prototypes do not override them. Historical design-tool artifacts and source-archive copies are not alternative authorities.

- ID: DOC-006
- Work package: WP-0101
- Revision: v0.3
- Approval: Approved — product owner, exact revision v0.3, 2026-11-29 (conversation UTC)
- Execution: Done

## 1. Purpose and identity
Mudra is a HelloSign-inspired document management and electronic signature web application for individuals. It is a full-stack portfolio project with a deliberate emphasis on frontend engineering, not a complete commercial SaaS platform or HelloSign competitor. Core stack: React, Node.js, MySQL. Approved requirements precede UI design; approved UI and architecture precede application implementation.

## 2. Owner-confirmed direction
- Audience: individuals, not business/team workspaces.
- Support both self-signing and requesting signatures from others.
- Support both account-based recipient access and secure invitation-link access.
- Initiator prepares a PDF and assigns signer and viewer recipients.
- Signers receive a link and can fill assigned fields and sign; viewers can only view.
- Document owners can manage their own documents, view statuses and associated activity logs. There is no separate platform administrator or cross-user document oversight.
- Maintain document statuses.
- Provide default themes and a customizable theme to showcase frontend skills.
- Keep the scope limited to this picture; no additional product capabilities unless explicitly approved.

Terminology normalization for review: the owner used “sender” for the recipient who fills fields. This document uses Initiator/Sender for the person creating the request, Signer for the recipient who fills fields, and Viewer for read-only recipients.

## 3. Conceptual workflow
Ownership is document-specific; a registered user may own one document and be a signer or viewer of another. Signers and viewers retain only the recipient access assigned to them; ownership does not grant management access to other users' documents.

Initiator uploads PDF -> configures recipients and fields -> either self-signs or sends request -> signer accesses via account or restricted link -> fills assigned fields and signs -> viewer accesses read-only document -> document status and activity are recorded -> the document owner can inspect their own documents and logs.

This is a conceptual journey, not a finalized ordering or state machine. Viewer activity must not be assumed to block signature completion.

## 4. Frontend showcase
Theming is a first-class product capability, not a cosmetic afterthought. Proposed demonstration: consistent reusable components and design tokens, default theme presets and user-customizable theme values. Exact presets, customization controls, persistence, responsive behavior and accessibility constraints will be defined in feature discovery/design. The PDF editor and recipient experience should receive the greatest frontend engineering attention.

## 5. Scope exclusions
No separate platform admin portal, cross-user administrative document access, subscriptions, payments, pricing plans, enterprise SSO, team/workspace management, commercial feature parity, or additional product modules without owner approval. No claim of certified legal compliance. Public demo uses synthetic documents. Necessary supporting engineering (authorization, secure storage, validation, tests and deployment) is not an expansion of product scope.

## 6. Proposed success criteria
- Hosted, polished end-to-end demo covering self-signing, requested signing and read-only viewing.
- Demonstrable document status tracking and document-owner-only management and log access.
- Default and custom themes applied consistently across in-scope UI.
- Maintainable, accessible frontend and appropriate backend security, data integrity and verification.
- Clear portfolio documentation and explainable engineering decisions.

## 7. Open decisions for feature discovery and business rules
- Detailed per-document authorization rules for owners, signers and viewers, including owner management actions and recipient access boundaries. The owner-only model is confirmed; no separate platform admin.
- Whether viewer access is permitted before completion, after completion, or both.
- Supported field types, editor interactions, recipient ordering, document status transitions, account/link identity rules and final PDF behavior.
- Theme presets, editable tokens, persistence and whether guest signing screens inherit customization.
- Exact screen inventory, acceptance criteria and technical architecture.

No unresolved implementation detail is authorized by this draft. WP-0102 follows owner approval of this revision.

<!-- mudra-graph
[
  {
    "id": "DOC-006",
    "type": "document",
    "title": "Product Vision",
    "edges": [
      {
        "to": "DOC-007",
        "type": "relates_to"
      }
    ]
  }
]
-->
