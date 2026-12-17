import type { ReactNode } from 'react';
import type { CoreSpecimenProps } from '../specimens/CoreSpecimens';
import { ThemeCardSpecimen } from './ThemeCardSpecimen';
import cardsSource from './ThemeCardSpecimen.tsx?raw';
import { StudioSpecimen } from './StudioSpecimen';
import studioSource from './StudioSpecimen.tsx?raw';
import { CatalogExample } from './CatalogExample';
import catalogSource from './CatalogExample.tsx?raw';
import { PreviewGrid, type PreviewExample } from './PreviewGrid';
import { sourceModuleExample } from './sourceModuleExample';

export function getThemeExamples({
  preset,
  density,
}: CoreSpecimenProps): Record<string, readonly PreviewExample[]> {
  const card = (variant: 'presets' | 'custom' | 'pending', label: string) =>
    sourceModuleExample(
      variant,
      label,
      'ThemeCardSpecimen',
      { preset, density, variant },
      cardsSource,
      (props) => <ThemeCardSpecimen {...props} />,
      'shared/ui/theme-patterns/ThemeCardSpecimen.tsx',
    );
  const studio = (variant: 'default' | 'invalid' | 'active', label: string) =>
    sourceModuleExample(
      variant,
      label,
      'StudioSpecimen',
      { preset, density, variant },
      studioSource,
      (props) => <StudioSpecimen {...props} />,
      'shared/ui/theme-patterns/StudioSpecimen.tsx',
    );
  return {
    'CMP-34': [
      card('presets', 'Five built-in themes'),
      card('custom', 'Custom theme actions'),
      card('pending', 'Applying theme'),
    ],
    'CMP-35': [
      studio('default', 'Editable theme'),
      studio('invalid', 'Invalid color draft'),
      studio('active', 'Editing active theme'),
    ],
    'CMP-36': [
      sourceModuleExample(
        'catalog',
        'Search and filter catalog',
        'CatalogExample',
        { preset, density },
        catalogSource,
        (props) => <CatalogExample {...props} />,
        'shared/ui/theme-patterns/CatalogExample.tsx',
      ),
    ],
  };
}

const names: Record<string, string> = {
  'CMP-34': 'Theme card',
  'CMP-35': 'Theme Studio',
  'CMP-36': 'Component catalog',
};

export function getThemeSpecimens(props: CoreSpecimenProps): Record<string, ReactNode> {
  return Object.fromEntries(
    Object.entries(getThemeExamples(props)).map(([id, examples]) => [
      id,
      <PreviewGrid key={id} name={names[id] ?? id} examples={examples} wide />,
    ]),
  );
}
