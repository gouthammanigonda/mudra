import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Checkbox, Flex, Radio, Switch, Select } from 'antd';
import { useState } from 'react';
import { Field } from '../fields/Field';
import { labelSelectPopup } from '../fields/labelSelectPopup';
import { ThemeScope } from '../../theme/ThemeScope';
import { Button, Typography } from '../index';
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
          <Field
            label="Recipient role"
            required
            error={role === '' ? 'Choose a recipient role.' : undefined}
          >
            {(attributes) => (
              <Select<string>
                id={attributes.id}
                aria-label="Recipient role"
                popupRender={labelSelectPopup('Recipient role')}
                aria-required={attributes.required}
                aria-invalid={attributes['aria-invalid']}
                aria-describedby={attributes['aria-describedby']}
                disabled={attributes.disabled}
                className="mudra-field-control mudra-antd-field"
                virtual={false}
                status={role === '' ? 'error' : ''}
                value={role || null}
                onChange={setRole}
                options={options}
                placeholder="Choose a role"
              />
            )}
          </Field>
          <Field label="Unavailable select" disabled>
            {(attributes) => (
              <Select<string>
                id={attributes.id}
                aria-label="Unavailable select"
                popupRender={labelSelectPopup('Unavailable select')}
                aria-required={attributes.required}
                aria-invalid={attributes['aria-invalid']}
                aria-describedby={attributes['aria-describedby']}
                disabled={attributes.disabled}
                className="mudra-field-control mudra-antd-field"
                virtual={false}
                value="signer"
                onChange={() => undefined}
                options={options}
              />
            )}
          </Field>
        </section>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-08 Checkbox
          </Typography>
          <Checkbox
            className="mudra-choice"
            checked={selected}
            onChange={(event) => setSelected(event.target.checked)}
          >
            Required field
          </Checkbox>
          <Checkbox
            className="mudra-choice"
            checked={aggregate}
            indeterminate={mixed}
            aria-checked={mixed ? 'mixed' : aggregate}
            onChange={(event) => {
              setAggregate(event.target.checked);
              setMixed(false);
            }}
          >
            Select all recipients
          </Checkbox>
          <Checkbox className="mudra-choice" checked={false} disabled>
            Unavailable checkbox
          </Checkbox>
        </section>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-09 Radio group
          </Typography>
          <fieldset className="mudra-radio-group">
            <legend className="mudra-field-label">Role preference</legend>
            <Radio.Group
              aria-label="Role preference"
              name="role-preference"
              orientation="vertical"
              options={options}
              value={radio}
              onChange={(event) => setRadio(event.target.value as string)}
            />
            <Button
              variant="tertiary"
              label="Clear selection"
              disabled={radio === ''}
              onClick={() => setRadio('')}
            />
          </fieldset>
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
