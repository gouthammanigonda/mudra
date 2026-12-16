import { presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { WorkspaceSpecimens } from './WorkspaceSpecimen';

export { WorkspaceSpecimens } from './WorkspaceSpecimen';

const meta = {
  title: 'Navigation/Workspace shell',
  component: WorkspaceSpecimens,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof WorkspaceSpecimens>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
