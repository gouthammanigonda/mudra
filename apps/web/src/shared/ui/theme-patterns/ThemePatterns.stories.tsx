import { Select } from 'antd';
import {
  getPresetEditableTheme,
  presetNames,
  type EditableTheme,
  type Preset,
} from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type ReactNode } from 'react';
import { Field } from '../fields/Field';
import { labelSelectPopup } from '../fields/labelSelectPopup';
import { ThemeScope } from '../../theme/ThemeScope';
import { Button, StatusIndicator, TextInput, Typography } from '../index';
import type { CoreSpecimenProps } from '../specimens/CoreSpecimens';
import '../specimens/specimens.scss';
import { ComponentCatalog } from './ComponentCatalog';
import { getCatalogEntries } from './catalogEntries';
import { ThemeCard } from './ThemeCard';
import { ThemeStudio, getColorDrafts, isThemeHex, type ColorDrafts } from './ThemeStudio';

const buttonVariants = ['Primary', 'Secondary', 'Tertiary', 'Destructive', 'Icon-only'] as const;
const buttonSizes = ['Small', 'Medium', 'Large'] as const;
const buttonStates = ['Default', 'Disabled', 'Pending'] as const;

function catalogOptions(values: readonly string[]) {
  return values.map((value) => ({ label: value, value }));
}

function ButtonSpecimen() {
  const [variant, setVariant] = useState<(typeof buttonVariants)[number]>('Primary');
  const [size, setSize] = useState<(typeof buttonSizes)[number]>('Medium');
  const [state, setState] = useState('Default');
  const buttonAppearance =
    variant === 'Icon-only'
      ? ({ variant: 'icon', icon: 'more' } as const)
      : { variant: variant.toLowerCase() as Lowercase<Exclude<typeof variant, 'Icon-only'>> };

  return (
    <div className="mudra-catalog-playground">
      <div className="mudra-catalog-preview">
        <Button
          label="Example action"
          size={size.toLowerCase() as Lowercase<typeof size>}
          {...buttonAppearance}
          disabled={state === 'Disabled'}
          {...(state === 'Pending' ? { pendingLabel: 'Working…' } : {})}
        />
      </div>
      <div className="mudra-catalog-controls">
        <Field label="Button variant">
          {(attributes) => (
            <Select<string>
              id={attributes.id}
              aria-label="Button variant"
              popupRender={labelSelectPopup('Button variant')}
              aria-required={attributes.required}
              aria-invalid={attributes['aria-invalid']}
              aria-describedby={attributes['aria-describedby']}
              disabled={attributes.disabled}
              className="mudra-field-control mudra-antd-field"
              virtual={false}
              value={variant}
              options={catalogOptions(buttonVariants)}
              onChange={(value) => setVariant(value as typeof variant)}
            />
          )}
        </Field>
        <Field label="Button size">
          {(attributes) => (
            <Select<string>
              id={attributes.id}
              aria-label="Button size"
              popupRender={labelSelectPopup('Button size')}
              aria-required={attributes.required}
              aria-invalid={attributes['aria-invalid']}
              aria-describedby={attributes['aria-describedby']}
              disabled={attributes.disabled}
              className="mudra-field-control mudra-antd-field"
              virtual={false}
              value={size}
              options={catalogOptions(buttonSizes)}
              onChange={(value) => setSize(value as typeof size)}
            />
          )}
        </Field>
        <Field label="Button state">
          {(attributes) => (
            <Select<string>
              id={attributes.id}
              aria-label="Button state"
              popupRender={labelSelectPopup('Button state')}
              aria-required={attributes.required}
              aria-invalid={attributes['aria-invalid']}
              aria-describedby={attributes['aria-describedby']}
              disabled={attributes.disabled}
              className="mudra-field-control mudra-antd-field"
              virtual={false}
              value={state}
              options={catalogOptions(buttonStates)}
              onChange={setState}
            />
          )}
        </Field>
      </div>
    </div>
  );
}

function CatalogSpecimen({ preset, density }: CoreSpecimenProps) {
  const [title, setTitle] = useState('Example agreement');
  const specimens: Record<string, ReactNode> = {
    'CMP-03': <ButtonSpecimen />,
    'CMP-05': <TextInput label="Example title" value={title} onValueChange={setTitle} />,
    'CMP-17': (
      <div className="mudra-theme-actions">
        <StatusIndicator label="Complete" tone="success" />
        <StatusIndicator label="Required" tone="warning" />
      </div>
    ),
  };
  const entries = getCatalogEntries(preset, density).map((entry) => ({
    ...entry,
    specimen: specimens[entry.id],
  }));
  return <ComponentCatalog entries={entries} />;
}

function StudioSpecimen({ preset, density }: CoreSpecimenProps) {
  const initial = { ...getPresetEditableTheme(preset), density };
  const [values, setValues] = useState<EditableTheme>(initial);
  const [drafts, setDrafts] = useState<ColorDrafts>(getColorDrafts(initial));
  const [message, setMessage] = useState('');
  const hasUnsavedChanges =
    Object.keys(initial).some(
      (key) => initial[key as keyof EditableTheme] !== values[key as keyof EditableTheme],
    ) ||
    Object.entries(drafts).some(
      ([key, draft]) => draft.toUpperCase() !== initial[key as keyof ColorDrafts],
    );

  function changeColor(key: keyof ColorDrafts, value: string) {
    setDrafts((current) => ({ ...current, [key]: value }));
    // Invalid input remains visible but never reaches the token resolver.
    if (isThemeHex(value)) setValues((current) => ({ ...current, [key]: value.toUpperCase() }));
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
        hasUnsavedChanges={hasUnsavedChanges}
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
        <section className="mudra-specimen-panel" id="theme-cards">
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
        <section className="mudra-specimen-panel" id="theme-studio">
          <Typography as="h2" role="section-title">
            CMP-35 Theme Studio
          </Typography>
          <StudioSpecimen key={preset + density} preset={preset} density={density} />
        </section>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-36 Component catalog
          </Typography>
          <CatalogSpecimen preset={preset} density={density} />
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
