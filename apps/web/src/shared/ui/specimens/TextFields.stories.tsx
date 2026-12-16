import { presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { TextFieldSpecimens } from './TextFieldsSpecimen';

export { TextFieldSpecimens } from './TextFieldsSpecimen';

const meta = {
  title: 'Forms/Text fields',
  component: TextFieldSpecimens,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof TextFieldSpecimens>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
