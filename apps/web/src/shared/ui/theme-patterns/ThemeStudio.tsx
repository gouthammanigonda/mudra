import {
  editableColorKeys,
  resolveTheme,
  type EditableTheme,
  type Preset,
} from '@mudra/design-tokens';
import { useId, useState } from 'react';
import { ThemeScope } from '../../theme/ThemeScope';
import {
  Button,
  ColorPicker,
  Select,
  Slider,
  SummaryCard,
  Tabs,
  TextInput,
  Typography,
} from '../index';
import './theme-patterns.scss';

type ColorKey = (typeof editableColorKeys)[number];
export type ColorDrafts = Record<ColorKey, string>;

const colorLabels: Record<ColorKey, string> = {
  primary: 'Primary',
  secondary: 'Secondary',
  accentSoft: 'Accent',
  canvas: 'Background',
  surface: 'Surface',
  text: 'Text',
  muted: 'Supporting text',
  controlBorder: 'Control border',
  focus: 'Focus',
  success: 'Success',
  warning: 'Warning',
  error: 'Error',
  info: 'Information',
};

export function isThemeHex(value: string) {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

export function getColorDrafts(theme: EditableTheme): ColorDrafts {
  return Object.fromEntries(editableColorKeys.map((key) => [key, theme[key]])) as ColorDrafts;
}

function options(values: readonly (string | number)[]) {
  return values.map((value) => ({ label: String(value), value: String(value) }));
}

type Props = {
  preset: Preset;
  values: EditableTheme;
  colorDrafts: ColorDrafts;
  editingActive?: boolean;
  onChange: (values: EditableTheme) => void;
  onColorChange: (key: ColorKey, value: string) => void;
  onReset: () => void;
  onResetBase: () => void;
  onSave: () => void;
  onSaveApply: () => void;
};

export function ThemeStudio({
  preset,
  values,
  colorDrafts,
  editingActive = false,
  onChange,
  onColorChange,
  onReset,
  onResetBase,
  onSave,
  onSaveApply,
}: Props) {
  const id = useId();
  const [previewTab, setPreviewTab] = useState('dashboard');
  const [previewWidth, setPreviewWidth] = useState('desktop');
  const theme = resolveTheme(preset, values);
  const invalidColors = editableColorKeys.filter((key) => !isThemeHex(colorDrafts[key]));
  const canSave = invalidColors.length === 0 && theme.contrastFailures.length === 0;

  function change<Key extends keyof EditableTheme>(key: Key, value: EditableTheme[Key]) {
    onChange({ ...values, [key]: value });
  }

  return (
    <section className="mudra-studio" aria-label="Theme Studio">
      <div className="mudra-theme-panel">
        <Typography as="h3" role="card-title">
          Editable values
        </Typography>
        <fieldset className="mudra-theme-group">
          <legend>Colors</legend>
          {editableColorKeys.map((key) => (
            <ColorPicker
              key={key}
              id={id + '-' + key}
              label={colorLabels[key]}
              color={values[key]}
              hexDraft={colorDrafts[key]}
              {...(!isThemeHex(colorDrafts[key])
                ? { error: 'Enter an opaque six-digit hex color.' }
                : {})}
              onHexChange={(value) => onColorChange(key, value)}
            />
          ))}
        </fieldset>
        <fieldset className="mudra-theme-group">
          <legend>Typography</legend>
          <Select
            label="UI font"
            value={values.uiFamily}
            options={options(['Inter', 'system sans-serif'])}
            onValueChange={(value) => change('uiFamily', value as EditableTheme['uiFamily'])}
          />
          <Select
            label="Body weight"
            value={String(values.bodyWeight)}
            options={options([400, 500])}
            onValueChange={(value) => change('bodyWeight', Number(value) as 400 | 500)}
          />
          <Select
            label="Emphasis weight"
            value={String(values.emphasisWeight)}
            options={options([600, 700])}
            onValueChange={(value) => change('emphasisWeight', Number(value) as 600 | 700)}
          />
          <Slider
            label="Base font size"
            value={values.baseFontSize}
            min={14}
            max={18}
            step={1}
            unit="px"
            onValueChange={(value) => change('baseFontSize', value)}
          />
        </fieldset>
        <fieldset className="mudra-theme-group">
          <legend>Shape, density and shadow</legend>
          <Slider
            label="Base radius"
            value={values.baseRadius}
            min={4}
            max={16}
            step={2}
            unit="px"
            onValueChange={(value) => change('baseRadius', value)}
          />
          <Select
            label="Density"
            value={values.density}
            options={options(['Compact', 'Default', 'Comfortable'])}
            onValueChange={(value) => change('density', value as EditableTheme['density'])}
          />
          <Select
            label="Shadow"
            value={values.shadow}
            options={options(['None', 'Subtle', 'Raised'])}
            onValueChange={(value) => change('shadow', value as EditableTheme['shadow'])}
          />
        </fieldset>
        <div className="mudra-theme-validation">
          <p role="status">
            {canSave ? 'Theme validation passed.' : 'Resolve theme validation issues.'}
          </p>
          {invalidColors.map((key) => (
            <p key={key}>{colorLabels[key]}: invalid hex input.</p>
          ))}
          {theme.contrastFailures.map((issue) => (
            <p key={issue.component + issue.foreground + issue.background}>
              {issue.component}: {issue.foreground} / {issue.background} — {issue.ratio.toFixed(2)}
              :1 (requires {issue.minimum}:1)
            </p>
          ))}
          {editingActive && <p>Changes to the active theme require Save &amp; Apply.</p>}
        </div>
        <div className="mudra-theme-actions">
          <Button label="Reset" variant="secondary" onClick={onReset} />
          <Button label="Reset to base" variant="secondary" onClick={onResetBase} />
          <Button
            label="Save"
            variant="secondary"
            disabled={!canSave || editingActive}
            onClick={onSave}
          />
          <Button label="Save & Apply" disabled={!canSave} onClick={onSaveApply} />
        </div>
      </div>
      <div className="mudra-theme-panel">
        <Typography as="h3" role="card-title">
          Isolated preview
        </Typography>
        <p>Synthetic content only. Changes do not affect the application theme.</p>
        {!canSave && <p>Preview only — invalid input or contrast issues must be corrected.</p>}
        <Select
          label="Preview width"
          value={previewWidth}
          options={[
            { label: 'Desktop', value: 'desktop' },
            { label: 'Mobile', value: 'mobile' },
          ]}
          onValueChange={setPreviewWidth}
        />
        <Tabs
          label="Preview content"
          value={previewTab}
          onValueChange={setPreviewTab}
          items={[
            { value: 'dashboard', label: 'Dashboard', panel: <div /> },
            { value: 'form', label: 'Form', panel: <div /> },
          ]}
        />
        <div className="mudra-theme-preview" data-width={previewWidth}>
          {/* Keep draft colors inside this preview, including invalid contrast combinations. */}
          <ThemeScope mode="preview" selection={{ kind: 'custom', preset, editable: values }}>
            <PreviewContent tab={previewTab} />
          </ThemeScope>
        </div>
      </div>
    </section>
  );
}

function PreviewContent({ tab }: { tab: string }) {
  const [title, setTitle] = useState('Service agreement');
  return (
    <div className="mudra-theme-preview-content">
      {tab === 'dashboard' ? (
        <>
          <Typography as="h3" role="section-title">
            Dashboard
          </Typography>
          <SummaryCard label="Action required" value={2} emphasis onSelect={() => undefined} />
        </>
      ) : (
        <>
          <Typography as="h3" role="section-title">
            New document
          </Typography>
          <TextInput label="Document title" value={title} onValueChange={setTitle} />
          <div className="mudra-theme-actions">
            <Button label="Continue" disabled={!title.trim()} />
            <Button label="Cancel" variant="secondary" onClick={() => setTitle('')} />
          </div>
        </>
      )}
    </div>
  );
}
