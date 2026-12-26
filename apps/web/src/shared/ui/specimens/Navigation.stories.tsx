import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from '../../theme/ThemeScope';
import { Typography } from '../index';
import { TabExamples } from './TabExamples';
import { NavigationExamples } from './NavigationExamples';
import { StepperExamples } from './StepperExamples';
import type { CoreSpecimenProps } from './CoreSpecimens';
import './specimens.scss';

export function NavigationSpecimens({ preset, density }: CoreSpecimenProps) {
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
          Navigation components
        </Typography>
        <TabExamples />
        <NavigationExamples />
        <StepperExamples />
      </main>
    </ThemeScope>
  );
}

const meta = {
  title: 'Navigation/Primitives',
  component: NavigationSpecimens,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof NavigationSpecimens>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
