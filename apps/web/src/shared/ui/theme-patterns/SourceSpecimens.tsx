import type { ReactNode } from 'react';
import { Button, buttonExamples } from '../Button';
import { Typography, typographyExamples } from '../Typography';
import { Icon, DocumentIllustration, iconExamples } from '../Icon';
import { Card, SummaryCard, cardExamples, summaryCardExamples } from '../display/Card';
import { DialogExample, dialogExampleVariants } from '../overlays/DialogExample';
import dialogSource from '../overlays/DialogExample.tsx?raw';
import { PreviewGrid, type PreviewExample } from './PreviewGrid';
import { callbackSnippet, exampleSnippet } from './exampleJsx';
import { sourceModuleExample } from './sourceModuleExample';

function grid(name: string, examples: readonly PreviewExample[], wide = false) {
  return <PreviewGrid key={name} name={name} examples={examples} wide={wide} />;
}

const dialogVariantLabels: Record<(typeof dialogExampleVariants)[number], string> = {
  default: 'Default',
  wide: 'Wide',
  pending: 'Pending',
  'no-footer': 'Without footer',
};

/** Owner-approved catalog scope (2026-12-26): Typography, Icon, Button, Card and Dialog (Modal). */
export function getSourceSpecimens(): Record<string, ReactNode> {
  return {
    'CMP-01': grid(
      'Typography',
      typographyExamples.map((example) => ({
        ...example,
        code: exampleSnippet('Typography', example.props),
        render: () => <Typography {...example.props} />,
      })),
    ),
    'CMP-02': grid('Icon', [
      ...iconExamples.map((example) => ({
        ...example,
        code: exampleSnippet('Icon', example.props),
        render: () => <Icon {...example.props} />,
      })),
      {
        id: 'decorative-file-20',
        label: 'decorative · file · 20',
        code: exampleSnippet('Icon', { name: 'file', size: 20 }),
        render: () => <Icon name="file" size={20} />,
      },
      {
        id: 'illustration',
        label: 'Document illustration',
        code: exampleSnippet('DocumentIllustration', {}),
        render: () => <DocumentIllustration />,
      },
    ]),
    'CMP-03': grid(
      'Button',
      buttonExamples.map((example) => ({
        ...example,
        code: exampleSnippet('Button', example.props),
        render: (copy) => (
          <Button {...example.props} {...(example.copyOnActivate ? { onClick: copy } : {})} />
        ),
      })),
    ),
    'CMP-16': grid('Card', [
      ...cardExamples.map((example) => ({
        ...example,
        code: exampleSnippet('Card', example.props),
        render: () => <Card {...example.props} />,
      })),
      ...summaryCardExamples.map((example) => ({
        ...example,
        code: callbackSnippet('SummaryCard', example.props, 'onSelect'),
        render: (copy: () => void) => (
          <SummaryCard
            {...example.props}
            onSelect={example.copyOnActivate ? copy : () => undefined}
          />
        ),
      })),
    ]),
    'CMP-21': grid(
      'Dialog (Modal)',
      dialogExampleVariants.map((variant) =>
        sourceModuleExample(
          variant,
          dialogVariantLabels[variant],
          'DialogExample',
          { variant },
          dialogSource,
          (props) => <DialogExample {...props} />,
          'shared/ui/overlays/DialogExample.tsx',
        ),
      ),
      true,
    ),
  };
}
