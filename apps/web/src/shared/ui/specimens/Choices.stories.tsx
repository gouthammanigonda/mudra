import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Flex, Switch } from 'antd';
import { useState } from 'react';
import { ThemeScope } from '../../theme/ThemeScope';
import { Checkbox, RadioGroup, Select, Typography } from '../index';
import type { CoreSpecimenProps } from './CoreSpecimens';
import './specimens.scss';

const options = [
  { value: 'signer', label: 'Signer' },
  { value: 'viewer', label: 'Viewer' },
  { value: 'unavailable', label: 'Unavailable', disabled: true },
];

export function ChoiceSpecimens({ preset, density }: CoreSpecimenProps) {
  const [role, setRole] = useState('');
  const [selected, setSelected] = useState(false);
  const [aggregate, setAggregate] = useState(false);
  const [mixed, setMixed] = useState(true);
  const [radio, setRadio] = useState('signer');
  const [showHints, setShowHints] = useState(false);
  return (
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
          Choice controls
        </Typography>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-07 Select
          </Typography>
          <Select
            label="Recipient role"
            value={role}
            onValueChange={setRole}
            options={options}
            placeholder="Choose a role"
            required
            error={role === '' ? 'Choose a recipient role.' : undefined}
          />
          <Select
            label="Unavailable select"
            value="signer"
            onValueChange={() => undefined}
            options={options}
            disabled
          />
        </section>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-08 Checkbox
          </Typography>
          <Checkbox label="Required field" checked={selected} onCheckedChange={setSelected} />
          <Checkbox
            label="Select all recipients"
            checked={aggregate}
            indeterminate={mixed}
            onCheckedChange={(checked) => {
              setAggregate(checked);
              setMixed(false);
            }}
          />
          <Checkbox
            label="Unavailable checkbox"
            checked={false}
            onCheckedChange={() => undefined}
            disabled
          />
        </section>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-09 Radio group
          </Typography>
          <RadioGroup
            label="Role preference"
            options={options}
            value={radio}
            onValueChange={setRadio}
            allowClear
          />
        </section>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-10 Switch
          </Typography>
          <Flex align="center" gap={8}>
            <Switch aria-label="Show hints" checked={showHints} onChange={setShowHints} />
            <span>Show hints</span>
          </Flex>
          <Flex align="center" gap={8}>
            <Switch aria-label="Unavailable setting" checked disabled />
            <span>Unavailable setting</span>
          </Flex>
        </section>
      </main>
    </ThemeScope>
  );
}

const meta = {
  title: 'Forms/Choice controls',
  component: ChoiceSpecimens,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof ChoiceSpecimens>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
