# Mudra — Design System & Visual Identity

- ID: DOC-012
- Work package: WP-0203
- Revision: v0.2
- Approval: Proposed — Batch 01 owner selections recorded; formal approval pending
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

## Batch 01 — Visual identity (owner selections recorded; approval pending)

### Historical concept exploration (v0.1; C selected)
Three original concept directions; colors illustrative starting points only, not approved theme presets or tested semantic palettes. Same asymmetric action-required dashboard, split-screen authentication and three-region PDF editor across comparisons.

### A — Ink & Paper
Editorial precision: warm ivory #F7F5EF, ink #182522, deep jade #176B52, muted stone #DADFD8. Strong typographic hierarchy, restrained borders, crisp document-like surfaces, asymmetric whitespace. Wordmark with folded-paper/signature-stroke symbol. Illustration: layered paper and flowing ink path, abstract rather than stock art. Risk: overly quiet presentation; ensure clear interactive hierarchy.

### B — Signal
Modern technical workspace: cool near-white #F4F6FB, midnight #172135, electric indigo #5148D6, cool pale blue #DFE5F5. Precise grids, sharp contrasts, compact controls, subtle layered translucent illustration only on public surfaces. Mark: interlocking geometric strokes suggesting handoff and completion. Risk: familiar SaaS aesthetic; avoid excessive glow, gradients, dashboard clutter.

### C — Imprint
Contemporary craft: soft sand #FAF4ED, charcoal #28211F, deep terracotta #A34630, muted rose #EAD6CC. Expressive editorial headings, rounded restrained surfaces, stamp-inspired abstract mark, paper-cut or relief illustration. Risk: warmth can reduce perceived precision if overdecorated; keep workflow surfaces restrained.

Historical recommendation (superseded by owner selection): A for recognizable document-native identity, clear visual hierarchy and comfortable editor chrome; B for stronger engineering/workspace feel; C for expressive brand identity. Select one visual language, not five unrelated products. All five presets will retain shared layout/component geometry and visual grammar. Brand marks, fonts, exact colors and art assets require later review. No legal or certification symbolism/claims. No copied logos or real customer documents.

## Batch 01 — Selected direction and proposed art-direction guardrails

Owner selections received 2026-12-01 IST (2026-11-30 UTC), against v0.1. Formal Batch 01 approval pending.

| Decision | Selected behavior |
|---|---|
| Primary creative direction | C — Imprint |
| Brand personality | Bold, expressive and modern |
| Logo exploration | Custom wordmark and abstract document/signature symbol |
| Illustration direction | Product-specific abstract illustrations |

Additional owner requirement (verbatim): "As I said i want the designs trendy, new age, gen-z styled". This extends the previously approved distinctive contemporary portfolio-quality Figma direction across all screens.

### Interpretation for formal approval
Imprint is a modern expressive identity, not a vintage stationery aesthetic. Proposed visual principles: oversized editorial display typography with clean functional UI text; confident color blocking and high-contrast accent moments; asymmetric compositions consistent with approved layouts; expressive abstract paper, signature-stroke and personal-imprint motifs; restrained tactile texture on illustration surfaces only; purposeful micro-interactions with reduced-motion alternatives. Avoid generic SaaS templates, generic stock art, excessive glass/gradient effects, decoration that obscures controls, illegible type, and trend-driven changes to navigation or business behavior.

Expression varies by context: strong on authentication/brand illustrations and selected dashboard moments; balanced on management and theme studio; restrained and precise in preparation, signing and viewing workspaces. Preserve approved header/account placement, Dashboard label, asymmetric four-card structure, all 65 wireframe decisions, accessible controls, and document geometry. Five themes share the same visual grammar. No final palette, typography, logo artwork, animation timing or Figma asset is selected here. Concept C colors remain provisional; exact palette and theme decisions follow in Batch 02. No application code or new dependencies authorized.

## Non-negotiable design constraints
Five immutable built-ins incl Light/Dark; System preference not sixth. Guest/public Light. Three saved custom themes/account. Theme Studio isolated, explicit Save/Save & Apply, bounded opaque six-digit hex and curated typography/density/shadows, no arbitrary CSS/fonts or per-component overrides. Relevant contrast checks normal text 4.5:1, large text 3:1, relevant non-text 3:1 with exceptions; labels/icons and visible focus. No certification claim. Original PDF, field geometry, recipient identity semantics and signature ink independent of app theme. Preserve all 65 wireframe decisions. Final tokens and Figma artifacts not yet created.

## Review and exit
Owner has selected creative direction; formal Batch 01 approval precedes Batch 02; subsequent batches define exact design specifications, verify relevant pairs and component states, record Figma references and obtain consolidated approval. High-fidelity screen creation belongs to WP-0204; connected prototype WP-0205. Storybook/tooling, schema, persistence and rendering implementation remain System Design decisions.
