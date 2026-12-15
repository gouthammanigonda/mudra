import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { RuntimeLimitsSnapshot } from '../../../api/configuration';
import { ThemeScope } from '../../../shared/theme/ThemeScope';
import type { CoreSpecimenProps } from '../../../shared/ui/specimens/CoreSpecimens';
import { LocalPreparationFlow } from './LocalPreparationFlow';

// DOC-029 approved initial policy, injected only in Storybook.
const snapshot: RuntimeLimitsSnapshot = {
  revision: '1',
  limits: {
    maxPdfBytesPerRequest: 25_000_000,
    maxPdfFilesPerRequest: 10,
    maxPdfPagesPerRequest: 50,
    maxRecipientsPerRequest: 10,
    maxUploadedMarkBytes: 2_000_000,
  },
};

type Props = CoreSpecimenProps & {
  policy: 'approved' | 'small' | 'unavailable';
  sampleMode: boolean;
};

function Journey({ preset, density, policy, sampleMode }: Props) {
  const configuration =
    policy === 'unavailable'
      ? null
      : policy === 'small'
        ? {
            revision: '2',
            limits: {
              ...snapshot.limits,
              maxPdfBytesPerRequest: 2_400_000,
              maxPdfFilesPerRequest: 1,
              maxPdfPagesPerRequest: 2,
              maxRecipientsPerRequest: 1,
              maxUploadedMarkBytes: 128,
            },
          }
        : snapshot;
  return (
    <ThemeScope
      mode="preview"
      selection={{
        kind: 'custom',
        preset,
        editable: { ...getPresetEditableTheme(preset), density },
      }}
    >
      <LocalPreparationFlow
        key={policy + String(sampleMode)}
        configuration={configuration}
        sampleMode={sampleMode}
      />
    </ThemeScope>
  );
}

const meta = {
  title: 'Screens/Connected preparation',
  component: Journey,
  args: { preset: 'Light', density: 'Default', policy: 'approved', sampleMode: true },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
    policy: { control: 'select', options: ['approved', 'small', 'unavailable'] },
  },
} satisfies Meta<typeof Journey>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Flow: Story = {};
export const RealPdf: Story = { args: { sampleMode: false } };
export const TightLimits: Story = { args: { policy: 'small' } };
export const Unavailable: Story = { args: { policy: 'unavailable' } };
