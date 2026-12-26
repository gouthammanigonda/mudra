import type { CatalogEntry } from './ComponentCatalog';

// Reuse existing interactive stories for full specimens referenced by the catalog.
const storyIds = {
  core: 'core-foundations',
  display: 'display-cards-and-status',
  overlay: 'overlays-scoped-controls',
} as const;

// Owner-approved catalog scope (2026-12-26): showcase only these five component families.
const families = [
  {
    id: 'CMP-01',
    name: 'Typography',
    category: 'Foundations',
    variants:
      '11 visual roles across 8 desktop size aliases (xs–4xl), semantic elements (h1–h6, p, span, div, label), and --text / --muted color roles.',
    tokens: ['--display', '--ui', '--text', '--muted', '--type-page-title-size'],
    destination: 'core',
  },
  {
    id: 'CMP-02',
    name: 'Icon',
    category: 'Foundations',
    variants:
      '16 outline icons plus the multicolor Google mark in 3 sizes (16, 20, 24), informative and decorative modes, and DocumentIllustration.',
    tokens: ['--text', '--primary', '--accent-soft'],
    destination: 'core',
  },
  {
    id: 'CMP-03',
    name: 'Button',
    category: 'Actions',
    variants:
      'Primary, secondary, tertiary, destructive and icon-only variants. Three sizes (small, medium, large), default, disabled and pending states, with or without icons.',
    tokens: ['--primary → --button-bg', '--on-primary → --button-fg', '--error', '--focus'],
    destination: 'core',
  },
  {
    id: 'CMP-16',
    name: 'Card',
    category: 'Display',
    variants:
      'Card (neutral and emphasis variants; headingAs h2–h4) and SummaryCard (default, emphasis and disabled states).',
    tokens: [
      '--surface → --card-bg',
      '--canvas',
      '--accent-soft',
      '--card-radius',
      '--major-radius',
    ],
    destination: 'display',
  },
  {
    id: 'CMP-21',
    name: 'Dialog (Modal)',
    category: 'Overlays',
    variants: 'Default (440px), wide (760px), non-dismissible pending and footer-less modals.',
    tokens: ['--surface', '--control-border', '--major-radius', '--focus'],
    destination: 'overlay',
  },
] as const;

export function getCatalogEntries(preset: string, density: string): CatalogEntry[] {
  return families.map(({ destination, ...entry }) => {
    const storyId = storyIds[destination] + '--specimens';
    const query = new URLSearchParams({
      id: storyId,
      args: 'preset:' + preset + ';density:' + density,
    });
    return { ...entry, specimenHref: './iframe.html?' + query };
  });
}
