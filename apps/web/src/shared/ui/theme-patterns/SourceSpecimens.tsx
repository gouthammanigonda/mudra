import { useState, type ReactNode } from 'react';
import { Button, buttonExamples } from '../Button';
import { Typography, typographyExamples } from '../Typography';
import { Icon, DocumentIllustration, iconExamples } from '../Icon';
import { Link, linkExamples } from '../Link';
import { TextInput, textInputExamples } from '../fields/TextInput';
import { Textarea, textareaExamples } from '../fields/Textarea';
import { Card, cardExamples } from '../display/Card';
import { StatusIndicator, statusExamples } from '../display/StatusIndicator';
import { PreviewGrid, type PreviewExample } from './PreviewGrid';
import { controlledSnippet, exampleSnippet } from './exampleJsx';
import { getSelectionSpecimens } from '../specimens/SelectionExamples';
import { getNavigationSpecimens } from '../specimens/NavigationCatalog';
import { getFeedbackSpecimens } from '../specimens/FeedbackCatalog';
import { getUploadSpecimens } from '../specimens/UploadCatalog';
import { getPdfSpecimens } from '../../pdf/PdfCatalog';

function InputExample({ example }: { example: (typeof textInputExamples)[number] }) {
  const [value, setValue] = useState(example.props.value);
  return <TextInput {...example.props} value={value} onValueChange={setValue} />;
}

function TextareaExample({ example }: { example: (typeof textareaExamples)[number] }) {
  const [value, setValue] = useState(example.props.value);
  return <Textarea {...example.props} value={value} onValueChange={setValue} />;
}

function grid(name: string, examples: readonly PreviewExample[]) {
  return <PreviewGrid key={name} name={name} examples={examples} />;
}

export function getSourceSpecimens(): Record<string, ReactNode> {
  return {
    ...getSelectionSpecimens(),
    ...getNavigationSpecimens(),
    ...getFeedbackSpecimens(),
    ...getUploadSpecimens(),
    ...getPdfSpecimens(),
    'CMP-01': grid(
      'Typography',
      typographyExamples.map((example) => ({
        ...example,
        code: exampleSnippet('Typography', example.props),
        render: () => <Typography {...example.props} />,
      })),
    ),
    'CMP-02': grid('Icon and illustration', [
      ...iconExamples.map((example) => ({
        ...example,
        code: exampleSnippet('Icon', example.props),
        render: () => <Icon {...example.props} />,
      })),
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
    'CMP-04': (
      <>
        {grid(
          'Link',
          linkExamples.map((example) => ({
            ...example,
            code: exampleSnippet('Link', example.props),
            render: () => (
              <div style={{ background: 'var(--' + example.props.background + ')' }}>
                <Link {...example.props} />
              </div>
            ),
          })),
        )}
        <p id="catalog-link-target">Synthetic link destination.</p>
      </>
    ),
    'CMP-05': grid(
      'Text input',
      textInputExamples.map((example) => ({
        ...example,
        code: controlledSnippet('TextInput', example.props),
        render: () => <InputExample example={example} />,
      })),
    ),
    'CMP-06': grid(
      'Textarea',
      textareaExamples.map((example) => ({
        ...example,
        code: controlledSnippet('Textarea', example.props),
        render: () => <TextareaExample example={example} />,
      })),
    ),
    'CMP-16': grid(
      'Card',
      cardExamples.map((example) => ({
        ...example,
        code: exampleSnippet('Card', example.props),
        render: () => <Card {...example.props} />,
      })),
    ),
    'CMP-17': grid(
      'Status indicator',
      statusExamples.map((example) => ({
        ...example,
        code: exampleSnippet('StatusIndicator', example.props),
        render: () => <StatusIndicator {...example.props} />,
      })),
    ),
  };
}
