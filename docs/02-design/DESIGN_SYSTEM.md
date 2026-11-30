# Mudra — Design System & Visual Identity

- ID: DOC-012
- Work package: WP-0203
- Revision: v0.4
- Approval: Proposed — Batch 01 approved; Batch 02 owner selections recorded; formal approval pending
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

## Batch 01 — Visual identity (approved)

### Historical concept exploration (v0.1; C selected)
Three original concept directions; colors illustrative starting points only, not approved theme presets or tested semantic palettes. Same asymmetric action-required dashboard, split-screen authentication and three-region PDF editor across comparisons.

### A — Ink & Paper
Editorial precision: warm ivory #F7F5EF, ink #182522, deep jade #176B52, muted stone #DADFD8. Strong typographic hierarchy, restrained borders, crisp document-like surfaces, asymmetric whitespace. Wordmark with folded-paper/signature-stroke symbol. Illustration: layered paper and flowing ink path, abstract rather than stock art. Risk: overly quiet presentation; ensure clear interactive hierarchy.

### B — Signal
Modern technical workspace: cool near-white #F4F6FB, midnight #172135, electric indigo #5148D6, cool pale blue #DFE5F5. Precise grids, sharp contrasts, compact controls, subtle layered translucent illustration only on public surfaces. Mark: interlocking geometric strokes suggesting handoff and completion. Risk: familiar SaaS aesthetic; avoid excessive glow, gradients, dashboard clutter.

### C — Imprint
Contemporary craft: soft sand #FAF4ED, charcoal #28211F, deep terracotta #A34630, muted rose #EAD6CC. Expressive editorial headings, rounded restrained surfaces, stamp-inspired abstract mark, paper-cut or relief illustration. Risk: warmth can reduce perceived precision if overdecorated; keep workflow surfaces restrained.

Historical recommendation (superseded by owner selection): A for recognizable document-native identity, clear visual hierarchy and comfortable editor chrome; B for stronger engineering/workspace feel; C for expressive brand identity. Select one visual language, not five unrelated products. All five presets will retain shared layout/component geometry and visual grammar. Brand marks, fonts, exact colors and art assets require later review. No legal or certification symbolism/claims. No copied logos or real customer documents.

### Selected direction and approved art-direction guardrails

Owner selections received 2026-12-01 IST (2026-11-30 UTC), against v0.1. Batch 01 approved by product owner on 2026-12-01 IST (2026-11-30 UTC), exact DOC-012 v0.2, all four selections, Gen-Z styling and art-direction guardrails.

| Decision | Selected behavior |
|---|---|
| Primary creative direction | C — Imprint |
| Brand personality | Bold, expressive and modern |
| Logo exploration | Custom wordmark and abstract document/signature symbol |
| Illustration direction | Product-specific abstract illustrations |

Additional owner requirement (verbatim): "As I said i want the designs trendy, new age, gen-z styled". This extends the previously approved distinctive contemporary portfolio-quality Figma direction across all screens.

### Approved art-direction interpretation
Imprint is a modern expressive identity, not a vintage stationery aesthetic. Proposed visual principles: oversized editorial display typography with clean functional UI text; confident color blocking and high-contrast accent moments; asymmetric compositions consistent with approved layouts; expressive abstract paper, signature-stroke and personal-imprint motifs; restrained tactile texture on illustration surfaces only; purposeful micro-interactions with reduced-motion alternatives. Avoid generic SaaS templates, generic stock art, excessive glass/gradient effects, decoration that obscures controls, illegible type, and trend-driven changes to navigation or business behavior.

Expression varies by context: strong on authentication/brand illustrations and selected dashboard moments; balanced on management and theme studio; restrained and precise in preparation, signing and viewing workspaces. Preserve approved header/account placement, Dashboard label, asymmetric four-card structure, all 65 wireframe decisions, accessible controls, and document geometry. Five themes share the same visual grammar. No final palette, typography, logo artwork, animation timing or Figma asset is selected here. Concept C colors remain provisional; exact palette and theme decisions follow in Batch 02. No application code or new dependencies authorized.

## Batch 02 — Color system and five built-in themes (owner selections recorded; approval pending)

Five immutable presets, one Imprint design language: expressive color blocking and typography, consistent component geometry, restrained editor chrome. Light remains public/guest/new-account default; System maps only Light/Dark. Voltage is energetic acid-lime with olive ink; Ultraviolet is digital lavender with deep violet; Afterglow is dark ocean teal with mint. Dark is warm charcoal with coral; Light carries Imprint terracotta. All five names and nine core palette roles per preset selected by owner; formal Batch 02 approval pending, not final implementation contracts.

