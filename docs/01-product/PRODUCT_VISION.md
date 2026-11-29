# Mudra — Product Vision

- ID: DOC-006
- Work package: WP-0101
- Revision: v0.2
- Approval: Pending owner approval of consolidated vision
- Execution: In review

## 1. Purpose and identity
Mudra is a HelloSign-inspired document management and electronic signature web application for individuals. It is a full-stack portfolio project with a deliberate emphasis on frontend engineering, not a complete commercial SaaS platform or HelloSign competitor. Core stack: React, Node.js, MySQL. Approved requirements precede UI design; approved UI and architecture precede application implementation.

## 2. Owner-confirmed direction
- Audience: individuals, not business/team workspaces.
- Support both self-signing and requesting signatures from others.
- Support both account-based recipient access and secure invitation-link access.
- Initiator prepares a PDF and assigns signer and viewer recipients.
- Signers receive a link and can fill assigned fields and sign; viewers can only view.
- Admin can view documents and associated logs; exact visibility boundaries remain to be specified.
- Maintain document statuses.
- Provide default themes and a customizable theme to showcase frontend skills.
- Keep the scope limited to this picture; no additional product capabilities unless explicitly approved.

Terminology normalization for review: the owner used “sender” for the recipient who fills fields. This document uses Initiator/Sender for the person creating the request, Signer for the recipient who fills fields, and Viewer for read-only recipients.

## 3. Conceptual workflow
Initiator uploads PDF -> configures recipients and fields -> either self-signs or sends request -> signer accesses via account or restricted link -> fills assigned fields and signs -> viewer accesses read-only document -> document status and activity are recorded -> authorized admin can inspect documents and logs.

This is a conceptual journey, not a finalized ordering or state machine. Viewer activity must not be assumed to block signature completion.

## 4. Frontend showcase
Theming is a first-class product capability, not a cosmetic afterthought. Proposed demonstration: consistent reusable components and design tokens, default theme presets and user-customizable theme values. Exact presets, customization controls, persistence, responsive behavior and accessibility constraints will be defined in feature discovery/design. The PDF editor and recipient experience should receive the greatest frontend engineering attention.

## 5. Scope exclusions
No subscriptions, payments, pricing plans, enterprise SSO, team/workspace management, commercial feature parity, or additional product modules without owner approval. No claim of certified legal compliance. Public demo uses synthetic documents. Necessary supporting engineering (authorization, secure storage, validation, tests and deployment) is not an expansion of product scope.

## 6. Proposed success criteria
- Hosted, polished end-to-end demo covering self-signing, requested signing and read-only viewing.
- Demonstrable document status tracking and authorized admin document/log access.
- Default and custom themes applied consistently across in-scope UI.
- Maintainable, accessible frontend and appropriate backend security, data integrity and verification.
- Clear portfolio documentation and explainable engineering decisions.

## 7. Open decisions for feature discovery and business rules
- Whether admin is a platform-level administrator or the individual document owner; exact access scope.
- Whether viewer access is permitted before completion, after completion, or both.
- Supported field types, editor interactions, recipient ordering, document status transitions, account/link identity rules and final PDF behavior.
- Theme presets, editable tokens, persistence and whether guest signing screens inherit customization.
- Exact screen inventory, acceptance criteria and technical architecture.

No unresolved implementation detail is authorized by this draft. WP-0102 follows owner approval of this revision.
