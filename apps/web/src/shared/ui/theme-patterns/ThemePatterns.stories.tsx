import { presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemePatterns } from './ThemePatternsSpecimen';

export { ThemePatterns } from './ThemePatternsSpecimen';

const meta = {
  title: 'Theme/Presentation',
  component: ThemePatterns,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof ThemePatterns>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
