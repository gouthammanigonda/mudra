import { presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { OverlaySpecimens } from './OverlaysSpecimen';

export { OverlaySpecimens } from './OverlaysSpecimen';

const meta = {
  title: 'Overlays/Scoped controls',
  component: OverlaySpecimens,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof OverlaySpecimens>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
