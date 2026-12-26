import { useEffect, useRef, useState } from 'react';
import { Button, Dialog, Notice } from '../../shared/ui';
import { themeNameError, type ThemeDraft } from './localThemeManagement';
import type { SavedTheme } from './appearanceModel';
import { importedContrastFailures, readThemeFile } from './themeFile';

export function ThemeImportDialog({
  saved,
  onClose,
  onPreview,
}: {
  saved: readonly SavedTheme[];
  onClose: () => void;
  onPreview: (draft: ThemeDraft) => void;
}) {
  const [draft, setDraft] = useState<ThemeDraft | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const reading = useRef(false);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  async function select(file: File | undefined) {
    if (reading.current) return;
    setDraft(null);
    setError('');
    if (!file) return;
    const attempt = ++generation.current;
    reading.current = true;
    setBusy(true);
    try {
      const result = await readThemeFile(file);
      if (generation.current === attempt) setDraft(result);
    } catch (cause) {
      if (generation.current === attempt)
        setError(cause instanceof Error ? cause.message : 'Theme file could not be read.');
    } finally {
      reading.current = false;
      if (generation.current === attempt) setBusy(false);
    }
  }
  return (
    <Dialog title="Import theme JSON" open onClose={onClose}>
      <div className="mudra-appearance-current">
        <p>
          Choose a versioned JSON theme, maximum 100,000 bytes. Import opens an unsaved preview and
          never changes your active appearance.
        </p>
        <label>
          Theme JSON file{' '}
          <input
            type="file"
            accept=".json,application/json"
            disabled={busy}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              void select(file);
            }}
          />
        </label>
        {busy && <p role="status">Checking theme file…</p>}
        {error && <p role="alert">{error}</p>}
        {draft && (
          <>
            <Notice
              tone="success"
              title="Theme file validated"
              message={draft.name + ' · Based on ' + draft.preset}
            />
            {themeNameError(draft.name, saved) && (
              <Notice
                tone="warning"
                title="Choose a unique name in Studio"
                message="The imported theme cannot overwrite a saved theme."
              />
            )}
            {importedContrastFailures(draft) > 0 && (
              <Notice
                tone="warning"
                title="Contrast issues found"
                message="You can preview the theme, but must correct contrast issues before saving or applying."
              />
            )}
            {saved.length >= 3 && (
              <Notice
                tone="warning"
                title="All three saved slots are in use"
                message="Preview is available; saving a new theme requires a free slot."
              />
            )}
          </>
        )}
        <div className="mudra-appearance-actions">
          <Button label="Cancel" variant="secondary" onClick={onClose} />
          <Button
            label="Open imported preview"
            disabled={!draft || busy}
            onClick={() => {
              if (draft && !busy) onPreview(draft);
            }}
          />
        </div>
      </div>
    </Dialog>
  );
}
