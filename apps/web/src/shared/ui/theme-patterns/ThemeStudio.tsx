import {
  editableColorKeys,
  resolveTheme,
  type EditableTheme,
  type Preset,
} from '@mudra/design-tokens';
import { Button as AntButton, ColorPicker, Slider, Select, Tabs } from 'antd';
import { type FocusEvent, type ReactNode, useId, useRef, useState } from 'react';
import { Field } from '../fields/Field';
import { labelSelectPopup } from '../fields/labelSelectPopup';
import { ThemeScope } from '../../theme/ThemeScope';
import { assertSliderValue, isOpaqueHex } from '../fields/themeControlValues';
import { namedTabBar } from '../navigation/namedTabBar';
import { useWorkspaceViewport } from '../navigation/viewport';
import {
  Button,
  Dialog,
  Notice,
  StatusIndicator,
  SummaryCard,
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

type ColorRole = ReturnType<typeof resolveTheme>['contrastFailures'][number]['foreground'];

// Derived colors point back to the inputs that can change the failed contrast pair.
const colorControls = {
  onPrimary: ['primary'],
  primaryHover: ['primary', 'text'],
  primaryPressed: ['primary', 'text'],
  secondaryHover: ['surface', 'text'],
  secondaryPressed: ['surface', 'text'],
  separator: ['surface', 'controlBorder'],
  successTint: ['success', 'surface'],
  warningTint: ['warning', 'surface'],
  errorTint: ['error', 'surface'],
  infoTint: ['info', 'surface'],
} satisfies Record<Exclude<ColorRole, ColorKey>, ColorKey[]>;

function controlsFor(role: ColorRole, preset: Preset): readonly ColorKey[] {
  if (
    (preset === 'Dark' || preset === 'Afterglow') &&
    (role === 'primaryHover' || role === 'primaryPressed')
  ) {
    return ['primary'];
  }
  if (role in colorControls) return colorControls[role as keyof typeof colorControls];
  return [role as ColorKey];
}

export function isThemeHex(value: string) {
  return isOpaqueHex(value);
}

export function getColorDrafts(theme: EditableTheme): ColorDrafts {
  return Object.fromEntries(editableColorKeys.map((key) => [key, theme[key]])) as ColorDrafts;
}

function options(values: readonly (string | number)[]) {
  return values.map((value) => ({ label: String(value), value: String(value) }));
}

type Props = {
  preset: Preset;
  introduction?: ReactNode;
  values: EditableTheme;
  colorDrafts: ColorDrafts;
  hasUnsavedChanges: boolean;
  saveBlocked?: boolean;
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
  introduction,
  values,
  colorDrafts,
  hasUnsavedChanges,
  saveBlocked = false,
  editingActive = false,
  onChange,
  onColorChange,
  onReset,
  onResetBase,
  onSave,
  onSaveApply,
}: Props) {
  const id = useId();
  const mobile = useWorkspaceViewport() === 'mobile';
  const actionsRef = useRef<HTMLDivElement>(null);
  const [studioTab, setStudioTab] = useState('controls');
  const [previewTab, setPreviewTab] = useState('dashboard');
  const [previewWidth, setPreviewWidth] = useState('desktop');
  const [previewTitle, setPreviewTitle] = useState('Service agreement');
  const [confirmBaseReset, setConfirmBaseReset] = useState(false);
  assertSliderValue(values.baseFontSize, 14, 18, 1);
  assertSliderValue(values.baseRadius, 4, 16, 2);
  const theme = resolveTheme(preset, values);
  const invalidColors = editableColorKeys.filter((key) => !isThemeHex(colorDrafts[key]));
  const canSave = invalidColors.length === 0 && theme.contrastFailures.length === 0;

  function keepFocusAboveActions({ target, currentTarget }: FocusEvent<HTMLDivElement>) {
    if (!currentTarget.contains(target)) return;

    // Measure after the browser has scrolled the newly focused control into view.
    requestAnimationFrame(() => {
      const actions = actionsRef.current;
      if (!actions || document.activeElement !== target) return;

      if (target.getBoundingClientRect().bottom > actions.getBoundingClientRect().top) {
        target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      }
    });
  }

  function change<Key extends keyof EditableTheme>(key: Key, value: EditableTheme[Key]) {
    onChange({ ...values, [key]: value });
  }

  function hexId(key: ColorKey) {
    return id + '-' + key + '-hex';
  }

  function issueControl(key: ColorKey) {
    return (
      <Button
        key={key}
        label={'Edit ' + colorLabels[key]}
        variant="tertiary"
        size="small"
        onClick={() => document.getElementById(hexId(key))?.focus()}
      />
    );
  }

  const controls = (
    <div className="mudra-theme-panel">
      {introduction}
      <Typography as="h3" role="card-title">
        Editable values
      </Typography>
      <fieldset className="mudra-theme-group">
        <legend>Colors</legend>
        {editableColorKeys.map((key) => (
          <div key={key} className="mudra-color-pair">
            <ColorPicker
              value={values[key]}
              format="hex"
              disabledAlpha
              onChange={(next) => onColorChange(key, next.toHexString())}
            >
              <AntButton>{colorLabels[key] + ': ' + values[key]}</AntButton>
            </ColorPicker>
            <TextInput
              id={hexId(key)}
              label={colorLabels[key] + ' hex'}
              kind="hex"
              value={colorDrafts[key]}
              onValueChange={(value) => onColorChange(key, value)}
              {...(!isThemeHex(colorDrafts[key])
                ? { error: 'Enter an opaque six-digit hex color.' }
                : {})}
              hint="Use #RRGGBB."
            />
          </div>
        ))}
      </fieldset>
      <fieldset className="mudra-theme-group">
        <legend>Typography</legend>
        <Field label="UI font">
          {(attributes) => (
            <Select<string>
              id={attributes.id}
              aria-label="UI font"
              popupRender={labelSelectPopup('UI font')}
              aria-required={attributes.required}
              aria-invalid={attributes['aria-invalid']}
              aria-describedby={attributes['aria-describedby']}
              disabled={attributes.disabled}
              className="mudra-field-control mudra-antd-field"
              virtual={false}
              value={values.uiFamily}
              options={options(['Inter', 'system sans-serif'])}
              onChange={(value) => change('uiFamily', value as EditableTheme['uiFamily'])}
            />
          )}
        </Field>
        <Field label="Body weight">
          {(attributes) => (
            <Select<string>
              id={attributes.id}
              aria-label="Body weight"
              popupRender={labelSelectPopup('Body weight')}
              aria-required={attributes.required}
              aria-invalid={attributes['aria-invalid']}
              aria-describedby={attributes['aria-describedby']}
              disabled={attributes.disabled}
              className="mudra-field-control mudra-antd-field"
              virtual={false}
              value={String(values.bodyWeight)}
              options={options([400, 500])}
              onChange={(value) => change('bodyWeight', Number(value) as 400 | 500)}
            />
          )}
        </Field>
        <Field label="Emphasis weight">
          {(attributes) => (
            <Select<string>
              id={attributes.id}
              aria-label="Emphasis weight"
              popupRender={labelSelectPopup('Emphasis weight')}
              aria-required={attributes.required}
              aria-invalid={attributes['aria-invalid']}
              aria-describedby={attributes['aria-describedby']}
              disabled={attributes.disabled}
              className="mudra-field-control mudra-antd-field"
              virtual={false}
              value={String(values.emphasisWeight)}
              options={options([600, 700])}
              onChange={(value) => change('emphasisWeight', Number(value) as 600 | 700)}
            />
          )}
        </Field>
        <div>
          <span>Base font size: {values.baseFontSize} px</span>
          <Slider
            ariaLabelForHandle="Base font size"
            ariaValueTextFormatterForHandle={(value) => value + ' px'}
            value={values.baseFontSize}
            min={14}
            max={18}
            step={1}
            onChange={(value) => change('baseFontSize', value)}
          />
        </div>
      </fieldset>
      <fieldset className="mudra-theme-group">
        <legend>Shape, density and shadow</legend>
        <div>
          <span>Base radius: {values.baseRadius} px</span>
          <Slider
            ariaLabelForHandle="Base radius"
            ariaValueTextFormatterForHandle={(value) => value + ' px'}
            value={values.baseRadius}
            min={4}
            max={16}
            step={2}
            onChange={(value) => change('baseRadius', value)}
          />
        </div>
        <Field label="Density">
          {(attributes) => (
            <Select<string>
              id={attributes.id}
              aria-label="Density"
              popupRender={labelSelectPopup('Density')}
              aria-required={attributes.required}
              aria-invalid={attributes['aria-invalid']}
              aria-describedby={attributes['aria-describedby']}
              disabled={attributes.disabled}
              className="mudra-field-control mudra-antd-field"
              virtual={false}
              value={values.density}
              options={options(['Compact', 'Default', 'Comfortable'])}
              onChange={(value) => change('density', value as EditableTheme['density'])}
            />
          )}
        </Field>
        <Field label="Shadow">
          {(attributes) => (
            <Select<string>
              id={attributes.id}
              aria-label="Shadow"
              popupRender={labelSelectPopup('Shadow')}
              aria-required={attributes.required}
              aria-invalid={attributes['aria-invalid']}
              aria-describedby={attributes['aria-describedby']}
              disabled={attributes.disabled}
              className="mudra-field-control mudra-antd-field"
              virtual={false}
              value={values.shadow}
              options={options(['None', 'Subtle', 'Raised'])}
              onChange={(value) => change('shadow', value as EditableTheme['shadow'])}
            />
          )}
        </Field>
      </fieldset>
      <div className="mudra-theme-validation">
        <p role="status">
          {canSave ? 'Theme validation passed.' : 'Resolve theme validation issues.'}
        </p>
        {invalidColors.map((key) => (
          <div key={key} className="mudra-theme-issue">
            <p>{colorLabels[key]}: invalid hex input.</p>
            {issueControl(key)}
          </div>
        ))}
        {theme.contrastFailures.map((issue) => (
          <div
            key={issue.component + issue.foreground + issue.background}
            className="mudra-theme-issue"
          >
            <p>
              {issue.component}: {issue.foreground} / {issue.background} — {issue.ratio.toFixed(2)}
              :1 (requires {issue.minimum}:1)
            </p>
            <div className="mudra-theme-actions">
              {[
                ...new Set([
                  ...controlsFor(issue.foreground, preset),
                  ...controlsFor(issue.background, preset),
                ]),
              ].map(issueControl)}
            </div>
          </div>
        ))}
        {editingActive && <p>Changes to the active theme require Save &amp; Apply.</p>}
      </div>
    </div>
  );

  function previewForm(isForm: boolean) {
    return (
      <div className="mudra-theme-preview" data-width={previewWidth}>
        {/* The draft also applies while its colors fail validation. */}
        <ThemeScope mode="preview" selection={{ kind: 'custom', preset, editable: values }}>
          <PreviewContent isForm={isForm} title={previewTitle} onTitleChange={setPreviewTitle} />
        </ThemeScope>
      </div>
    );
  }

  const preview = (
    <div className="mudra-theme-panel">
      <Typography as="h3" role="card-title">
        Isolated preview
      </Typography>
      <p>Synthetic content only. Changes do not affect the application theme.</p>
      {!canSave && <p>Preview only — invalid input or contrast issues must be corrected.</p>}
      <Field label="Preview width">
        {(attributes) => (
          <Select<string>
            id={attributes.id}
            aria-label="Preview width"
            popupRender={labelSelectPopup('Preview width')}
            aria-required={attributes.required}
            aria-invalid={attributes['aria-invalid']}
            aria-describedby={attributes['aria-describedby']}
            disabled={attributes.disabled}
            className="mudra-field-control mudra-antd-field"
            virtual={false}
            value={previewWidth}
            options={[
              { label: 'Desktop', value: 'desktop' },
              { label: 'Mobile', value: 'mobile' },
            ]}
            onChange={setPreviewWidth}
          />
        )}
      </Field>
      <Tabs
        renderTabBar={namedTabBar('Preview content')}
        destroyOnHidden
        activeKey={previewTab}
        onChange={setPreviewTab}
        items={[
          { key: 'dashboard', label: 'Dashboard', children: previewForm(false) },
          { key: 'form', label: 'Form', children: previewForm(true) },
        ]}
      />
    </div>
  );

  return (
    <section className="mudra-studio" aria-label="Theme Studio">
      {mobile ? (
        <Tabs
          renderTabBar={namedTabBar('Theme Studio panels')}
          destroyOnHidden
          activeKey={studioTab}
          onChange={setStudioTab}
          items={[
            { key: 'controls', label: 'Controls', children: controls },
            { key: 'preview', label: 'Preview', children: preview },
          ]}
        />
      ) : (
        <div className="mudra-studio-columns" onFocus={keepFocusAboveActions}>
          {controls}
          {preview}
        </div>
      )}
      <div className="mudra-theme-panel mudra-studio-actions" ref={actionsRef}>
        {mobile && studioTab === 'preview' && !canSave && (
          <p>Resolve validation issues in Controls to save.</p>
        )}
        <div className="mudra-theme-actions">
          <Button label="Reset" variant="secondary" onClick={onReset} />
          <Button
            label="Reset to base"
            variant="secondary"
            onClick={() => {
              if (hasUnsavedChanges) setConfirmBaseReset(true);
              else onResetBase();
            }}
          />
          <Button
            label="Save"
            variant="secondary"
            disabled={!canSave || saveBlocked || editingActive}
            onClick={onSave}
          />
          <Button label="Save & Apply" disabled={!canSave || saveBlocked} onClick={onSaveApply} />
        </div>
      </div>
      <Dialog
        title="Reset to base theme?"
        open={confirmBaseReset}
        onClose={() => setConfirmBaseReset(false)}
        footer={
          <div className="mudra-theme-actions">
            <Button
              label="Keep editing"
              variant="secondary"
              onClick={() => setConfirmBaseReset(false)}
            />
            <Button
              label="Reset to base"
              variant="destructive"
              onClick={() => {
                setConfirmBaseReset(false);
                onResetBase();
              }}
            />
          </div>
        }
      >
        <p>This replaces your unsaved changes with the base theme values.</p>
      </Dialog>
    </section>
  );
}

function PreviewContent({
  isForm,
  title,
  onTitleChange,
}: {
  isForm: boolean;
  title: string;
  onTitleChange: (title: string) => void;
}) {
  const titleMissing = !title.trim();
  return (
    <div className="mudra-theme-preview-content">
      {!isForm ? (
        <>
          <Typography as="h3" role="section-title">
            Dashboard
          </Typography>
          <SummaryCard label="Action required" value={2} emphasis onSelect={() => undefined} />
          <div className="mudra-theme-actions">
            <StatusIndicator label="Awaiting signature" tone="warning" />
            <StatusIndicator label="Completed" tone="success" />
          </div>
        </>
      ) : (
        <>
          <Typography as="h3" role="section-title">
            New document
          </Typography>
          <TextInput
            label="Document title"
            value={title}
            onValueChange={onTitleChange}
            required
            {...(titleMissing ? { error: 'Enter a document title.' } : {})}
          />
          {titleMissing && (
            <Notice title="Title required" message="Add a title to continue." tone="error" />
          )}
          <div className="mudra-theme-actions">
            <Button label="Continue" disabled={titleMissing} />
            <Button label="Clear title" variant="secondary" onClick={() => onTitleChange('')} />
          </div>
        </>
      )}
    </div>
  );
}
