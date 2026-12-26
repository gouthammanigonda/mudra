import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from '../../../shared/theme/ThemeScope';
import type { CoreSpecimenProps } from '../../../shared/ui/specimens/CoreSpecimens';
import '../../../shared/ui/specimens/specimens.scss';
import { Typography } from '../../../shared/ui';
import { DocumentExamples } from './DocumentExamples';

export function DocumentPatterns({ preset, density }: CoreSpecimenProps) {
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
          Document patterns
        </Typography>
        <DocumentExamples />
      </main>
    </ThemeScope>
  );
}

const meta = {
  title: 'Documents/Patterns',
  component: DocumentPatterns,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof DocumentPatterns>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
