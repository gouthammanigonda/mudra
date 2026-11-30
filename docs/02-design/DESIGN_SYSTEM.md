# Mudra — Design System & Visual Identity

- ID: DOC-012
- Work package: WP-0203
- Revision: v0.1
- Approval: Proposed — visual direction review pending
- Execution: In progress
- Accountable role: Product owner
- Updated: 2026-12-01 (IST)
- Canonical location: docs/02-design/DESIGN_SYSTEM.md
- Governing: [DOC-011 Wireframes v0.13](WIREFRAMES.md), [DOC-010 User Flows](USER_FLOWS_AND_SITEMAP.md), [DOC-008 Business Rules](../01-product/BUSINESS_RULES.md#req-023), [DOC-009 PRD](../01-product/PRD.md), approved.

## Objective
Establish distinctive, contemporary, portfolio-quality visual identity, not a generic Ant Design template or visual clone of HelloSign. Preserve approved wireframe structure and permissions. Use Ant Design under a reusable Mudra component layer. No implementation before G2/G3. No final palette, font or logo approved yet.

## Review sequence
1. Visual identity and art direction: compare concepts on the same approved dashboard/auth/editor layouts; select brand personality, wordmark/mark direction and illustration language.
2. Color system and five built-in presets: Light, Dark and three distinct additional palettes; define semantic roles and recipient-color/ink isolation.
3. Typography and layout foundations: licensed UI and signature fonts, scale/weights, spacing, density, radius, shadow, breakpoints, minimum field and touch targets.
4. Token architecture and bounded Theme Studio controls: primitive/semantic/component mappings, editable keys and numeric ranges, derived states, isolation and validation.
5. Reusable component inventory: variants, sizes, focus, loading/error/empty states, document controls and developer showcase references.
6. Accessibility and consolidated design-system review: actual contrast pair matrix, relevant WCAG 2.2 AA checks and evidence; editable Figma library references, visual consistency and responsive examples. Final owner approval before WP-0204.

## Batch 01 — Visual identity exploration (proposed)
Three original concept directions; colors illustrative starting points only, not approved theme presets or tested semantic palettes. Same asymmetric action-required dashboard, split-screen authentication and three-region PDF editor across comparisons.

### A — Ink & Paper
Editorial precision: warm ivory #F7F5EF, ink #182522, deep jade #176B52, muted stone #DADFD8. Strong typographic hierarchy, restrained borders, crisp document-like surfaces, asymmetric whitespace. Wordmark with folded-paper/signature-stroke symbol. Illustration: layered paper and flowing ink path, abstract rather than stock art. Risk: overly quiet presentation; ensure clear interactive hierarchy.

### B — Signal
Modern technical workspace: cool near-white #F4F6FB, midnight #172135, electric indigo #5148D6, cool pale blue #DFE5F5. Precise grids, sharp contrasts, compact controls, subtle layered translucent illustration only on public surfaces. Mark: interlocking geometric strokes suggesting handoff and completion. Risk: familiar SaaS aesthetic; avoid excessive glow, gradients, dashboard clutter.

### C — Imprint
Contemporary craft: soft sand #FAF4ED, charcoal #28211F, deep terracotta #A34630, muted rose #EAD6CC. Expressive editorial headings, rounded restrained surfaces, stamp-inspired abstract mark, paper-cut or relief illustration. Risk: warmth can reduce perceived precision if overdecorated; keep workflow surfaces restrained.

Recommendation: A for recognizable document-native identity, clear visual hierarchy and comfortable editor chrome; B for stronger engineering/workspace feel; C for expressive brand identity. Select one visual language, not five unrelated products. All five presets will retain shared layout/component geometry and visual grammar. Brand marks, fonts, exact colors and art assets require later review. No legal or certification symbolism/claims. No copied logos or real customer documents.

## Non-negotiable design constraints
Five immutable built-ins incl Light/Dark; System preference not sixth. Guest/public Light. Three saved custom themes/account. Theme Studio isolated, explicit Save/Save & Apply, bounded opaque six-digit hex and curated typography/density/shadows, no arbitrary CSS/fonts or per-component overrides. Relevant contrast checks normal text 4.5:1, large text 3:1, relevant non-text 3:1 with exceptions; labels/icons and visible focus. No certification claim. Original PDF, field geometry, recipient identity semantics and signature ink independent of app theme. Preserve all 65 wireframe decisions. Final tokens and Figma artifacts not yet created.

## Review and exit
Owner selects creative direction first; subsequent batches define exact design specifications, verify relevant pairs and component states, record Figma references and obtain consolidated approval. High-fidelity screen creation belongs to WP-0204; connected prototype WP-0205. Storybook/tooling, schema, persistence and rendering implementation remain System Design decisions.
