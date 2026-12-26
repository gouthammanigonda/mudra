import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from '../../theme/ThemeScope';
import { Typography } from '../index';
import { DocumentListExamples } from './DocumentListExamples';
import type { CoreSpecimenProps } from './CoreSpecimens';
import './specimens.scss';

export function ListSpecimens({ preset, density }: CoreSpecimenProps) {
  return (
    <ThemeScope
      mode="preview"
      selection={{
        kind: 'custom',
        preset,
        editable: { ...getPresetEditableTheme(preset), density },
      }}
    >
      <main className="mudra-specimens">
        <Typography as="h1" role="page-title">
          Documents
        </Typography>
        <DocumentListExamples />
      </main>
    </ThemeScope>
  );
}

const meta = {
  title: 'Display/Lists and filters',
  component: ListSpecimens,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof ListSpecimens>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
