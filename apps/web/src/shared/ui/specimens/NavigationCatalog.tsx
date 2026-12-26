import type { ReactNode } from 'react';
import { TabExamples } from './TabExamples';
import tabsSource from './TabExamples.tsx?raw';
import { NavigationExamples } from './NavigationExamples';
import navigationSource from './NavigationExamples.tsx?raw';
import { StepperExamples } from './StepperExamples';
import stepsSource from './StepperExamples.tsx?raw';
import { DocumentListExamples } from './DocumentListExamples';
import listSource from './DocumentListExamples.tsx?raw';
import { PreviewGrid, type PreviewExample } from '../theme-patterns/PreviewGrid';
import { sourceModuleExample } from '../theme-patterns/sourceModuleExample';

export function getNavigationExamples(): Record<string, readonly PreviewExample[]> {
  return {
    'CMP-13': (['tabs', 'segmented'] as const).map((mode) =>
      sourceModuleExample(
        mode,
        mode === 'tabs' ? 'Settings tabs' : 'Document scope',
        'TabExamples',
        { mode },
        tabsSource,
        (props) => <TabExamples {...props} />,
      ),
    ),
    'CMP-14': (['expanded', 'collapsed', 'drawer'] as const).map((variant) =>
      sourceModuleExample(
        variant,
        variant + ' navigation',
        'NavigationExamples',
        { variant },
        navigationSource,
        (props) => <NavigationExamples {...props} />,
      ),
    ),
    'CMP-15': (['interactive', 'locked', 'progress'] as const).map((variant) =>
      sourceModuleExample(
        variant,
        variant + ' steps',
        'StepperExamples',
        { variant },
        stepsSource,
        (props) => <StepperExamples {...props} />,
      ),
    ),
    'CMP-18': (['table', 'empty'] as const).map((variant) =>
      sourceModuleExample(
        variant,
        variant === 'table' ? 'Sortable and paginated' : 'Empty results',
        'DocumentListExamples',
        { variant },
        listSource,
        (props) => <DocumentListExamples {...props} />,
      ),
    ),
    'CMP-19': (['combined', 'responsive'] as const).map((variant) =>
      sourceModuleExample(
        variant,
        variant === 'combined' ? 'Search, status, sort and date' : 'Responsive filters and drawer',
        'DocumentListExamples',
        { variant },
        listSource,
        (props) => <DocumentListExamples {...props} />,
      ),
    ),
  };
}

const names: Record<string, string> = {
  'CMP-13': 'Tabs and segmented control',
  'CMP-14': 'Navigation',
  'CMP-15': 'Stepper',
  'CMP-18': 'Table and list',
  'CMP-19': 'Search and filter toolbar',
};

export function getNavigationSpecimens(): Record<string, ReactNode> {
  return Object.fromEntries(
    Object.entries(getNavigationExamples()).map(([id, examples]) => [
      id,
      <PreviewGrid key={id} name={names[id] ?? id} examples={examples} wide />,
    ]),
  );
}
