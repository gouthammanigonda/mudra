import { presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { SigningPatterns } from './SigningPatternsSpecimen';

export { SigningPatterns } from './SigningPatternsSpecimen';

const meta = {
  title: 'PDF/Signing presentation',
  component: SigningPatterns,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof SigningPatterns>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