### Selected core semantic palettes
| Preset | canvas | surface | text | muted | primary | onPrimary | accentSoft | controlBorder | focus |
|---|---|---|---|---|---|---|---|---|---|
| Light | #FAF4ED | #FFFFFF | #28211F | #705A50 | #A34630 | #FFFFFF | #EAD6CC | #78665C | #176B52 |
| Dark | #19171C | #28242C | #FAF4ED | #C5BBC9 | #FF987D | #281B18 | #47343D | #998C9D | #FFBFAE |
| Voltage | #F1F3E5 | #FFFFFF | #22291C | #566047 | #344D14 | #FFFFFF | #D8F478 | #68764F | #344D14 |
| Ultraviolet | #F1EDFF | #FFFFFF | #28213D | #615477 | #6541C2 | #FFFFFF | #DED2FF | #786B91 | #6541C2 |
| Afterglow | #102B34 | #193C46 | #F6F7ED | #B8D2D3 | #79E2D1 | #102B34 | #315760 | #8DAFB4 | #79E2D1 |

accentSoft is a decorative/emphasis surface using text, not an independent text color. controlBorder is for meaningful control boundaries; decorative separators may use derived lower-contrast values only if not needed to identify controls. focus is a visible outer ring against adjacent canvas/surface, with offset separating it from control fill; full focus geometry later. Primary is the main action fill with explicit onPrimary; text links use primary only after text contrast validation (propose underline and text-contrast-safe role if needed). No arbitrary white text on all accents.

### Semantic status pairs (foreground / tinted background)
Light, Voltage, Ultraviolet: success #176B52 #E6F5ED; warning #805000 #FFF1CD; error #A32435 #FDE8EA; info #2658A3 #E8F0FF.
Dark, Afterglow: success #8EE5BA #204237; warning #FFD185 #49391F; error #FFA6B1 #492932; info #A9C9FF #263B58.
Status labels and icons required; status colors independent of primary, not recipient assignments. Decorative lime/rose/lavender surfaces never imply success/error by themselves.

### Interactive states and isolation
Propose derived hover/pressed primary by mixing toward text color (light themes) or onPrimary (dark themes) only where resulting contrast passes; selected uses accentSoft with text and explicit selected indication. Disabled uses explicit disabled semantics and legible labels where practical, not merely faded active controls. Exact derived colors, secondary buttons, links, disabled states, focus against actual adjacent surfaces, error inputs, status icons, overlays and component mapping to be finalized in batches 04–06; no claim of complete state coverage. Secondary and accent editable color roles remain required; complete token schema and bounds deferred. Original PDF unchanged, recipient palette independent (up to ten recipients, labels/icons distinguish assignments), black/blue signature ink independent; actual recipient overlay contrast and color palette deferred until field/component design. No theme changes document geometry or values.

### Preliminary numerical contrast evidence
Computed WCAG relative luminance for opaque sRGB hex using channel linearization threshold 0.04045 and coefficients 0.2126/0.7152/0.0722. Compared unrounded ratios against thresholds; displayed values rounded to two decimals. 16 pairs per preset, 80 total. These are selected core pairs only, not full WCAG certification.
| Pair | Light | Dark | Voltage | Ultraviolet | Afterglow | Minimum |
|---|---|---|---|---|---|---|
| text/canvas | 14.48 | 16.29 | 13.33 | 13.31 | 13.72 | 4.5:1 |
| text/surface | 15.82 | 13.94 | 14.98 | 15.27 | 10.95 | 4.5:1 |
| muted/canvas | 5.89 | 9.59 | 5.92 | 6.01 | 9.31 | 4.5:1 |
| muted/surface | 6.43 | 8.21 | 6.65 | 6.90 | 7.43 | 4.5:1 |
| button label | 6.04 | 7.97 | 9.47 | 6.80 | 9.61 | 4.5:1 |
| primary/canvas | 5.53 | 8.50 | 8.43 | 5.92 | 9.61 | 3.0:1 |
| primary/surface | 6.04 | 7.28 | 9.47 | 6.80 | 7.66 | 3.0:1 |
| control border/canvas | 4.99 | 5.58 | 4.35 | 4.24 | 6.30 | 3.0:1 |
| control border/surface | 5.45 | 4.78 | 4.89 | 4.87 | 5.02 | 3.0:1 |
| focus/canvas | 5.90 | 11.28 | 8.43 | 5.92 | 9.61 | 3.0:1 |
| focus/surface | 6.44 | 9.66 | 9.47 | 6.80 | 7.66 | 3.0:1 |
| accent text | 11.29 | 10.53 | 12.22 | 10.74 | 7.30 | 4.5:1 |
| success | 5.72 | 7.42 | 5.72 | 5.72 | 7.42 | 4.5:1 |
| warning | 6.11 | 7.79 | 6.11 | 6.11 | 7.79 | 4.5:1 |
| error | 6.26 | 6.89 | 6.26 | 6.26 | 6.89 | 4.5:1 |
| info | 6.10 | 6.75 | 6.10 | 6.10 | 6.75 | 4.5:1 |
All 80 checks passed. Rendered UI, actual derived states, recipient colors, full component contrast and accessibility tests pending.

