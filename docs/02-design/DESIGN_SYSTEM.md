# Mudra — Design System & Visual Identity

> **Canonical visual references (owner direction, 2026-12-01 IST):** [Design system HTML](../../design-reference/design-system.html) · [All 26 screens — revision 02](../../design-reference/index.html). These two Git-tracked HTML files are the sole current visual source of truth. Approved requirements, business rules, permissions and screen/flow specifications still govern behavior; prototypes do not override them. Historical design-tool artifacts and source-archive copies are not alternative authorities.

- ID: DOC-012
- Work package: WP-0203
- Revision: v0.21
- Approval: Approved — exact DOC-012 v0.21 and G2, product owner, 2026-12-01 IST; deferred validation accepted and tracked
- Execution: Done
- Accountable role: Product owner
- Updated: 2026-12-01 (IST)
- Canonical location: docs/02-design/DESIGN_SYSTEM.md
- Governing: [DOC-011 Wireframes v0.14](WIREFRAMES.md), [DOC-010 User Flows](USER_FLOWS_AND_SITEMAP.md), [DOC-008 Business Rules](../01-product/BUSINESS_RULES.md#req-023), [DOC-009 PRD](../01-product/PRD.md), approved.

## Objective
Establish distinctive, contemporary, portfolio-quality visual identity, not a generic Ant Design template or visual clone of HelloSign. Preserve approved wireframe structure and permissions. Use Ant Design under a reusable Mudra component layer. No implementation before G2/G3. Core palettes approved in Batch 02; font families approved in Batch 03; logo artwork and exact font assets remain pending.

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

## Batch 02 — Color system and five built-in themes (approved)

Five immutable presets, one Imprint design language: expressive color blocking and typography, consistent component geometry, restrained editor chrome. Light remains public/guest/new-account default; System maps only Light/Dark. Voltage is energetic acid-lime with olive ink; Ultraviolet is digital lavender with deep violet; Afterglow is dark ocean teal with mint. Dark is warm charcoal with coral; Light carries Imprint terracotta. All five names and nine core palette roles per preset approved by owner; implementation contracts remain deferred.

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

Owner selections received against DOC-012 v0.3 on 2026-12-01 IST (2026-11-30 UTC); remaining proposed color principles accepted subject to selections. Batch 02 approved by product owner on 2026-12-01 IST (2026-11-30 UTC), exact DOC-012 v0.4, all eight choices, exact palettes, status colors, preliminary contrast evidence and preferred dashboard concept studies.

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

All nine core role values for all five presets and status pairs are retained exactly from v0.3; all 80 prior numerical contrast checks remain applicable to those unchanged pairs. Full derived-state/component/recipient contrast validation remains pending. Batch 02 approval recorded; typography/layout foundations review follows.

## Batch 03 — Typography and layout foundations (approved)

### Selected typography
Archivo Black (display, its single regular face is intrinsically heavy) + Inter (functional UI, weights 400/500/600/700). Inter-only was a historical alternative and is not selected. No serif default; preserve heavy tight-tracked sans-serif appearance from selected five dashboard boards. Candidate family license sources checked 2026-12-01: [Archivo Black OFL](https://github.com/google/fonts/blob/main/ofl/archivoblack/OFL.txt), [Inter OFL](https://github.com/google/fonts/blob/main/ofl/inter/OFL.txt). Both SIL OFL 1.1; retain copyright/license notices when distributing, verify exact font binary/version and glyph coverage before implementation. No font files added or downloaded into repository. Actual rendered type comparison in Figma pending; conceptual SVG did not specify exact family.

### Selected type scale (CSS px at default scale; size / line height / weight)
| Role | Size / line height | Family / weight | Tracking |
|---|---|---|---|
| Brand/auth hero | 48/52 desktop; 36/42 mobile | Display face | -0.035em |
| Page title | 32/38 desktop; 28/34 mobile | Display face | -0.025em |
| Action-required metric | 56/60 desktop; 44/50 mobile | Display face | -0.04em |
| Section title | 20/28 | UI 700 | -0.015em |
| Card title | 16/24 | UI 600 | 0 |
| Body | 14/22; 16/24 for long reading | UI 400 | 0 |
| Control label | 14/20 | UI 500/600 | 0 |
| Mobile text input | 16/24 | UI 400 | 0 |
| Supporting text | 13/20 | UI 400 | 0 |
| Compact metadata | 12/18 | UI 500 | 0 |
| Editorial eyebrow | 12/18 | UI 600 | 0.08em |

Display face means Archivo Black regular; UI face means Inter. No fake font weight. Use relative units for rendered text; line height flexible and user zoom/text spacing must not clip; tabular numerals where supported for counts and dates. Essential information not smaller than 12px default. Long names wrap or use accessible full text, not destructive truncation. Theme Studio supported family choices proposed Inter and system sans-serif for UI, with curated weights and bounded font size ranges defined Batch 04; fixed brand wordmark and signature appearance independent. Display geometry can adapt to custom scale; no arbitrary font upload. Fallback glyph coverage for international names; verify shaping and final PDF separately.

### Signature styles (three distinct options)
Allura regular (flowing formal), Dancing Script 600 (lively joined handwriting), Caveat 600 (casual handwritten). Candidate sources: [Allura OFL](https://github.com/google/fonts/blob/main/ofl/allura/OFL.txt), [Dancing Script OFL](https://github.com/google/fonts/blob/main/ofl/dancingscript/OFL.txt), [Caveat license](https://github.com/googlefonts/caveat). OFL families; verify actual font files and glyph coverage, preserve notices. Typed mark preview must match final embedded appearance; no silent substitution with a different font. If selected style cannot represent entered characters, explain and offer supported style or Draw/Upload. Same three choices for initials and signatures, separate marks. Black/blue ink independent of theme, uploaded marks unchanged. Exact embedding strategy deferred to System Design.

### Spacing and density
4px base grid, allowed spacing steps 0,4,8,12,16,20,24,32,40,48,64. Default page gutter 32 desktop /24 tablet /16 mobile; section spacing 24–32; card padding 20–24; gap 16; use compact 8–12 within editor controls. Compact/Default/Comfortable proposed control heights 32/40/48 and row minimums 40/48/56; padding 8/12/16; actual min heights grow for text and wrapping. Mobile interactive targets at least 44×44 CSS px as project target (not a WCAG AA mandate); desktop controls aim ≥32px, applicable WCAG 2.2 minimum 24×24 or permitted exceptions. Dense PDF overlays have accessible alternative controls and keyboard placement/navigation; do not enlarge persisted PDF rectangles to satisfy viewport hit targets. Density affects app chrome, not PDF field geometry or ink.

### Shape, borders, elevation, motion
Proposed radius scale 0,4,8,12,16,24,full. Default input/button 8, card 12, major action card 16, dialogs 16; small chips full only where appropriate; PDF rectangle outlines 2px visual radius or square if geometry requires, independent of theme customization. Control borders 1px solid approved meaningful border color, focus ring 2px plus 2px offset, verify actual adjacent colors later. Decorative separators can be subtler, not control affordances. Curated shadow presets None/Subtle/Raised: none; 0 2px 8px rgba(0,0,0,.08); 0 8px 24px rgba(0,0,0,.14), dark-mode tuning later; never sole boundary cue. No gratuitous shadows. Motion candidates 120ms press/focus feedback, 180ms panel transitions, 240ms dialog transitions; reduced motion removes nonessential movement, no delayed state confirmation. Prefer clear state changes over animation.

### Responsive foundations
Proposed viewport bands: 320–767 mobile, 768–1023 tablet, 1024–1279 compact desktop, ≥1280 wide desktop. Test 320,390,768,1024,1280,1440 CSS px and zoom/text spacing. Global header 64 desktop/56 mobile; expanded sidebar 224, collapsed rail 64; mobile drawer below 768, tablet compact rail by default only as responsive adaptation of approved desktop-expanded behavior. Dashboard main content fluid, max 1440, four cards use approximately 1:1 width split with large Action required tile left and two compact Drafts/Active above Completed right at wide desktop; stack at mobile, preserve priorities. Grid 12 desktop/8 tablet/4 mobile, gutter 16–24. Public auth split at ≥1024, compact form-only smaller; signing responsive desktop right panel at ≥1024, sticky mobile navigation/sheets below. Theme Studio two columns ≥1024, tabs below. PDF preparation desktop-first ≥1024, proposed focused shell with left palette 216, right inspector 280, both collapsible; at compact widths collapse as necessary; below 1024 show larger-screen guidance and safe draft exit. Desktop minimum usable canvas width 480, no fixed canvas overflow caused by panels; document can scroll/zoom within its own area. Final breakpoint behaviors testable rather than device names only. Non-document UI reflows at 320 CSS px and supports 200% text resizing and WCAG text spacing without loss; document surfaces with essential two-dimensional layout handled separately, surrounding controls still accessible. Reference [WCAG 2.2](https://www.w3.org/TR/WCAG22/) SC 1.4.4, 1.4.10, 1.4.12, 2.5.8 and 2.4.7. These are design targets, not tested compliance.

### PDF field sizing boundary
Propose initial logical PDF sizes in points for design review: Signature 144×48, Initials 72×36, Name/Email/Text 144×24, Date 96×24, Checkbox/Radio 16×16. Candidate minimums Signature 72×24, Initials 36×18, text-like 48×18 (Date 72×18), checkbox/radio 12×12. Must be within actual page bounds; reject impossible placement with guidance, do not distort document. Exact sizing and legibility thresholds require PDF fixtures/coordinate architecture and field-specific validation later; values are proposals, not approved API or storage contracts. Target on-screen affordances independent of zoom/points, keyboard and field list alternatives for small fields. No theme scaling of document coordinates. Long values cannot be silently clipped or made illegible.

### Owner selections recorded (2026-12-01 IST)

Owner selections received against DOC-012 v0.5 on 2026-12-01 IST (2026-11-30 UTC); remaining proposed typography/layout foundations accepted subject to these selections. No additional requirements. Batch 03 approved by product owner on 2026-12-01 IST (2026-11-30 UTC), exact DOC-012 v0.6, all nine selections, foundation guidelines and provisional PDF sizes.

| Decision | Selected behavior |
|---|---|
| Typography pairing | Archivo Black + Inter |
| Typography scale | Accept proposed type scale and tight display tracking |
| Signature fonts | Allura, Dancing Script and Caveat |
| Spacing system | 4px base grid and proposed spacing scale |
| Component density | Compact / Default / Comfortable and mobile target policy |
| Shape and elevation | Proposed radius, borders, focus rings and shadows |
| Responsive foundations | Proposed breakpoints and workspace dimensions |
| Motion | 120 / 180 / 240ms and reduced-motion behavior |
| PDF field sizing | Accept provisional field sizes and independent hit targets |

The preceding values and interaction guidelines are approved design foundations, not finalized implementation contracts. Preserve the five dashboard reference studies, approved Imprint visual identity, nine core palette roles per preset, semantic status colors, and all 65 wireframe decisions. Archivo Black is used at its actual regular face, not a synthesized weight 900. Exact font binaries/version, licensed distribution notices, glyph coverage and typed-signature embedding must be verified later. Theme Studio allowed values and derivation rules remain Batch 04 decisions. Mobile 44×44 CSS px interaction target policy is independent of PDF logical points, with accessible alternate controls for constrained document overlays. PDF dimensions remain provisional pending actual document fixtures and legibility/coordinate validation; no storage or API contract is approved. Responsive width and motion values are design targets, not tested behavior. No new Figma artifact, font binaries, application code or dependency introduced.

## Batch 04 — Design token architecture (approved)

### One-way dependency model
Theme base + allowlisted custom values -> primitive values -> semantic roles -> component aliases -> Mudra UI. No reverse component dependency, circular reference or per-screen theme overrides. Primitive tokens store literal colors, numeric dimensions and curated enums. Semantic tokens express purpose (e.g. color.action.primary, color.content.default, size.control.default); component aliases express specific use (button.primary.background.default, input.border.focus, dashboard.action.background). Selected dotted lowerCamelCase segments for design names; Figma slash-separated groups can mirror these. Exact code modules, CSS variable naming, Ant Design version and public JSON field names deferred to System Design. One canonical set of theme values, not separate manually maintained frontend/backend palettes. Design mappings rather than application implementation.

### Editable allowlist (design-level logical keys)
| Group | Values | Allowed input |
|---|---|---|
| Brand | primary, secondary, accentSoft | opaque #RRGGBB |
| Surfaces | canvas, surface | opaque #RRGGBB |
| Content | text, muted | opaque #RRGGBB |
| Boundaries | controlBorder, focus | opaque #RRGGBB |
| Status | success, warning, error, info | opaque #RRGGBB foreground |
| Typography | uiFamily | Inter or system sans-serif |
| Typography | bodyWeight, emphasisWeight | body 400/500; emphasis 600/700 |
| Typography | baseFontSize | integer 14–18 CSS px, step 1, default 14 |
| Shape | baseRadius | integer 4–16 CSS px, step 2, default 8 |
| Density | density | Compact / Default / Comfortable |
| Elevation | shadow | None / Subtle / Raised |

13 color inputs and 7 non-color inputs (20 logical editable values). No alpha input, arbitrary CSS, executable expressions, user fonts, component-level overrides or freeform shadows. Normalize valid hex uppercase; do not silently clamp invalid numeric imports. Fixed Archivo Black display face and brand wordmark; independent signature fonts, PDF geometry, recipient assignments, breakpoints, motion and accessibility minima. Typography weights stay within selected supported faces; verify system fallback actual coverage. Base typography scale factor baseFontSize/14 applies to approved text roles (round size/line-height to nearest CSS px at design reference, preserve proportional line height, mobile input at least 16 and metadata at least 12); use relative rendered units and flexible layout. Radius derived from base: control r, ordinary card min(r+4,24), major card/dialog min(r+8,24), small radius max(r-4,0); pill and square remain semantic fixed roles. Density mapping exactly Batch 03 32/40/48 controls and 40/48/56 rows, 8/12/16 padding; mobile targets remain at least 44px. Default preset density Default, shadow Subtle, UI Inter, weights 400/600; display fixed. Preserve all approved Batch 02 nine core values and approved status pairs for built-ins.

### Secondary and derived colors
Selected secondary preset foreground: Light #705A50; Dark #C5BBC9; Voltage #566047; Ultraviolet #615477; Afterglow #B8D2D3. Secondary action uses surface fill, secondary label and controlBorder; no independent secondary fill customization. AccentSoft is the approved accent input. Built-in onPrimary and status tints are the exact approved values; custom derivation retains base onPrimary when primary unchanged, otherwise chooses higher contrast of #FFFFFF and #171717 (tie white). If neither reaches required contrast reject rather than silently lower threshold. For custom status foreground changes, derive tint by mixing 12% foreground with surface in sRGB; unchanged status foreground AND surface retain approved base tint; otherwise derive and validate. Derived value changes are shown in preview; no independent editing. Use component-specific checks, not all combinations.
Hover/pressed primary: interpolate 8%/16% toward text in light-base themes or onPrimary in dark-base themes, using rounded 8-bit sRGB; preserve onPrimary across states, validate labels and fill boundaries. Base family is fixed by preset, not inferred from arbitrary custom colors. If derived colors fail, reject save/apply with affected pair; no silent substitution. Secondary hover/pressed and row emphasis derive 6%/12% text into surface, validate text, border and focus against actual surfaces. Selected uses accentSoft with text plus selected icon/label; selected boundaries where meaningful use controlBorder and validate. Links use primary only if normal text contrast passes on actual background; underline; otherwise use text color with underline, not a misleading primary-colored link. Disabled uses explicit semantics, derived muted appearance (surface and muted text), no interaction; do not use disabled styling to avoid checks on enabled controls. Error border uses error foreground only if contrast passes against relevant adjacent surface; error message text must pass text contrast. Focus ring 2px plus 2px offset, offset uses adjacent surface; check focus against actual adjacent colors. Decorative separator mix 20% controlBorder into surface only where nonessential. Full state and component matrix finalized in Batches 05–06.

### Component alias examples
| Component alias | Semantic source |
|---|---|
| button.primary.background.default | color.action.primary |
| button.primary.background.hover | color.action.primaryHover |
| button.primary.label | color.action.onPrimary |
| button.secondary.label | color.action.secondary |
| input.background | color.surface.default |
| input.border.default | color.border.control |
| input.border.error | color.status.error |
| input.focusRing | color.focus |
| dashboard.action.background | color.accent.soft |
| dashboard.action.metric | color.content.default + typography.metric |
| table.row.height | size.row.minimum |
| dialog.radius | shape.dialog |

Mudra components consume semantic/component aliases, not raw preset hex values. Ant Design is beneath the Mudra layer; adapter maps supported theme values and component overrides to actual approved library API after version selection. Avoid hardcoded component colors, duplicate override systems and modifying vendor source. UI-024 showcase exposes design role/state references, not arbitrary overrides. Figma variables/styles reflect same logical roles, five modes where supported; Figma artifact and tool capabilities verified later.

### Theme Studio validation and persistence boundaries
Validate structure/type/allowlist/range before preview for imported data; syntactically valid inaccessible draft may preview isolated with clear issues, no save/apply. Locally edited invalid raw inputs show inline errors and keep last valid parse for preview, not silent saved substitutions. Derive complete semantic/component values then check actual relevant pairs (normal text 4.5:1, large 3:1, non-text 3:1 with exceptions), unrounded comparison; report pair, ratio, threshold, component/state and editable control(s). Server repeats same deterministic rules on import/save/apply; no client-only trust. Check name uniqueness and three-slot capacity separately. Store/export only allowlisted editable configuration, base ID, version and name; derived values recompute deterministically with versioned design rules, exact serialization/migrations/schema deferred. Existing approved REQ-022–026 and UI-022/023 rules remain binding: isolated preview, separate Save/Save & Apply, active-token edits atomic, no fourth save, stale rejection, account isolation, default fallback and no PDF mutation. No new implementation dependency.

### Owner selections recorded (2026-12-01 IST)

Owner selections received against DOC-012 v0.7 on 2026-12-01 IST (2026-11-30 UTC); remaining proposed token architecture rules accepted subject to these selections. No additional requirements. Batch 04 approved by product owner on 2026-12-01 IST (2026-11-30 UTC), exact DOC-012 v0.8, all nine selections and remaining rules.

| Decision | Selected behavior |
|---|---|
| Token architecture | Primitive → Semantic → Component hierarchy and dotted naming |
| Editable colors | 13 editable color roles; derived foreground and status tints |
| Typography customization | Inter/System UI; curated weights; fixed display and signature fonts |
| Font-size customization | 14–18px, step 1, proportional typography scaling |
| Radius customization | 4–16px, step 2, derived component radii |
| Density and shadows | Approved density dimensions and three curated shadow presets |
| Color derivation | Deterministic derived states; reject invalid combinations |
| Component architecture | Mudra component aliases and Ant Design adapter boundary |
| Validation and configuration | Versioned editable-only configuration, client/server validation and protected PDF boundaries |

All preceding logical keys, allowed values, defaults and derivation rules approved. Complete actual component/state contrast matrix and rendered accessibility checks remain pending Batches 05–06; selection is not evidence that all derived combinations pass. If a built-in preset fails a required derived-state check, raise an explicit design amendment for owner approval before consolidated exit; do not silently change approved palette values or weaken thresholds. Typography emphasis choices must map to explicit role usage in component review; fixed brand/mark fonts and PDF geometry remain independent. Density heights are minimums, not clipping constraints. Preserve earlier approved design batches, the five dashboard reference studies and all 65 wireframe decisions. Exact technical serialization, schema/version migration, Ant Design API, code modules and Figma artifacts remain deferred. No new application code or dependencies authorized.

## Batch 05 — Reusable component library (approved)

Design inventory, not final React APIs. Group into foundations, shared components, composed patterns and document-specific controls. Prefer composition, native semantics and useful wrappers over mirroring every Ant Design API. Use approved Imprint palette, Archivo Black display, Inter UI, theme-aware paper/stroke illustrations, asymmetric dashboard and existing dimensions. No new feature scope.

### Component inventory (stable design-local identifiers)
| ID | Component family | Variants / coverage |
|---|---|---|
| CMP-01 | Typography | Display, metric, page/section/card title, body, label, supporting, metadata, eyebrow; semantic heading levels independent of appearance |
| CMP-02 | Icon and illustration | Consistent outline icons, filled selected indicators where meaningful; decorative artwork |
| CMP-03 | Button | Primary, secondary outlined, tertiary text, destructive outlined, icon-only; small/medium/large |
| CMP-04 | Link | Inline underlined, navigation link, external indication where relevant |
| CMP-05 | Text input | Text/email/password/search/number/hex; label, hint, error, read-only |
| CMP-06 | Text area | Multiline, character count where bounded |
| CMP-07 | Select | Single select, accessible search where useful, option states |
| CMP-08 | Checkbox | Checked/unchecked/indeterminate for aggregate selection only |
| CMP-09 | Radio group | Selected/unselected, optional clear where approved |
| CMP-10 | Switch | Boolean setting only, no substitute for explicit persistent Apply |
| CMP-11 | Date control | Date picker plus editable valid date, clear where optional |
| CMP-12 | Slider and color picker | Bounded Theme Studio controls, hex entry and keyboard alternatives |
| CMP-13 | Tabs and segmented control | Settings, Fields/Pages, Type/Draw/Upload, preview modes |
| CMP-14 | Navigation | Header/account menu, expanded/collapsed sidebar, mobile drawer |
| CMP-15 | Stepper | Four-step preparation, active/completed/upcoming/error |
| CMP-16 | Card | Neutral, interactive summary, major accent action card |
| CMP-17 | Status indicator | Text/icon and tinted status, lifecycle/progress/delivery separated |
| CMP-18 | Table/list | Header, sortable column, row actions, selection where required, responsive cards, pagination |
| CMP-19 | Search/filter toolbar | Search, status/date filters, mobile filter drawer, reset |
| CMP-20 | Menu/popover/tooltip | Overflow and contextual actions; no hover-only essential actions |
| CMP-21 | Dialog and sheet | Form, confirmation, wide review, full-height mobile; focus management |
| CMP-22 | Feedback | Inline validation, banner, toast, loading button, spinner, skeleton |
| CMP-23 | Empty/error/access states | No data/no match, retry, unavailable, conflict |
| CMP-24 | Upload item/dropzone | PDF/mark/JSON contexts; progress, cancel/retry, reorder and preview |
| CMP-25 | Recipient row | Name/email, role, assignment label, progress/delivery actions |
| CMP-26 | Dashboard summary | Four approved cards; original layered-paper motif on Action required |
| CMP-27 | Timeline | Owner-only activity, actor/time/safe details |
| CMP-28 | PDF workspace frame | Collapsible palette/inspector, page thumbnails, canvas, footer zoom/page controls |
| CMP-29 | Field palette and overlay | Eight field types, selected/required/invalid/assigned/locked states, resize handles |
| CMP-30 | Field properties | Recipient assignment, label, required, type-specific controls, multi-select applicable actions |
| CMP-31 | Signing field navigator | Previous/Next/Next required, progress, field list and mobile sheet |
| CMP-32 | Mark creation | Type/Draw/Upload, style/ink choices, saved-mark shortcut, explicit confirm |
| CMP-33 | Review and submission patterns | Contextual review, issues, explicit finish/send, confirmed waiting/final status |
| CMP-34 | Theme card | Preset/custom thumbnail, active, Apply/Edit/Customize and overflow |
| CMP-35 | Theme Studio control group | Color/type/radius/density/shadow groups, isolated dashboard/form preview, validation summary |
| CMP-36 | Developer showcase | Category/search, variants/states, interactive props, token references, synthetic data |

IDs are design-local and do not add feature requirements or imply one React component per row. Exact implementation API and toolkit version deferred.

### Variants and sizing
Buttons primary filled approved primary/onPrimary; secondary surface/secondary/controlBorder; tertiary underlined text or visible label, no unnecessary outline; destructive outlined error foreground/border on surface, explicit destructive label, tinted error hover only after validation. No unvalidated solid destructive fill. Small/medium/large minimum control heights 32/40/48 at default reference density; density changes default height, explicit size offsets -8/0/+8 with desktop minimum 32 and mobile minimum 44 target; actual content may grow. Icon-only accessible name, tooltip optional, hit target independent of icon size. Icons proposed 16/20/24 CSS px, consistent 1.75–2px outline visual weight, filled indicators only as meaningful state. Icon library selection deferred. Inputs use visible label, not placeholder alone; required text/indicator, hint/error, focus and disabled/read-only distinct. Input height follows same size policy, text area grows. Typography role mapping: bodyWeight affects body/supporting/input text; emphasisWeight affects card/control labels; section title fixed 700 and metadata fixed 500, eyebrow fixed 600, display fixed Archivo Black. Do not synthesize weights. Card/field radius and spacing use approved semantic aliases.

### State and accessibility contract
Interactive controls cover default/hover/pressed/focus-visible/disabled/loading where applicable; selectable controls additionally selected/unselected, invalid and read-only where applicable. Do not manufacture states for static components. Primary label and fill derive approved rules; focus independent of hover/pressed, visible ring 2px + 2px offset; validate actual adjacent backgrounds. Secondary surface hover/pressed follows approved 6/12% derivation. Tertiary links retain underline or equivalent persistent affordance; icons never sole status cue. Loading preserves width where practical, explicit pending label and prevents duplicate activation; not a confirmed success. Disabled remains noninteractive; read-only remains inspectable/selectable as appropriate. Modal/sheet keyboard focus entry/trap/return, escape only where safe, destructive confirmations explicit. Announce meaningful progress/errors, not every keystroke. Respect reduced motion. Keyboard and pointer paths for every required interaction; touch targets and document geometry independent.

### Initial derived-state numerical evidence
An additional JavaScript contrast calculation used the approved five core palettes and 8/16% primary and 6/12% secondary derivations, rounded sRGB channels and unrounded contrast thresholds. Per preset: 9 primary checks (label and fill against canvas/surface, default/hover/pressed), 12 secondary/row checks (secondary label, row text, border, focus against each default/hover/pressed surface), 6 accent/error checks (accent text/border/focus/primary indicator, error text against surface/canvas). All 27 per preset passed, 135/135 total. These include some overlapping prior core checks; do not sum as unique coverage. Lowest ratio divided by threshold: Light 1.1256, Dark 1.1136, Voltage 1.1693, Ultraviolet 1.1420, Afterglow 1.1171. Full component state matrix, destructive tinted states, actual focus adjacency, recipient overlay contrast, rendered UI and assistive technology testing remain pending. No approved color change required by this subset.

### Dashboard and artwork
Retain approved five dashboard concept references: heavy display title, four asymmetric summary cards, accentSoft major Action required card with large metric, small layered-paper/signature-stroke artwork, restrained recent rows. Artwork is original editable vector concept, theme-aware through approved colors, decorative and aria-hidden, no text embedded for required information. No new stock art, generic dashboard charts or marketing claims. Wordmark exploration and final editable vector assets remain pending Figma work. Keep five recent records and action-required filters as approved.

### Dedicated recipient overlay palette (proposal)
Ten stable assignment slots, independent of user theme. Candidate foreground/border and opaque pale fill pairs: 1 Blue #2456A6/#EAF0FF; 2 Violet #6336A6/#F1E8FF; 3 Teal #146B65/#E1F5F1; 4 Rust #A34630/#FCE9DF; 5 Magenta #952A75/#FAE5F2; 6 Olive #4D641C/#EEF5D7; 7 Slate #46566B/#E8EEF5; 8 Amber #805000/#FFF1CD; 9 Crimson #A32435/#FDE8EA; 10 Indigo #3946A0/#E8EBFF. Use explicit stable recipient number/name and field-type icon/label, not color only; stable across theme switches, reorder and resume; actual assignment persistence deferred. Neutral unassigned field distinct label and dashed outline. Selected uses handles and stronger outline; invalid uses separate icon/message, never replaces recipient identity; locked/view-only uses appropriate label/affordance, no edit controls. Opaque label strip and contrasting double outline/handles where needed against arbitrary PDF backgrounds; do not assume white page. No theme or overlay changes persisted PDF appearance/ink/coordinates. Final PDF omits editor overlays. Candidate pair contrast and actual document-background visibility to be verified before final design approval. No color-only identification.

### Screen coverage mapping
UI-001–005,009: CMP-01–07,11,13,14,20–23; UI-006–008: CMP-01–04,14,16–23,25–27; UI-010–015: CMP-01–09,11,13,15,17,20–25,28–30,33; UI-016–021,025: CMP-01–11,13,17,20–23,28,31–33; UI-022–024,026: CMP-01–14,16–23,34–36. Applicable components only; no permission or scope expansion. Exact screen assemblies WP-0204.

### Owner selections recorded (2026-12-01 IST)

Owner selections received against DOC-012 v0.9 on 2026-12-01 IST (2026-11-30 UTC); remaining proposed component library rules accepted subject to these selections. No additional requirements. Batch 05 approved by product owner on 2026-12-01 IST (2026-11-30 UTC), exact DOC-012 v0.10, all ten selections and remaining rules.

| Decision | Selected behavior |
|---|---|
| Component inventory | 36 component families with shared/composed/document separation |
| Button system | Five variants and density-adjusted small/medium/large sizes |
| Typography and icons | Proposed typography role mapping and outline icon direction |
| Form components | Proposed form variants, visible labels and validation states |
| Navigation and shared patterns | Proposed navigation, lists, dialogs and feedback patterns |
| Dashboard artwork | Theme-aware paper/signature illustrations and asymmetric cards |
| Recipient field colors | Ten independent proposed color pairs with explicit labels and overlay states |
| Document components | Proposed editor, signing navigator and mark creation components |
| Theming and showcase | Theme cards, Studio groups and developer showcase families |
| Accessibility and states | Proposed state contract and staged contrast validation |

All preceding inventory, variants, sizing, visual directions and state contracts approved. The ten recipient color pairs remain candidates pending numerical and actual document-background visibility checks; do not silently change approved values or lower thresholds. The 135/135 selected derived-state checks remain applicable; overlap with the earlier 80 checks must not be counted as unique coverage. Full component/state contrast matrix, actual focus adjacency and editable Figma library evidence remain required in Batch 06. Rendered accessibility, keyboard/touch, assistive technology and PDF fixture checks must be reported according to actual evidence, not assumed from numerical validation. Keep the selected five dashboard reference studies, approved Imprint identity, token boundaries and all 65 wireframe decisions. Icon toolkit, exact component APIs, font files, rendering contracts and application implementation remain deferred; no new dependency or implementation authorized.

## Batch 06 — Accessibility and consolidated design system review (in progress)

### Numerical design review
Computed opaque sRGB relative luminance using the same threshold and coefficients as Batch 02, rounded channel blends and unrounded ratio comparisons. Matrix tests specified foreground/background pairs, not rendered components. Includes prior overlapping checks; total is this run only. Some proposed pairings are stress tests: muted on accent is not required by the approved Action required card (uses text); if a stress pair fails, restrict usage rather than amend palettes without approval.

| Pair / role | Light | Dark | Voltage | Ultraviolet | Afterglow | Minimum |
|---|---|---|---|---|---|---|
| text/canvas | 14.48 | 16.29 | 13.33 | 13.31 | 13.72 | 4.5:1 |
| muted/canvas | 5.89 | 9.59 | 5.92 | 6.01 | 9.31 | 4.5:1 |
| border/canvas | 4.99 | 5.58 | 4.35 | 4.24 | 6.30 | 3:1 |
| focus/canvas | 5.90 | 11.28 | 8.43 | 5.92 | 9.61 | 3:1 |
| link/canvas | 5.53 | 8.50 | 8.43 | 5.92 | 9.61 | 4.5:1 |
| text/surface | 15.82 | 13.94 | 14.98 | 15.27 | 10.95 | 4.5:1 |
| muted/surface | 6.43 | 8.21 | 6.65 | 6.90 | 7.43 | 4.5:1 |
| border/surface | 5.45 | 4.78 | 4.89 | 4.87 | 5.02 | 3:1 |
| focus/surface | 6.44 | 9.66 | 9.47 | 6.80 | 7.66 | 3:1 |
| link/surface | 6.04 | 7.28 | 9.47 | 6.80 | 7.66 | 4.5:1 |
| text/accent | 11.29 | 10.53 | 12.22 | 10.74 | 7.30 | 4.5:1 |
| muted/accent | 4.59 | 6.20 | 5.42 | 4.85 | 4.96 | 4.5:1 |
| border/accent | 3.89 | 3.61 | 3.99 | 3.43 | 3.35 | 3:1 |
| focus/accent | 4.60 | 7.29 | 7.72 | 4.78 | 5.11 | 3:1 |
| link/accent | 11.29 | 5.50 | 7.72 | 4.78 | 5.11 | 4.5:1 |
| text/rowHover | 14.13 | 11.79 | 13.37 | 13.65 | 9.26 | 4.5:1 |
| muted/rowHover | 5.74 | 6.94 | 5.93 | 6.17 | 6.29 | 4.5:1 |
| border/rowHover | 4.87 | 4.04 | 4.37 | 4.35 | 4.25 | 3:1 |
| focus/rowHover | 5.75 | 8.16 | 8.45 | 6.08 | 6.48 | 3:1 |
| link/rowHover | 5.40 | 6.15 | 8.45 | 6.08 | 6.48 | 4.5:1 |
| text/rowPressed | 12.47 | 9.74 | 11.86 | 12.07 | 7.78 | 4.5:1 |
| muted/rowPressed | 5.07 | 5.74 | 5.26 | 5.45 | 5.28 | 4.5:1 |
| border/rowPressed | 4.29 | 3.34 | 3.87 | 3.85 | 3.57 | 3:1 |
| focus/rowPressed | 5.07 | 6.75 | 7.50 | 5.37 | 5.44 | 3:1 |
| link/rowPressed | 4.76 | 5.09 | 7.50 | 5.37 | 5.44 | 4.5:1 |
| primary label/default | 6.04 | 7.97 | 9.47 | 6.80 | 9.61 | 4.5:1 |
| primary boundary/default/canvas | 5.53 | 8.50 | 8.43 | 5.92 | 9.61 | 3:1 |
| primary boundary/default/surface | 6.04 | 7.28 | 9.47 | 6.80 | 7.66 | 3:1 |
| primary label/hover | 6.57 | 6.95 | 9.85 | 7.32 | 8.34 | 4.5:1 |
| primary boundary/hover/canvas | 6.01 | 7.42 | 8.77 | 6.38 | 8.34 | 3:1 |
| primary boundary/hover/surface | 6.57 | 6.35 | 9.85 | 7.32 | 6.65 | 3:1 |
| primary label/pressed | 7.14 | 6.03 | 10.28 | 7.79 | 7.24 | 4.5:1 |
| primary boundary/pressed/canvas | 6.54 | 6.43 | 9.15 | 6.79 | 7.24 | 3:1 |
| primary boundary/pressed/surface | 7.14 | 5.51 | 10.28 | 7.79 | 5.78 | 3:1 |
| secondary label/default | 6.43 | 8.21 | 6.65 | 6.90 | 7.43 | 4.5:1 |
| secondary label/hover | 5.74 | 6.94 | 5.93 | 6.17 | 6.29 | 4.5:1 |
| secondary label/pressed | 5.07 | 5.74 | 5.26 | 5.45 | 5.28 | 4.5:1 |
| success/tint | 5.72 | 7.42 | 5.72 | 5.72 | 7.42 | 4.5:1 |
| success/canvas | 5.90 | 11.91 | 5.73 | 5.61 | 9.93 | 4.5:1 |
| success/surface | 6.44 | 10.20 | 6.44 | 6.44 | 7.92 | 4.5:1 |
| warning/tint | 6.11 | 7.79 | 6.11 | 6.11 | 7.79 | 4.5:1 |
| warning/canvas | 6.27 | 12.46 | 6.10 | 5.97 | 10.38 | 4.5:1 |
| warning/surface | 6.85 | 10.67 | 6.85 | 6.85 | 8.28 | 4.5:1 |
| error/tint | 6.26 | 6.89 | 6.26 | 6.26 | 6.89 | 4.5:1 |
| error/canvas | 6.72 | 9.61 | 6.53 | 6.40 | 8.00 | 4.5:1 |
| error/surface | 7.34 | 8.22 | 7.34 | 7.34 | 6.39 | 4.5:1 |
| info/tint | 6.10 | 6.75 | 6.10 | 6.10 | 6.75 | 4.5:1 |
| info/canvas | 6.39 | 10.58 | 6.22 | 6.08 | 8.81 | 4.5:1 |
| info/surface | 6.98 | 9.05 | 6.98 | 6.98 | 7.03 | 4.5:1 |
| destructive hover label | 6.26 | 6.89 | 6.26 | 6.26 | 6.89 | 4.5:1 |
| destructive hover border | 6.26 | 6.89 | 6.26 | 6.26 | 6.89 | 3:1 |
| destructive focus on tint | 5.49 | 8.09 | 8.07 | 5.80 | 8.27 | 3:1 |
| selected indicator | 4.31 | 5.50 | 7.72 | 4.78 | 5.11 | 3:1 |

Result: 265/265 pairs passed. 0 failed proposed pair checks. No numerical failure in tested pairs. Actual component layout, focus ring adjacency and rendered state coverage remain unverified.

### Recipient palette
| Slot | Foreground | Fill | Label/fill contrast | White on foreground |
|---|---|---|---:|---:|
| 1 Blue | #2456A6 | #EAF0FF | 6.23:1 | 7.10:1 |
| 2 Violet | #6336A6 | #F1E8FF | 6.79:1 | 8.05:1 |
| 3 Teal | #146B65 | #E1F5F1 | 5.58:1 | 6.32:1 |
| 4 Rust | #A34630 | #FCE9DF | 5.14:1 | 6.04:1 |
| 5 Magenta | #952A75 | #FAE5F2 | 6.13:1 | 7.33:1 |
| 6 Olive | #4D641C | #EEF5D7 | 5.92:1 | 6.66:1 |
| 7 Slate | #46566B | #E8EEF5 | 6.41:1 | 7.49:1 |
| 8 Amber | #805000 | #FFF1CD | 6.11:1 | 6.85:1 |
| 9 Crimson | #A32435 | #FDE8EA | 6.26:1 | 7.34:1 |
| 10 Indigo | #3946A0 | #E8EBFF | 6.94:1 | 8.21:1 |
Twenty checks at 4.5:1: 20/20 passed. Opaque labels, explicit recipient identifiers and field type remain mandatory. Arbitrary document backgrounds are not validated by these pairs. Use contrasting dual outlines and accessible field list; verify on light, dark, colored, patterned and scanned PDF fixtures before final design approval.

### Accessibility acceptance specification (proposed)
WCAG 2.2 AA target where applicable, no certification claim. Keyboard-only paths, logical focus order, visible unobscured focus, modal focus trap/return, accessible names/roles/values, visible field labels and errors, status announcements, no color-only identification, reduced motion, 200% text resize, 320px reflow excluding essential 2D document surfaces, target sizing and non-drag alternative for field operations. Test five presets, density/font/radius bounds, custom invalid examples, mobile signing, error/pending/readonly states. Verify actual PDF fixtures and typed mark glyph/embedding fidelity. Design-stage visual checks distinct from browser/assistive technology runtime tests after implementation. Existing wireframe behavior and permission boundaries unchanged.

### Figma library creation — partial evidence

**Historical checkpoint only.** The following Figma and Penpot records preserve earlier construction and verification evidence, including limitations and incomplete work. All tool-specific completion requirements, resume instructions and references in this historical section are superseded by the canonical HTML decision in v0.19 and the owner direction in v0.21. No further work in those tools is required.

Owner selected figma workspace (Starter, Full seat). Mudra — Imprint Design System created successfully. File key L0qLqYoft2OU40tOVsqDNu; page 0:1, 01 — Foundations & Core. Discovery found blank file and subscribed community libraries; Mudra-specific token/style search returned no match, generic buttons not adopted as canonical design.

Verified by subsequent read-only Figma inspection:
- Primitive collection VariableCollectionId:4:2: 101 variables (90 palette colors across five presets including secondary/status, 11 dimensions).
- Semantic collection VariableCollectionId:4:3: 18 color aliases, Light mode only.
- Component collection VariableCollectionId:4:123: 17 initial aliases.
- 136 total variables across three collections, partial token inventory; remaining derivations, dimensions and component aliases not completed.
- 12 text styles: 10 application roles (Archivo Black/Inter) and Allura Regular, Dancing Script SemiBold (600). Caveat 600 was not available in returned font inventory (Regular/Bold only); no silent substitution.
- Five editable palette specimen frames, each 310×508, bound to corresponding primitive colors, with verified text style assignments: Light 4:153, Dark 4:175, Voltage 4:197, Ultraviolet 4:219, Afterglow 4:241.
- Three initial button main components (not full variant sets): Primary 4:263, Secondary 4:265, Destructive 4:267. Read-back verified fill/radius variable bindings, applicable stroke bindings and shared label style.
- Actual Figma addMode response: "Limited to 1 modes only". All five palette primitives and specimen boards retained; no five-mode semantic switching. Owner selected separate single-mode collections on the free plan (2026-12-01 IST); no paid upgrade authorized. Subsequent evidence below supersedes the initial counts.
- Structural read-back performed; no screenshot review or full visual validation yet. No application code, Code Connect, font binaries or dependencies introduced.

Remaining: full 36-family library with applicable variant/state coverage and nested instances, semantic/component token completeness, typography/effect styles, editable artwork and wordmark exploration, dashboard reference fidelity, recipient overlays and actual fixture review, visual QA. Do not mark completed from partial creation. Numerical results in prior section remain unchanged.

### Free-plan continuation — verified partial progress

Existing Figma file and initial nodes preserved. Four additional semantic collections created successfully, each containing 18 aliases to the corresponding original primitive palette:
- Dark: VariableCollectionId:7:2
- Voltage: VariableCollectionId:7:21
- Ultraviolet: VariableCollectionId:7:40
- Afterglow: VariableCollectionId:7:59

Together with Light, five single-mode semantic collections contain 90 aliases. Total 208 variables across seven collections (101 primitives, 90 semantic, 17 initial component aliases). Native mode switching remains unavailable; theme-specific nodes require bindings to the appropriate collection. No application theme restriction follows from this Figma limitation.

Ten additional editable main components created, with fill bindings verified by creation read-back:
| Family / specimen | Node |
|---|---|
| CMP-05 Text input | 7:78 |
| CMP-05 Invalid input | 7:82 |
| CMP-06 Text area | 7:87 |
| CMP-07 Select (initial visual specimen) | 7:92 |
| CMP-16 Summary card | 7:96 |
| CMP-22 Success feedback | 7:100 |
| CMP-22 Error feedback | 7:103 |
| CMP-23 Empty state | 7:106 |
| CMP-25 Recipient row | 7:111 |
| CMP-31 Signing navigator (initial visual specimen) | 7:115 |

Empty state and signing navigator each contain one verified nested button instance. Five CMP-26 Action required main components created and verified for semantic accent fill, radius, spacing and padding bindings: Light 7:120, Dark 7:125, Voltage 7:130, Ultraviolet 7:135, Afterglow 7:140. These are 300×192 editable base specimens without the final artwork. They demonstrate separate-collection binding, not full theme variants or the approved dashboard composition. Total 18 main components across ten distinct inventory families represented (including original CMP-03); representation does not imply family completion. Five initial palette frames and 12 styles retained. No final component set or complete family coverage claimed. Screenshot-based QA, full variants, remaining aliases, assets, typography/effects, document fixtures and full library remain outstanding. No application code or dependencies introduced.

### Core/shared continuation — editable specimens and visual review

Added 20 main components to existing file/page (no deletion of earlier assets). All new main components returned fill-variable bindings. IDs:
- CMP-08 Checkbox 9:4/9:8/9:13; actual set 10:93 (Unchecked/Checked/Mixed).
- CMP-09 Radio 9:18/9:22; actual set 10:94 (Unselected/Selected).
- CMP-10 Switch 9:26/9:31; actual set 10:95 (Off/On).
- CMP-11 Date input 9:36; CMP-12 Hex control 9:40, slider 9:45.
- CMP-13 Tabs 9:50; CMP-14 Navigation item 9:55; CMP-15 Stepper 9:57.
- CMP-17 Status 9:60; CMP-18 Document row 9:62; CMP-19 Filter toolbar 9:66.
- CMP-20 Menu 9:72; CMP-21 Confirmation dialog 9:76 (two nested existing button instances).
- CMP-22 Warning 9:83 and Info 9:86.

Existing 18 main components and five palette boards confirmed present before grouping; grouping retains seven main component IDs and review instances. Total 38 main components including variant children, 3 new component sets, 23 distinct inventory families represented (not completed); variables 208 and text styles 12 unchanged by these operations. Review frame Core controls and shared patterns is 1120×1262, 32 instances including nested reuse. Actual Figma screenshot inspected at native dimensions. Observed incorrect full-width active tab underline and slider position; corrected to 43px active underline and 95px left thumb offset for 8px within 4–16 range; second screenshot verified visible corrections, readable text and no evident clipping in sampled board. Board remains a Light-only specimen, not all-theme/full-state visual coverage. Widths of specimen cards vary; spacing and layout are preliminary. Stepper, date, select, search, menu, tabs, navigation and dialog specimens are not full approved component variants/functional controls. Missing button state/size variants, complete form variants, focus, disabled/loading, feedback icons and full component-family coverage remain outstanding; no runtime accessibility claim. No changes to palette values, application code or dependencies. WP-0203 remains In progress.

### Core state and document token continuation — Starter tool-call blocker

Successful Figma mutations (existing file and prior node references retained; no deletion requested):
- Independent document assignment collection VariableCollectionId:12:93, twenty opaque foreground/fill variables VariableID:12:94–113 for ten approved recipient pairs. These do not depend on the app theme.
- Ten primitive derived primary colors and ten semantic aliases for hover/pressed across five themes (8%/16% rounded sRGB mixes as approved), IDs VariableID:12:114–133. No existing core palette values modified.
- Total expected 248 variables across eight collections based on prior verified counts and successful creation responses; final independent inventory read blocked.
- New CMP-03 Primary button / Light, component set 12:134 with 18 main variants (Small/Medium/Large × Default/Hover/Pressed/Focused/Disabled/Loading). Returned variant IDs 12:135,138,141,144,147,150,153,156,159,162,165,168,171,174,177,180,183,186 (prefix 12:). Uses approved semantic colors and radius; visual loading label only, not animated or functional. Existing original button components retained; this is Light-only and does not cover the other button variants or all core controls. Expected total 56 main components, four sets, 23 represented families; representation is not completion. Set returned 728×260, unexpectedly narrower than intended six-column layout; visual fit/grid and focus-offset inspection outstanding. No successful screenshot or independent structural read-back for new assets in this session.
- Attempted document-specific component construction (upload, timeline, ten recipient overlay variants, field palette/properties, typed mark, review/submission) rejected by Figma MCP before any success result: "You've reached the Figma MCP tool call limit on the Starter plan." Do not count these as created. PDF workspace and remaining document-specific families outstanding; independently inspect file when access resumes before retrying. No workaround or paid upgrade attempted.

Owner chose free plan; do not upgrade without explicit authorization. Figma tool quota is a separate limitation from single variable mode. No confirmed reset time returned. Existing Light review board screenshot QA remains prior evidence only, not new variant or PDF validation. No application code, dependencies, approved palette changes or phase transition. WP-0203 remains In progress, Batch 06 not ready for approval.

### Review status
Batches 01–05 individually approved; Batch 06 not ready for final approval until Figma deliverables, free-plan binding approach and overlay design evidence reviewed. No new application dependencies or implementation authorized. High-fidelity screen assembly remains WP-0204; runtime behavior and actual final PDF rendering tests follow implementation.

### Penpot continuation authorization and connection blocker

On 2026-12-01 IST, the product owner confirmed that the existing Figma assets had been migrated to Penpot, directed that the remaining migration audit be skipped, and authorized Penpot as the construction environment for continuing WP-0203 Batch 06 from the v0.15 checkpoint. This is owner confirmation, not an independent verification of every imported binding or rendering. The connected file previously identified as **Mudra — Imprint Design System**, file ID `e7ca6b81-c0d3-8029-8009-070b2fdab642`, remains the intended destination.

Construction attempt: Penpot MCP reported a suspended plugin and stopped heartbeat. Focusing the tab and toggling its MCP control did not restore execution; after reloading the tab the server reported no connected Penpot instance. No new Penpot component, variant, token, artwork or design change was created in this continuation. The last successful construction checkpoint remains the Figma core state and document token continuation documented above. Stage 1 core variants and the subsequent document, remaining-family, identity and consolidated-review work remain outstanding. Reconnect the Penpot plugin before resuming; preserve all imported assets and prior approvals. WP-0203 remains In progress and consolidated owner approval is pending.

### Penpot Stage 1 checkpoint — primary button set layout

Penpot MCP reconnected on 2026-12-01 IST. The imported primary button variant container `f6aa2238-6be9-5318-bba1-91e49a8ea596` contained 18 variants in a 728×260 container. Each variant was 100px wide while its internal button was 176px wide; a Penpot PNG export showed overlapping controls and clipped labels. Expanded the container to 1248×260, widened variant containers to 184px and spaced six columns 200px apart, retaining their IDs and three rows. Read-back confirmed all 18 variants and inner widths; a subsequent PNG export showed separated buttons, readable labels and visible focus outlines. This is a layout correction, not completion of button state coverage or accessibility validation. In particular the loading specimen still displays the same label as the default and requires the approved pending-state treatment. The remaining Stage 1 variants and Stages 2–5 are outstanding; no completion or consolidated approval is claimed.

### Penpot Stage 1 checkpoint — loading labels and core variant construction

Continued from GitHub `5ef0fdc` on 2026-12-01 IST, without repeating the migration audit or primary layout correction. Updated the three imported primary Loading variants to **Saving…**, retaining 184px outer / 176px inner widths. Successful mutation read-back returned the new labels and widths for Small `682ba182-da42-5eea-aa33-aed4250c4732`, Medium `111f653b-67ac-5122-92f5-c09c4c4b390e`, Large `68ff6f7b-dd64-5619-83d0-92d8ab4c4d90`. This corrects the indistinguishable pending label; it does not establish animated behavior, duplicate-action prevention or runtime accessibility.

Added page **02 — Core variants · Batch 06**, ID `ddebeaaa-7f73-80ab-8009-0719287fdb05`, in the existing Penpot file. Existing imported components and pages retained. New native main-component variant containers:

| Container | Penpot shape ID | Confirmed construction |
|---|---|---|
| CMP-03 Secondary / Light | `ddebeaaa-7f73-80ab-8009-0719385269ce` | 18 variants: Small/Medium/Large × Default/Hover/Pressed/Focused/Disabled/Loading |
| CMP-03 Tertiary / Light | `ddebeaaa-7f73-80ab-8009-071966e52e7c` | 18 variants, same size/state axes |
| CMP-03 Destructive / Light | `ddebeaaa-7f73-80ab-8009-071969d27176` | 18 variants, outlined error treatment; tinted hover/pressed |
| CMP-03 Icon-only / Light | `ddebeaaa-7f73-80ab-8009-07196d4c5924` | 18 variants, same size/state axes; accessible-name intent recorded as metadata |
| CMP-05 Text / Light | `ddebeaaa-7f73-80ab-8009-071a1e5daa6a` | 7 medium-height states: Default/Hover/Focused/Disabled/Read-only/Invalid/Loading |
| CMP-05 Email / Light | `ddebeaaa-7f73-80ab-8009-071a1fa3ec3f` | Same 7 states |
| CMP-05 Password / Light | `ddebeaaa-7f73-80ab-8009-071a2249b218` | Same 7 states |
| CMP-05 Search / Light | `ddebeaaa-7f73-80ab-8009-071a2407b267` | Same 7 states |

The eight successful container responses represent 100 new main-component variants, not 100 completed component families. Secondary variant-property read-back confirmed all 18 Size/State combinations. Secondary PNG export inspected: three separated rows, readable labels, visible focus outlines, distinct hover/pressed surfaces and pending labels. Other new containers have successful construction responses but no completed screenshot review. All these sets remain Light-only; additional sizes/states and theme coverage require continued construction and validation. Icon-only pending indication, disabled differentiation, focus adjacency, target size and full form behavior need review; metadata is not an accessible implementation.

Added ten approved 6%/12% secondary surface mixes across five palettes as color tokens `color.secondaryHover[-1…-4]` and `color.secondaryPressed[-1…-4]` in **Mudra/Batch06 derived states**; no existing palette value changed. Secondary hover/pressed surfaces bind to these tokens. Button control sizes and radii bind to imported dimension/component tokens; label/fill/stroke colors use existing semantic/component aliases. Form text uses imported typography assets with semantic color bindings. No claim that every property is bound or every required contrast pair has been retested.

Recovery during construction: variant grouping initially rejected non-component boards; converted those same boards to native main components and successfully grouped them (no duplicate replacement set). A blank helper-text name was rejected in the first Text specimen; the partial text and board were reused and repaired before completing its set.

**Interrupted batch:** Number, Hex, Select and Text area construction returned a 120-second timeout. A subsequent read-only state check failed with “plugin tab appears to be suspended … no heartbeat for 195s.” These four sets are **not counted** as created or validated; inspect the current page and persistent `storage.forms` before retrying, as partial writes may exist. Native attempts to focus the Penpot tab were rejected because the browser state changed; no reload, deletion or credential operation was performed. If the interrupted Number or Text area specimens exist, correct the draft example text before acceptance: use an approved bounded numeric control (not a reminder-interval setting; automatic reminders are excluded) and the approved message limit of 1000 characters (not the draft 500 counter).

Resume with that targeted interrupted-batch recovery, then finish Stage 1 before Stages 2–5. Do not repeat the primary layout correction or migration audit. Stage 1 is partial; document-specific components, remaining families, visual identity and consolidated validation remain outstanding. WP-0203 stays In progress and is not ready for consolidated approval; WP-0204 and production implementation remain unauthorized.

## Non-negotiable design constraints

The current visual deliverables are the canonical HTML pair above; any earlier tool-specific exit language is historical and superseded.
Five immutable built-ins incl Light/Dark; System preference not sixth. Guest/public Light. Three saved custom themes/account. Theme Studio isolated, explicit Save/Save & Apply, bounded opaque six-digit hex and curated typography/density/shadows, no arbitrary CSS/fonts or per-component overrides. Relevant contrast checks normal text 4.5:1, large text 3:1, relevant non-text 3:1 with exceptions; labels/icons and visible focus. No certification claim. Original PDF, field geometry, recipient identity semantics and signature ink independent of app theme. Preserve all 65 wireframe decisions. The approved visual references exist; complete production token binding and accessibility verification remain outstanding.

## Review and exit
Batches 01–05 approved; the accepted HTML design system and 26-screen connected reference satisfy the chosen visual medium for WP-0203/0204/0205. Consolidated Batch 06/G2 approval and tracked validation remain pending. No further design-tool construction. Storybook/tooling, schema, persistence and rendering implementation remain System Design decisions.

## v0.19 — Browser design reference supersedes Figma/Penpot construction

Owner directed a fresh HTML/CSS/vanilla JavaScript design system on 2026-12-01 IST after repeated Penpot heartbeat failures. Preserve historical Figma/Penpot evidence; no further migration audit or tool-specific construction is required. Browser references replace the editable design-tool deliverable, not the approved product scope or five palettes, 36 families, token rules or 26 UI records. The owner accepted the visual design system and subsequently all 26 screen designs with preparation changes in revision 02 (DOC-011 v0.14).

- [Design-system reference](../../design-reference/design-system.html), commit `41f6f09177e2d5358c43086c5beb6eb0855a011d`, exact reviewed Git blob `92e142d43816b7e044d01d4907ebeec5f407aaa3`: five themes, 36 family specimens, three densities, 20 theme control values and interactive button playground instead of exhaustive static button catalogue.
- [All 26 screens, revision 02](../../design-reference/index.html), commit `5cd9f29ed90653b498dfd353de1582ce72ef3e2e`, exact reviewed Git blob `8f0d556c0efe818f269d18ec25e2860e473dd4c5`: connected review toolbar, registered theme selector, public/guest Light, responsive views and preparation amendment.
- Previously executed browser smoke tests reported 156/156 render checks across six widths (320,390,768,1024,1280,1440), no observed runtime errors or page-level horizontal overflow, six demo interaction checks for initial revision and targeted preparation checks for revision 02. Design-system smoke tests reported 36/36 family rendering, theme switching and loading-state preview. These checks were not rerun during repository catch-up.
- Source ZIP was delivered separately; standalone HTML is versioned here, modular source archive and test scripts not yet committed. No bundled font binaries. External approved font rendering, complete state/accessibility validation, PDF overlay fixtures, exact production token contracts and real interactions remain outstanding. These are visual prototypes using synthetic data, not application implementation or security/ accessibility certification.

WP-0203/0204/0205 visual review evidence is recorded; consolidated closeout and exact G2 approval with remaining limitations still pending. G3 remains required before application implementation. The HTML decision supersedes earlier requirements to finish the Figma/Penpot library; the previous tool references remain historical evidence.

## v0.20 — Modular source archive

Recovered and archived all 16 original modular source members, build and test scripts/results in [design-reference/source](../../design-reference/source/ARCHIVE.md). The original standalone HTML and source-member hashes match the recovered files; canonical visual references unchanged. The prior session recorded a byte-identical rebuild and 156/156 viewport checks plus six targeted preparation checks with no reported overflow or runtime errors; recovered results rechecked. External font rendering, full state/token/visual/accessibility and PDF-overlay fixtures remain open. The compressed ZIP itself is not tracked. No scope, palette, approved wireframe, graph or production implementation changes. Batch 06 consolidated closeout remains pending.

## v0.21 — Canonical HTML reference direction

Owner explicitly directed that the two Git-tracked standalone HTML files be the single visual source of truth throughout documentation on 2026-12-01 IST. [Design system](../../design-reference/design-system.html) — blob `92e142d43816b7e044d01d4907ebeec5f407aaa3`; [26-screen revision 02](../../design-reference/index.html) — blob `8f0d556c0efe818f269d18ec25e2860e473dd4c5`. Removed obsolete Figma hyperlinks from active documentation; retained historical approval, construction and test evidence as plain text. The source archive remains reproducibility evidence, not a second visual authority. No approved palette, component, layout, business rule, screen ID, design asset or graph change. G2 consolidated approval is not inferred from the reference-medium decision.

## G2 consolidated approval — 2026-12-01 IST

Product owner explicitly approved: “I approve G2 and DOC-012 v0.21, including the canonical HTML design references and previously documented deferred validation requirements. Record approval in GitHub and begin WP-0301 High-Level System Architecture.” Approval applies to exact v0.21 at commit `962a97985ece290b5046309546c531e010ca23e9`; only approval metadata and this record appended. WP-0203/0204/0205 and PHASE-002 closed for design review. Historical pending statements remain checkpoint history. All production component-state/token, font/rendering, accessibility, real PDF overlay/embedding and actual backend/auth/API integration checks remain required and are carried into [DOC-013](../03-architecture/HLD.md). No visual asset, business rule, or palette changed. G3 remains pending.

<!-- mudra-graph
[
  {
    "id": "DOC-012",
    "type": "document",
    "title": "Design System & Visual Identity",
    "edges": [
      {
        "to": "DOC-011",
        "type": "depends_on"
      },
      {
        "to": "DOC-008",
        "type": "depends_on"
      },
      {
        "to": "DOC-009",
        "type": "depends_on"
      },
      {
        "to": "REQ-022",
        "type": "relates_to"
      },
      {
        "to": "REQ-023",
        "type": "relates_to"
      },
      {
        "to": "REQ-024",
        "type": "relates_to"
      },
      {
        "to": "REQ-025",
        "type": "relates_to"
      },
      {
        "to": "REQ-026",
        "type": "relates_to"
      },
      {
        "to": "FEAT-013",
        "type": "relates_to"
      },
      {
        "to": "FEAT-014",
        "type": "relates_to"
      },
      {
        "to": "FEAT-015",
        "type": "relates_to"
      },
      {
        "to": "UI-022",
        "type": "relates_to"
      },
      {
        "to": "UI-023",
        "type": "relates_to"
      },
      {
        "to": "UI-024",
        "type": "relates_to"
      },
      {
        "to": "UI-026",
        "type": "relates_to"
      }
    ]
  }
]
-->


## Source-owned developer component examples — owner-approved supplement, 2026-12-17 IST

Owner confirmed in the frontend conversation the source-owned preview/copy direction and size naming (recorded against [PR #138](https://github.com/gouthammanigonda/mudra/pull/138), DOC-012 v0.21). Existing visual approval and canonical HTML remain unchanged. Control sizes are small/medium/large; typography desktop aliases xs=12, s=13, m=14, l=16, xl=20, 2xl=32, 3xl=48, 4xl=56. Keep responsive/theme scaling, role typography and semantic elements separate. Existing role-only calls remain compatible; explicit size+role must match the approved mapping.

FE-ANTD-02: colocate typed example props with the real source component or actual direct AntD consumer configuration. Render all applicable combinations using those exports; derive copyable JSX and imports from the same props. Enabled action specimens copy on activation; disabled/pending and stateful controls have a separate accessible copy action. Preserve interaction, keyboard and responsive behavior and give copy success/failure feedback. No separate simulated widget implementations, private data or new visual values. Five themes and three densities remain required; new success/warning button variants are not approved merely by preview. Complete cleanup verification before preview; owner visual acceptance before screen reconciliation.

### Owner-approved catalog scope — 2026-12-26 IST

For FE-FND-02–04 and FE-ANTD-02 reconciliation on [PR #138](https://github.com/gouthammanigonda/mudra/pull/138), the owner scoped the developer `ComponentCatalog` strictly to **five component families**:

1. **Typography (`CMP-01`)** — all 11 visual roles across 8 desktop size aliases (`xs`–`4xl`), semantic elements (`h1`–`h6`, `p`, `span`, `div`, `label`), and `--text` / `--muted` color roles.
2. **Icon (`CMP-02`)** — all 16 outline icons plus the multicolor `google` mark in 3 sizes (`16`, `20`, `24`), informative and decorative modes, and `DocumentIllustration`.
3. **Button (`CMP-03`)** — all 5 variants (`primary`, `secondary`, `tertiary`, `destructive`, `icon`), 3 sizes (`small`, `medium`, `large`), 3 states (`default`, `disabled`, `pending`), and icon/plain combinations (81 specimens).
4. **Card (`CMP-16`)** — `Card` (`neutral`, `emphasis`; `headingAs`: `h2`–`h4`) and `SummaryCard` (`default`, `emphasis`, `disabled`).
5. **Dialog (Modal) (`CMP-21`)** — scoped AntD `Modal` variants (`default`, `wide`, `pending`, `no-footer`) via source-owned `DialogExample`, excluding `Sheet` (`Drawer`) from the catalog.

All other component families are removed from the developer **catalog only**. Their production implementations, `apps/web/src/shared/ui` exports, individual Storybook stories, unit tests, and browser acceptance specs remain preserved. Existing JSX generation, clipboard feedback, theme/density infrastructure, and canonical design HTML (`design-reference/design-system.html`, `design-reference/index.html`) remain unchanged. Prior 36-family showcase notes represent historical candidate state superseded for catalog scope only.

**FE-FND-05 acceptance record (2026-12-26 IST):** Candidate `a3f03853da3bbc4f983ec0b69dd5f857f44d0984` passed all four CI workflows (`51914449282`, `51914449273`, `51914449300`, `51914449245`) and received **product owner visual approval** of the five-family catalog on 2026-12-26. Source-level keyboard, ARIA, live-region, focus-return, and clipboard-fallback audit found no defects. Manual **VoiceOver** screen-reader verification and **non-Chromium (Safari/Firefox) live clipboard** testing remain pending owner-interactive checks.
