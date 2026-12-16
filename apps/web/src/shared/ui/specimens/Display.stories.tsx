import { presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { DisplaySpecimens } from './DisplaySpecimen';

export { DisplaySpecimens } from './DisplaySpecimen';

const meta = {
  title: 'Display/Cards and status',
  component: DisplaySpecimens,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof DisplaySpecimens>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
