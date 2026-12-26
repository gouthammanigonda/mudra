import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from '../../theme/ThemeScope';
import { Button, Typography } from '../index';
import { OverlayExamples } from './OverlayExamples';
import type { CoreSpecimenProps } from './CoreSpecimens';
import './specimens.scss';

export function OverlaySpecimens({ preset, density }: CoreSpecimenProps) {
  return (
    <ThemeScope mode="public">
      <div className="mudra-specimens">
        <ThemeScope
          mode="preview"
          selection={{
            kind: 'custom',
            preset,
            editable: { ...getPresetEditableTheme(preset), density },
          }}
        >
          <main className="mudra-specimens">
            <Typography as="h1" role="page-title">
              Scoped overlays
            </Typography>
            <OverlayExamples />
          </main>
        </ThemeScope>
        <Button label="Outer application action" />
      </div>
    </ThemeScope>
  );
}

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
