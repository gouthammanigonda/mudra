import { presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { CoreSpecimens } from './CoreSpecimens';

const meta = {
  title: 'Core/Foundations',
  component: CoreSpecimens,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof CoreSpecimens>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Specimens: Story = {};
