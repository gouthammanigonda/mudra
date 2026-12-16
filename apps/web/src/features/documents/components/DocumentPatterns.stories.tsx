import { presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { DocumentPatterns } from './DocumentPatternsSpecimen';

export { DocumentPatterns } from './DocumentPatternsSpecimen';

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
