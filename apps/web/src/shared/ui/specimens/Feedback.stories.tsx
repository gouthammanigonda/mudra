import { presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { FeedbackSpecimens } from './FeedbackSpecimen';

export { FeedbackSpecimens } from './FeedbackSpecimen';

const meta = {
  title: 'Feedback/States',
  component: FeedbackSpecimens,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof FeedbackSpecimens>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
