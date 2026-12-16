import { useId, type ReactNode } from 'react';
import { Button, Dropzone, RadioGroup, Tabs, TextInput, Typography } from '../ui';
import './signing-patterns.scss';

export type MarkMode = 'type' | 'draw' | 'upload';
export type MarkInk = 'black' | 'blue';
export const markStyles = ['Allura', 'Dancing Script', 'Caveat'] as const;
export type MarkStyle = (typeof markStyles)[number];

type Props = {
  kind: 'signature' | 'initials';
  mode: MarkMode;
  text: string;
  style: MarkStyle;
  ink: MarkInk;
  drawSurface: ReactNode;
  uploadDescription?: string;
  uploadDisabled?: boolean;
  preview: ReactNode;
  savedPreview?: ReactNode;
  error?: string;
  canApply: boolean;
  emptyMatchingCount?: number;
  onModeChange: (mode: MarkMode) => void;
  onTextChange: (text: string) => void;
  onStyleChange: (style: MarkStyle) => void;
  onInkChange: (ink: MarkInk) => void;
  onFiles: (files: File[]) => void;
  onClear: () => void;
  onCancel: () => void;
  onApply: () => void;
  onUseExisting?: () => void;
  onApplyAllRequest?: () => void;
};

export function MarkCreation({
  kind,
  mode,
  text,
  style,
  ink,
  drawSurface,
  uploadDescription = 'PNG or JPEG · maximum 2 MB',
  uploadDisabled = false,
  preview,
  savedPreview,
  error,
  canApply,
  emptyMatchingCount = 0,
  onModeChange,
  onTextChange,
  onStyleChange,
  onInkChange,
  onFiles,
  onClear,
  onCancel,
  onApply,
  onUseExisting,
  onApplyAllRequest,
}: Props) {
  const applyEnabled = canApply && !error;
  const styleGroup = useId();

  return (
    <section className="mudra-signing-panel mudra-mark-creation" aria-label={'Create ' + kind}>
      <Typography as="p" role="supporting">
        Make it yours. Choose how to create your {kind}.
      </Typography>
      {savedPreview && onUseExisting && (
        <div className="mudra-mark-preview">
          {savedPreview}
          <Button label="Use existing mark" variant="secondary" onClick={onUseExisting} />
        </div>
      )}
      <Tabs
        label="Mark creation method"
        value={mode}
        onValueChange={(value) => onModeChange(value as MarkMode)}
        items={[
          {
            value: 'type',
            label: 'Type',
            panel: (
              <div className="mudra-signing-panel">
                <TextInput label="Mark text" value={text} onValueChange={onTextChange} />
                <fieldset className="mudra-mark-styles">
                  <legend className="mudra-field-label">Signature style</legend>
                  {markStyles.map((name) => (
                    <label className="mudra-mark-style" key={name}>
                      <span className="mudra-choice">
                        <input
                          type="radio"
                          name={styleGroup}
                          value={name}
                          checked={style === name}
                          onChange={() => onStyleChange(name)}
                        />
                        <span>{name}</span>
                      </span>
                      <span
                        className="mudra-mark-style-sample"
                        aria-hidden="true"
                        style={{
                          fontFamily: name + ', cursive',
                          fontWeight: name === 'Allura' ? 400 : 600,
                          color: ink === 'black' ? '#202020' : '#174A99',
                        }}
                      >
                        {text || 'Your mark'}
                      </span>
                    </label>
                  ))}
                </fieldset>
              </div>
            ),
          },
          {
            value: 'draw',
            label: 'Draw',
            panel: drawSurface,
          },
          {
            value: 'upload',
            label: 'Upload',
            panel: (
              <Dropzone
                title="Upload mark"
                description={uploadDescription}
                disabled={uploadDisabled}
                chooseLabel="Choose mark image"
                accept="image/png,image/jpeg"
                onFiles={onFiles}
              />
            ),
          },
        ]}
      />
      {/* Uploaded marks keep their original colors. */}
      {mode !== 'upload' && (
        <RadioGroup
          label="Ink"
          value={ink}
          options={[
            { label: 'Black', value: 'black' },
            { label: 'Blue', value: 'blue' },
          ]}
          onValueChange={(value) => onInkChange(value as MarkInk)}
        />
      )}
      <div className="mudra-mark-preview" aria-label="Mark preview" role="group">
        {preview}
      </div>
      {error && <p className="mudra-mark-error">{error}</p>}
      <div className="mudra-signing-actions">
        <Button label="Clear" variant="secondary" onClick={onClear} />
        <Button label="Cancel" variant="secondary" onClick={onCancel} />
        <Button label="Apply to this field" disabled={!applyEnabled} onClick={onApply} />
        {emptyMatchingCount > 0 && onApplyAllRequest && (
          <Button
            label={'Apply to all empty matching fields (' + emptyMatchingCount + ')'}
            variant="secondary"
            disabled={!applyEnabled}
            onClick={onApplyAllRequest}
          />
        )}
      </div>
    </section>
  );
}
