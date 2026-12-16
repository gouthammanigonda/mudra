import { presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { PdfPatterns } from './PdfPatternsSpecimen';

export { PdfPatterns } from './PdfPatternsSpecimen';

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
