import { getPresetEditableTheme, type EditableTheme } from '@mudra/design-tokens';
import { useState } from 'react';
import type { CoreSpecimenProps } from '../specimens/CoreSpecimens';
import { ThemeStudio, getColorDrafts, isThemeHex, type ColorDrafts } from './ThemeStudio';

export function StudioSpecimen({
  preset,
  density,
  variant = 'default',
}: CoreSpecimenProps & { variant?: 'default' | 'invalid' | 'active' }) {
  const initial = { ...getPresetEditableTheme(preset), density };
  const [values, setValues] = useState<EditableTheme>(initial);
  const [drafts, setDrafts] = useState<ColorDrafts>(() =>
    variant === 'invalid'
      ? { ...getColorDrafts(initial), primary: '#ABC' }
      : getColorDrafts(initial),
  );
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
        editingActive={variant === 'active'}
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
