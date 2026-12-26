import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from '../theme/ThemeScope';
import type { CoreSpecimenProps } from '../ui/specimens/CoreSpecimens';
import '../ui/specimens/specimens.scss';
import { Typography } from '../ui';
import { PdfExamples } from './PdfExamples';

export function PdfPatterns({ preset, density }: CoreSpecimenProps) {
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
          PDF presentation patterns
        </Typography>
        <p>Synthetic pages only. No PDF loaded, edited or saved.</p>
        <PdfExamples />
      </main>
    </ThemeScope>
  );
}

const meta = {
  title: 'PDF/Presentation',
  component: PdfPatterns,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof PdfPatterns>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
