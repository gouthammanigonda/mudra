import type { ReactNode } from 'react';
import { PdfExamples } from './PdfExamples';
import pdfSource from './PdfExamples.tsx?raw';
import { SigningExamples } from './SigningExamples';
import signingSource from './SigningExamples.tsx?raw';
import { PreviewGrid, type PreviewExample } from '../ui/theme-patterns/PreviewGrid';
import { sourceModuleExample } from '../ui/theme-patterns/sourceModuleExample';

export function getPdfExamples(): Record<string, readonly PreviewExample[]> {
  const pdf = (variant: Parameters<typeof PdfExamples>[0]['variant'] & string, label: string) =>
    sourceModuleExample(
      variant,
      label,
      'PdfExamples',
      { variant },
      pdfSource,
      (props) => <PdfExamples {...props} />,
      'shared/pdf/PdfExamples.tsx',
    );
  const signing = (
    variant: Parameters<typeof SigningExamples>[0]['variant'] & string,
    label: string,
  ) =>
    sourceModuleExample(
      variant,
      label,
      'SigningExamples',
      { variant },
      signingSource,
      (props) => <SigningExamples {...props} />,
      'shared/pdf/SigningExamples.tsx',
    );
  return {
    'CMP-28': [pdf('workspace', 'Workspace controls'), pdf('collapsed', 'Collapsed panels')],
    'CMP-29': [
      pdf('palette', 'Field types'),
      pdf('palette-disabled', 'Disabled palette'),
      pdf('overlays', 'Field types, assignment and overlay states'),
    ],
    'CMP-30': [
      pdf('properties', 'Signature properties'),
      pdf('text-properties', 'Text properties'),
      pdf('radio-properties', 'Radio properties'),
      pdf('locked-properties', 'Locked properties'),
    ],
    'CMP-31': [
      signing('navigator', 'Required and optional fields'),
      signing('complete', 'Completed fields'),
    ],
    'CMP-32': [
      signing('mark-type', 'Type signature'),
      signing('mark-draw', 'Draw specimen'),
      signing('mark-upload', 'Upload specimen'),
      signing('initials', 'Initials'),
    ],
    'CMP-33': [
      signing('review', 'Review and issues'),
      signing('pending', 'Pending submission'),
      signing('send', 'Review request'),
      signing('status', 'Confirmed submission states'),
    ],
  };
}

const names: Record<string, string> = {
  'CMP-28': 'PDF workspace frame',
  'CMP-29': 'Field palette and overlay',
  'CMP-30': 'Field properties',
  'CMP-31': 'Signing field navigator',
  'CMP-32': 'Mark creation',
  'CMP-33': 'Review and submission',
};

export function getPdfSpecimens(): Record<string, ReactNode> {
  return Object.fromEntries(
    Object.entries(getPdfExamples()).map(([id, examples]) => [
      id,
      <PreviewGrid key={id} name={names[id] ?? id} examples={examples} wide />,
    ]),
  );
}
