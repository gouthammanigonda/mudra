import {
  getPresetEditableTheme,
  presetNames,
  type EditableTheme,
  type Preset,
} from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ThemeScope } from '../shared/theme/ThemeScope';
import { Typography } from '../shared/ui';
import type { CoreSpecimenProps } from '../shared/ui/specimens/CoreSpecimens';
import '../shared/ui/specimens/specimens.scss';
import { ComponentCatalog } from '../shared/ui/theme-patterns/ComponentCatalog';
import { getSourceSpecimens } from '../shared/ui/theme-patterns/SourceSpecimens';
import { getCatalogEntries } from '../shared/ui/theme-patterns/catalogEntries';
import { ThemeCard } from '../shared/ui/theme-patterns/ThemeCard';
import { ThemeStudio, getColorDrafts, isThemeHex, type ColorDrafts } from '../shared/ui/theme-patterns/ThemeStudio';

import { getDocumentSpecimens } from '../features/documents';

function CatalogSpecimen({ preset, density }: CoreSpecimenProps) {
  const specimens = { ...getSourceSpecimens(), ...getDocumentSpecimens() };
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
