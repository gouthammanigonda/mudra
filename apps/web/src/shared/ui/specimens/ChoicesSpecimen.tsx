import { getPresetEditableTheme } from '@mudra/design-tokens';
import { useState } from 'react';
import { ThemeScope } from '../../theme/ThemeScope';
import { Checkbox, RadioGroup, Select, Switch, Typography } from '../index';
import type { CoreSpecimenProps } from './CoreSpecimens';
import './specimens.scss';

const options = [
  { value: 'signer', label: 'Signer' },
  { value: 'viewer', label: 'Viewer' },
  { value: 'unavailable', label: 'Unavailable', disabled: true },
];

export function ChoiceSpecimens({ preset, density, family }: CoreSpecimenProps) {
  const Container = family ? 'div' : 'main';
  const [role, setRole] = useState('');
  const [defaultRole, setDefaultRole] = useState('signer');
  const [selected, setSelected] = useState(false);
  const [checkedExample, setCheckedExample] = useState(true);
  const [aggregate, setAggregate] = useState(false);
  const [mixed, setMixed] = useState(true);
  const [radio, setRadio] = useState('signer');
  const [showHints, setShowHints] = useState(false);
  const [enabledExample, setEnabledExample] = useState(true);
  return (
    <ThemeScope
      mode="preview"
      selection={{
        kind: 'custom',
        preset,
        editable: { ...getPresetEditableTheme(preset), density },
      }}
    >
      <Container className={family ? 'mudra-specimens mudra-specimens--single' : 'mudra-specimens'}>
        {!family && (
          <Typography as="h1" role="page-title">
            Choice controls
          </Typography>
        )}
        {(!family || family === 'CMP-07') && (
          <section className="mudra-specimen-panel" data-specimen-family="CMP-07">
            <Typography as="h2" role="section-title">
              CMP-07 Select
            </Typography>
            <Select
              label="Default recipient role"
              value={defaultRole}
              onValueChange={setDefaultRole}
              options={options}
            />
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
        )}
        {(!family || family === 'CMP-08') && (
          <section className="mudra-specimen-panel" data-specimen-family="CMP-08">
            <Typography as="h2" role="section-title">
              CMP-08 Checkbox
            </Typography>
            <Checkbox label="Required field" checked={selected} onCheckedChange={setSelected} />
            <Checkbox
              label="Checked example"
              checked={checkedExample}
              onCheckedChange={setCheckedExample}
            />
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
        )}
        {(!family || family === 'CMP-09') && (
          <section className="mudra-specimen-panel" data-specimen-family="CMP-09">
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
        )}
        {(!family || family === 'CMP-10') && (
          <section className="mudra-specimen-panel" data-specimen-family="CMP-10">
            <Typography as="h2" role="section-title">
              CMP-10 Switch
            </Typography>
            <Switch label="Show hints" checked={showHints} onCheckedChange={setShowHints} />
            <Switch
              label="Enabled example"
              checked={enabledExample}
              onCheckedChange={setEnabledExample}
            />
            <Switch
              label="Unavailable setting"
              checked
              onCheckedChange={() => undefined}
              disabled
            />
          </section>
        )}
      </Container>
    </ThemeScope>
  );
}
