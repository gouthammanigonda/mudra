import {
  getPresetEditableTheme,
  presetNames,
  type EditableTheme,
  type Preset,
} from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ThemeScope } from '../../theme/ThemeScope';
import { Button, StatusIndicator, TextInput, Typography } from '../index';
import type { CoreSpecimenProps } from '../specimens/CoreSpecimens';
import '../specimens/specimens.scss';
import { ComponentCatalog, type CatalogEntry } from './ComponentCatalog';
import { ThemeCard } from './ThemeCard';
import { ThemeStudio, getColorDrafts, isThemeHex, type ColorDrafts } from './ThemeStudio';

function CatalogSpecimen() {
  const [disabled, setDisabled] = useState(false);
  const [title, setTitle] = useState('Example agreement');
  const entries: CatalogEntry[] = [
    {
      id: 'CMP-03',
      name: 'Button',
      category: 'Actions',
      variants: 'Primary, secondary, disabled',
      tokens: ['--primary → --button-bg', '--on-primary → --button-fg'],
      specimen: (
        <div className="mudra-theme-actions">
          <Button label="Example action" disabled={disabled} />
          <Button
            label="Toggle disabled"
            variant="secondary"
            onClick={() => setDisabled(!disabled)}
          />
        </div>
      ),
    },
    {
      id: 'CMP-05',
      name: 'Text input',
      category: 'Inputs',
      variants: 'Controlled text',
      tokens: ['--control-border → --input-border', '--surface → --input-bg'],
      specimen: <TextInput label="Example title" value={title} onValueChange={setTitle} />,
    },
    {
      id: 'CMP-17',
      name: 'Status indicator',
      category: 'Feedback',
      variants: 'Success and warning',
      tokens: ['--success', '--success-tint', '--warning'],
      specimen: (
        <div className="mudra-theme-actions">
          <StatusIndicator label="Complete" tone="success" />
          <StatusIndicator label="Required" tone="warning" />
        </div>
      ),
    },
  ];
  return <ComponentCatalog entries={entries} />;
}

function StudioSpecimen({ preset, density }: CoreSpecimenProps) {
  const initial = { ...getPresetEditableTheme(preset), density };
  const [values, setValues] = useState<EditableTheme>(initial);
  const [drafts, setDrafts] = useState<ColorDrafts>(getColorDrafts(initial));
  const [message, setMessage] = useState('');

  function changeColor(key: keyof ColorDrafts, value: string) {
    setDrafts((current) => ({ ...current, [key]: value }));
    // Invalid input remains visible but never reaches the token resolver.
    if (isThemeHex(value)) setValues((current) => ({ ...current, [key]: value }));
  }

  function reset(theme: EditableTheme) {
    setValues(theme);
    setDrafts(getColorDrafts(theme));
  }

  return (
    <>
      <ThemeStudio
        preset={preset}
        values={values}
        colorDrafts={drafts}
        onChange={setValues}
        onColorChange={changeColor}
        onReset={() => reset(initial)}
        onResetBase={() => reset({ ...getPresetEditableTheme(preset) })}
        onSave={() => setMessage('Save requested — specimen only')}
        onSaveApply={() => setMessage('Save & Apply requested — specimen only')}
      />
      <p role="status" aria-label="Theme action feedback">
        {message}
      </p>
    </>
  );
}

export function ThemePatterns({ preset, density }: CoreSpecimenProps) {
  const [active, setActive] = useState<Preset>(preset);
  const [message, setMessage] = useState('');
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
          Theme and showcase patterns
        </Typography>
        <p>Synthetic specimens. No account settings are changed.</p>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-34 Theme cards
          </Typography>
          <div className="mudra-theme-grid">
            {presetNames.map((name) => (
              <ThemeCard
                key={name}
                name={name}
                preset={name}
                active={name === active}
                onApply={() => setActive(name)}
                onCustomize={() => setMessage('Customize ' + name)}
              />
            ))}
            <ThemeCard
              name="Example custom"
              preset={preset}
              editable={{ ...getPresetEditableTheme(preset), density }}
              active={false}
              onApply={() => setMessage('Custom apply requested')}
              onCustomize={() => setMessage('Edit requested')}
              actions={['Rename', 'Duplicate', 'Export', 'Delete'].map((name) => ({
                id: name,
                label: name,
                onSelect: () => setMessage(name + ' requested'),
              }))}
            />
          </div>
          <p role="status" aria-label="Card action feedback">
            {message}
          </p>
        </section>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-35 Theme Studio
          </Typography>
          <StudioSpecimen key={preset + density} preset={preset} density={density} />
        </section>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-36 Component catalog
          </Typography>
          <CatalogSpecimen />
        </section>
      </main>
    </ThemeScope>
  );
}

const meta = {
  title: 'Theme/Presentation',
  component: ThemePatterns,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof ThemePatterns>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
