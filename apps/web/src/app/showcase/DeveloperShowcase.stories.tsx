import type { Meta, StoryObj } from '@storybook/react-vite';
import { DeveloperShowcase } from './DeveloperShowcase';
const meta = {
  title: 'Screens/UI-024 Developer showcase',
  component: DeveloperShowcase,
} satisfies Meta<typeof DeveloperShowcase>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Catalog: Story = {};
