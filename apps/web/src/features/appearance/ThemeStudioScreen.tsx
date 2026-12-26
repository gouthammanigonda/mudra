import {
  getPresetEditableTheme,
  presetNames,
  type EditableTheme,
  type Preset,
} from '@mudra/design-tokens';
import { Select } from 'antd';
import { useState } from 'react';
import { Field } from '../../shared/ui/fields/Field';
import { labelSelectPopup } from '../../shared/ui/fields/labelSelectPopup';
import { Button, Dialog, Notice, TextInput, Typography } from '../../shared/ui';
import {
  ThemeStudio,
  getColorDrafts,
  isThemeHex,
  type ColorDrafts,
} from '../../shared/ui/theme-patterns/ThemeStudio';
import { samePreference, type AppearancePreference, type SavedTheme } from './appearanceModel';
import { LOCAL_THEME_SLOTS, themeNameError, type ThemeDraft } from './localThemeManagement';

export function ThemeStudioScreen({
  initial,
  saved,
  confirmed,
  onSave,
  onBack,
}: {
  initial: ThemeDraft;
  saved: readonly SavedTheme[];
  confirmed: AppearancePreference;
  onSave: (draft: ThemeDraft, apply: boolean) => string;
  onBack: () => void;
}) {
  const [name, setName] = useState(initial.name);
  const [values, setValues] = useState<EditableTheme>({ ...initial.editable });
  const [colors, setColors] = useState<ColorDrafts>(getColorDrafts(initial.editable));
  const [discard, setDiscard] = useState(false);
  const [error, setError] = useState('');
  const nameIssue = themeNameError(name, saved, initial.id ?? undefined);
  const full = initial.id === null && saved.length >= LOCAL_THEME_SLOTS;
  const tokenChanges = Object.keys(initial.editable).some(
    (key) => initial.editable[key as keyof EditableTheme] !== values[key as keyof EditableTheme],
  );
  const dirty =
    name !== initial.name ||
    tokenChanges ||
    Object.entries(colors).some(
      ([key, value]) => value.toUpperCase() !== initial.editable[key as keyof ColorDrafts],
    );
  const editingActive =
    initial.id !== null &&
    samePreference(confirmed, { kind: 'custom', id: initial.id }) &&
    tokenChanges;
  function reset(next: EditableTheme) {
    setValues({ ...next });
    setColors(getColorDrafts(next));
    setError('');
  }
  function save(apply: boolean) {
    if (nameIssue || full || Object.values(colors).some((color) => !isThemeHex(color))) return;
    setError(onSave({ ...initial, name, editable: values }, apply));
  }
  return (
    <section className="mudra-appearance" aria-label="Theme Studio screen">
      <header className="mudra-studio-heading">
        <div>
          <Typography as="h1" role="page-title">
            Theme Studio
          </Typography>
          <p>Customize your theme without changing document content.</p>
          <span className="mudra-studio-heading-status">
            {dirty || initial.id === null ? 'Unsaved draft' : 'Saved theme'}
          </span>
        </div>
        <Button
          label="Back to Appearance"
          variant="secondary"
          onClick={() => (dirty ? setDiscard(true) : onBack())}
        />
      </header>
      <ThemeStudio
        preset={initial.preset}
        introduction={
          <div className="mudra-studio-introduction">
            <TextInput
              label="Theme name"
              value={name}
              onValueChange={setName}
              {...(nameIssue ? { error: nameIssue } : {})}
            />
            <p>Base preset: {initial.preset}</p>
            {full && (
              <Notice
                title="All three saved theme slots are in use"
                tone="warning"
                message="You can continue previewing. Free a slot before saving a new theme."
              />
            )}
            {error && <Notice title="Theme could not be saved" tone="warning" message={error} />}
          </div>
        }
        values={values}
        colorDrafts={colors}
        hasUnsavedChanges={dirty}
        editingActive={editingActive}
        saveBlocked={Boolean(nameIssue) || full}
        onChange={setValues}
        onColorChange={(key, value) => {
          setColors((previous) => ({ ...previous, [key]: value }));
          if (isThemeHex(value))
            setValues((previous) => ({ ...previous, [key]: value.toUpperCase() }));
        }}
        onReset={() => {
          setName(initial.name);
          reset(initial.editable);
        }}
        onResetBase={() => reset({ ...getPresetEditableTheme(initial.preset) })}
        onSave={() => save(false)}
        onSaveApply={() => save(true)}
      />
      <Dialog title="Discard unsaved changes?" open={discard} onClose={() => setDiscard(false)}>
        <p>Your unsaved theme changes will be lost.</p>
        <div className="mudra-appearance-actions">
          <Button label="Keep editing" variant="secondary" onClick={() => setDiscard(false)} />
          <Button label="Discard changes" variant="destructive" onClick={onBack} />
        </div>
      </Dialog>
    </section>
  );
}

export type NameIntent =
  | { kind: 'create'; preset: Preset }
  | { kind: 'duplicate' | 'rename'; source: SavedTheme };
export function ThemeNameDialog({
  intent,
  saved,
  onClose,
  onConfirm,
}: {
  intent: NameIntent;
  saved: readonly SavedTheme[];
  onClose: () => void;
  onConfirm: (name: string, preset: Preset) => void;
}) {
  const [name, setName] = useState(intent.kind === 'rename' ? intent.source.name : '');
  const [preset, setPreset] = useState<Preset>(
    intent.kind === 'create' ? intent.preset : intent.source.preset,
  );
  const error = themeNameError(
    name,
    saved,
    intent.kind === 'rename' ? intent.source.id : undefined,
  );
  return (
    <Dialog
      title={
        intent.kind === 'rename'
          ? 'Rename theme'
          : intent.kind === 'duplicate'
            ? 'Duplicate theme'
            : 'Create theme'
      }
      open
      onClose={onClose}
    >
      <TextInput
        label="Theme name"
        value={name}
        onValueChange={setName}
        {...(name && error ? { error } : {})}
      />
      {intent.kind === 'create' ? (
        <Field label="Base preset">
          {(attributes) => (
            <Select<string>
              id={attributes.id}
              aria-label="Base preset"
              popupRender={labelSelectPopup('Base preset')}
              className="mudra-field-control mudra-antd-field"
              virtual={false}
              value={preset}
              options={presetNames.map((item) => ({ value: item, label: item }))}
              onChange={(value) => {
                if (presetNames.includes(value as Preset)) setPreset(value as Preset);
              }}
            />
          )}
        </Field>
      ) : (
        <p>Base preset: {preset}</p>
      )}
      <div className="mudra-appearance-actions">
        <Button label="Cancel" variant="secondary" onClick={onClose} />
        <Button
          label={intent.kind === 'rename' ? 'Rename' : 'Open Theme Studio'}
          disabled={Boolean(error)}
          onClick={() => onConfirm(name.trim(), preset)}
        />
      </div>
    </Dialog>
  );
}
