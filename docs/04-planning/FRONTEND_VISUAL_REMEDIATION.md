# Frontend visual remediation — open implementation evidence

2026-12-16 IST · Draft review evidence, not a new gate or approved design revision.

The owner rejected visual fidelity after comparing the implementation to the canonical HTML. Functional test passes and initial 26-screen coverage do not prove visual acceptance. Owner clarified 2026-12-16 13:24 IST: visual fidelity and functional implementation are parallel priorities; do not suspend either track. Continue functional integration as approved backend endpoints become available while correcting visual discrepancies. Both tracks must pass their respective acceptance criteria before merge/release. Preserve existing behavior, tokens, approved references, main/release and API-before-merge policy.

Authority: design-reference/design-system.html (CMP-01–36), design-reference/index.html (UI-001–026), DOC-011 v0.12, DOC-012 v0.21, DOC-014 v0.2. Reference baseline main 5526fe0429cf6bda7dd21c65b2c14819b99d2297. No design amendment.

## Required review method

- Render matching fixtures, themes, density, fonts and viewport. Exclude only reference review chrome and test-only instrumentation.
- Capture reference, implementation and pixel difference; compare actual positions, padding, gaps, dimensions, typography, color, radius, borders, control order and alignment. Raw pixel difference is diagnostic, not a pass threshold. Explicitly document unavoidable content/accessibility differences.
- Fix shared components before screen-specific styling. Do not copy prototype scripts/markup into production or change the canonical HTML.
- Review 320,390,768,1024,1280,1440 CSS px, applicable themes/densities and states; also 200% zoom/text, keyboard and physical-device accessibility. Any actual necessary design deviation requires owner review.
- Do not label a screen visually complete until comparison evidence and owner review support it. Functional/axe checks alone are insufficient.

## First correction

UI-006 and workspace shell: source discrepancies include header 24 vs 32px horizontal padding, centered vs top-aligned heading action, missing 8px title/description gap, 24 vs 28px heading spacing, 12 vs 16px summary gap, 20 vs 24px card padding, canvas vs surface small tiles, missing action emphasis/radius/min-height and absolute illustration, missing secondary tile action, recent panel 20 vs 24px, row/grid and file icon differences. Correction candidate adjusts these and adds an actual screenshot/geometry comparison at 1440 and 390px. First CI failed at TypeScript typecheck in the new measurement test (overly narrow inferred string-literal types); browser screenshots and geometry comparisons did not execute. Repair candidate widens the measurement record type without changing assertions and adopts the five exact CI formatter outputs. Preparation stepper 30 vs 26px identified but not fixed.

| Batch | Scope | Status |
|---|---|---|
| V-01 | Shared shell, typography, buttons, inputs, spacing, cards, lists and UI-006 | First correction pending verification |
| V-02 | UI-007–009 and identity UI-001–005 regression | Open |
| V-03 | UI-010–015 preparation header, editor, review and confirmation | Open |
| V-04 | UI-016–021 and UI-025 recipient experience | Open |
| V-05 | UI-022–024, UI-026 and full component family state coverage | Open |
| V-06 | All-screen responsive/theme matrix, visual and accessibility owner review | Open |

This is a remediation sequence within existing work packages, not a new product gate or roadmap change. No merge or public deployment.
