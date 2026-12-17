import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from '../../theme/ThemeScope';
import type { CoreSpecimenProps } from './CoreSpecimens';
import './specimens.scss';
import { Typography } from '../index';
import { UploadExamples } from './UploadExamples';

export function UploadSpecimens({ preset, density }: CoreSpecimenProps) {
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
          Upload components
        </Typography>
        <UploadExamples />
      </main>
    </ThemeScope>
  );
}

const meta = {
  title: 'Documents/Upload',
  component: UploadSpecimens,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof UploadSpecimens>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
