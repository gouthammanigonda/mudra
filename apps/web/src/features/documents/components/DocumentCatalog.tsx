import type { ReactNode } from 'react';
import { DocumentExamples } from './DocumentExamples';
import source from './DocumentExamples.tsx?raw';
import { PreviewGrid, type PreviewExample } from '../../../shared/ui/theme-patterns/PreviewGrid';
import { sourceModuleExample } from '../../../shared/ui/theme-patterns/sourceModuleExample';

export function getDocumentExamples(): Record<string, readonly PreviewExample[]> {
  const example = (
    variant: Parameters<typeof DocumentExamples>[0]['variant'] & string,
    label: string,
  ) =>
    sourceModuleExample(
      variant,
      label,
      'DocumentExamples',
      { variant },
      source,
      (props) => <DocumentExamples {...props} />,
      'features/documents/components/DocumentExamples.tsx',
    );
  return {
    'CMP-25': [
      example('recipients', 'Recipient editor and delivery'),
      example('recipient-error', 'Validation error'),
      example('recipient-disabled', 'Disabled editor'),
    ],
    'CMP-26': [example('summary', 'Dashboard counts'), example('summary-empty', 'Zero counts')],
    'CMP-27': [
      example('timeline', 'Activity timeline'),
      example('timeline-empty', 'Empty activity'),
    ],
  };
}

const names: Record<string, string> = {
  'CMP-25': 'Recipient row',
  'CMP-26': 'Dashboard summary',
  'CMP-27': 'Activity timeline',
};

export function getDocumentSpecimens(): Record<string, ReactNode> {
  return Object.fromEntries(
    Object.entries(getDocumentExamples()).map(([id, examples]) => [
      id,
      <PreviewGrid key={id} name={names[id] ?? id} examples={examples} wide />,
    ]),
  );
}