### Owner selections recorded (2026-12-01 IST)

Owner selections received against DOC-012 v0.3 on 2026-12-01 IST (2026-11-30 UTC); remaining proposed color principles accepted subject to selections. Formal Batch 02 approval pending.

| Decision | Selected behavior |
|---|---|
| Default Light theme | Imprint terracotta and warm paper |
| Dark theme | Warm charcoal and luminous coral |
| Third theme | Voltage — Acid lime and olive |
| Fourth theme | Ultraviolet — Lavender and violet |
| Fifth theme | Afterglow — Ocean teal and mint |
| Core color token values | Accept proposed nine core roles and values |
| Semantic status colors | Shared light and dark status palettes |
| Interactive color principles | Accept proposed focus, selected and derived-state principles |

Additional owner requirement (verbatim): "I actually liked all \"1. Five proposed themes\" all the layout, font, images used in widgets everything is perfect. I want this kind of design."

### Selected visual reference — five theme dashboard studies
The five dashboard concept studies in the Batch 02 v0.3 review response, section "1. Five proposed themes", are the preferred visual reference for subsequent typography, design-system components and high-fidelity Figma screens. The owner selected the overall composition, typography impression and embedded abstract artwork as well as the palettes. Preserve the contemporary editorial/Gen-Z character, not merely the colors.

Reproducible reference description (based on the presented SVG studies): a shared 680 × 385 conceptual board, with theme-colored canvas, upper editorial title and small uppercase tracking label, compact abstract m. tile, and an inset application mockup. Inside the mockup: compact top header with bold lowercase mudra. wordmark and account avatar; light or dark tone-on-tone navigation rail using the respective canvas and accentSoft selected item; oversized heavy sans-serif Dashboard title with tight tracking; muted supporting text; primary New document action using onPrimary; asymmetric four-card summary with large accentSoft Action required tile on the left, two compact Drafts/Active tiles above a wider Completed tile on the right. Action required features oversized bold numerals, clear label and small original illustration of rotated layered document sheets and a flowing signature stroke, rendered in each theme's core colors. Restrained rounded geometry, clean whitespace, simple recent-document rows, typography-led hierarchy and minimal ornament. All five share this visual grammar and layout; Light paper/terracotta, Dark charcoal/coral, Voltage lime/olive, Ultraviolet lavender/violet, Afterglow ocean teal/mint. The theme title and m. tile outside the mockup are presentation-board elements, not new application UI.

Reference is visual, not a scope or wireframe change. Preserve all 65 approved interactions, actual Dashboard label, header/account placement, recent-document list of up to five records, authorization and responsive behavior. Concept studies abbreviated content for illustration. Exact typeface was not specified by the SVG renderer; do not claim a selected font family or a final logo. Batch 03 must reproduce the heavy, tightly tracked display typography and clean functional sans-serif impression using verified licensed fonts. Actual artwork and wordmark refinement, exact sizes, accessible borders/focus, contrast-safe rendered states and editable Figma library/screens remain future design deliverables; do not reproduce low-opacity illustrative control boundaries if required contrast fails. No final image/font assets or editable Figma artifact created by this selection update. No additional application functionality or dependencies authorized.

All nine core role values for all five presets and status pairs are retained exactly from v0.3; all 80 prior numerical contrast checks remain applicable to those unchanged pairs. Full derived-state/component/recipient contrast validation remains pending. Formal Batch 02 approval precedes typography/layout foundations.

## Non-negotiable design constraints
Five immutable built-ins incl Light/Dark; System preference not sixth. Guest/public Light. Three saved custom themes/account. Theme Studio isolated, explicit Save/Save & Apply, bounded opaque six-digit hex and curated typography/density/shadows, no arbitrary CSS/fonts or per-component overrides. Relevant contrast checks normal text 4.5:1, large text 3:1, relevant non-text 3:1 with exceptions; labels/icons and visible focus. No certification claim. Original PDF, field geometry, recipient identity semantics and signature ink independent of app theme. Preserve all 65 wireframe decisions. Final tokens and Figma artifacts not yet created.

## Review and exit
Batch 01 approved; Batch 02 color system review is current; subsequent batches define exact design specifications, verify relevant pairs and component states, record Figma references and obtain consolidated approval. High-fidelity screen creation belongs to WP-0204; connected prototype WP-0205. Storybook/tooling, schema, persistence and rendering implementation remain System Design decisions.
