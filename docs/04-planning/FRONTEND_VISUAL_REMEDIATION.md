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

## Restart review from UI-001 — owner direction, 2026-12-16 IST

Re-review all 36 component families and all 26 screens for both functionality and visual fidelity, starting with shared primitives and auth. Preserve existing accepted identity release and functional code; repair defects rather than discard it. Prior 16 Dashboard measurements match at 1440/390, but unmasked noticeable pixel differences remain 138096/1660320 and 90357/590460; no visual acceptance. UI-001 source audit found misplaced password reveal CSS nesting, missing submit arrow, label/field spacing and mobile breakpoint differences. Candidate fixes shared password positioning, auth layout and trailing action icons, retains required semantics and safe API handling, adds six-width UI-001 reference comparison and pending duplicate-submit regression. No live provider changes or repeated hosted acceptance in this batch. Develop advanced to 8c95b93f1241148cbb5b104143dd3c6926810d4a; document domain still contains upload quota only, no verified upload endpoints. Existing API-before-merge remains. Continue review UI-002–005, then remaining screens in sequence while integrating actual available backend operations.


## UI-001 correction after browser readback — 2026-12-16 IST

Owner authorized continued careful implementation. Exact prior head `3cf8facabb632e6164ec434dc4d1b45c74a80452` isolated [preflight](https://github.com/gouthammanigonda/mudra/actions/runs/49750813223) passed the formatted engineering checks (238 Vitest tests) and Storybook, but six sign-in visual comparisons failed. At 320/390px, the main top padding was 16px rather than the reference 20px. At all six widths the prototype computed password eye width stretched to the form width (288–400px) despite its explicit 44px rule, overlapping the input's pointer region. Preserve the declared 44px accessible control, record the unmodified reference measurement and test that the input remains independently clickable and the toggle works. Added 20px icon dimension comparisons. No reference modification or claim that this difference is visually accepted; all pixel differences remain visible. Adopts six exact formatter outputs from the prior isolated run, corrects mobile padding and adds approved UI-005 placeholder text. Prior standard engineering run failed formatting, standard frontend failed the six comparisons. Fresh checks and screenshot review required. No production route, API contract, schema, dependency, main/develop or release change. UI-002–005 remain under review; document API integration remains dependent on verified backend endpoints.


## UI-002–005 recovery review candidate — 2026-12-16 IST

Exact prior head `9b0ddc8ef411f28fa5eab16bdd1dc0b9119360ab` passed isolated preflight [49756484510](https://github.com/gouthammanigonda/mudra/actions/runs/49756484510) and full frontend browser suite [49756496681](https://github.com/gouthammanigonda/mudra/actions/runs/49756496681) (314 passed); private staging and auth rehearsal passed. Standard engineering failed only Prettier in sign-in visual spec. All six sign-in comparisons passed with declared 44px toggle exception recorded; noticeable raw pixel deltas remain (205973/1440000 desktop, 88339/329160 at 390px). No visual acceptance. Adopt exact CI formatter output before new edits. UI-003 mail icon enlarged to canonical 48px and status actions sized to reference; do not reproduce prototype-only verified-account navigation or unconfirmed sent claims. UI-004 reference description/back arrow restored, stale acknowledgement/error cleared on new email input. UI-002 story empty result no longer adds visible spacing. UI-005 placeholders retained. Add Storybook-only injected recovery actions (production defaults unchanged), explicit confirmation, expired/reset invalid link, generic request, rate limit, validation and responsive/axe regression. Add 24 screenshot comparisons (UI-002–005 at six widths) and shared geometry measurements; screenshot pair only, no claim of pixel-level acceptance. Existing auth contracts, canonical HTML, release and API-before-merge remain unchanged. Fresh isolated and normal CI required; no hosted execution or new API/dependency.


## UI-006–009 owner workspace review candidate — 2026-12-16 IST

Prior exact head `b72d47f68edcdf51dfe3957b7140af9191f155d1` passed [full frontend browser suite](https://github.com/gouthammanigonda/mudra/actions/runs/49763463563) (348 tests), [isolated formatted preflight](https://github.com/gouthammanigonda/mudra/actions/runs/49763452350) (238 unit tests, 53 targeted browser tests including all UI-001–005 measurements), private image and auth rehearsal. Standard engineering failed three Prettier files only; exact formatter output adopted. No screenshot acceptance yet. UI-006 workspace gutters restored at 1024–1279px. UI-007 terminal received rows suppress nonpermitted timestamp, PDF metadata and action even if supplied to presentation; this is defense in depth, not authorization. Storybook All+Archived fixture keeps received rows visible per DOC-011. Existing filters/pagination retained; regression expanded. UI-008 canonical 1.12/.88 desktop split, 24px gap/padding, shadow, progress surface, original file list and back label; retain tablet single-column until actual PDF reflow verified. UI-009 heading, active settings tab, panel spacing/mobile padding and approved password helper copy; actual profile API and password/session logic unchanged. UI-007/008 six-width screenshot pairs and geometry checks added. UI-009 screenshot comparison and real route integration still open. Develop now `e85ac7438df2dae3136d2ce86569ec5203d8c4c7` via PR #106: contract-only static WP-0403 mocks, not real HTTP document functionality. Do not claim mock responses are server persistence or merge readiness; subsequent frontend mock integration must follow approved v0.2 execution plan. No canonical HTML/API/schema/dependency/release or permanent branch changes. Fresh CI pending.
