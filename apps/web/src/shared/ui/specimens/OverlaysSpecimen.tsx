import { getPresetEditableTheme } from '@mudra/design-tokens';
import { useRef, useState } from 'react';
import { ThemeScope } from '../../theme/ThemeScope';
import {
  Button,
  ContextPopover,
  Dialog,
  HelpTooltip,
  OverflowMenu,
  Sheet,
  Typography,
} from '../index';
import type { CoreSpecimenProps } from './CoreSpecimens';
import './specimens.scss';

function OverlayExamples() {
  const [selection, setSelection] = useState('None');
  const [dialog, setDialog] = useState(false);
  const [sheet, setSheet] = useState(false);
  const dialogTrigger = useRef<HTMLButtonElement>(null);
  const sheetTrigger = useRef<HTMLButtonElement>(null);
  return (
    <main className="mudra-specimens">
      <Typography as="h1" role="page-title">
        Scoped overlays
      </Typography>
      <section className="mudra-specimen-panel">
        <Typography as="h2" role="section-title">
          CMP-20 Menus and help
        </Typography>
        <OverflowMenu
          actions={[
            { id: 'rename', label: 'Rename', onSelect: () => setSelection('Rename') },
            { id: 'duplicate', label: 'Duplicate', onSelect: () => setSelection('Duplicate') },
            { id: 'archive', label: 'Archive', disabled: true, onSelect: () => undefined },
          ]}
        />
        <ContextPopover label="Document information">
          Final PDF availability depends on completion.
        </ContextPopover>
        <HelpTooltip label="Help" text="The final PDF is available after completion." />
        <p role="status">Selected: {selection}</p>
      </section>
      <section className="mudra-specimen-panel">
        <Typography as="h2" role="section-title">
          CMP-21 Dialog and sheet
        </Typography>
        <Button
          ref={dialogTrigger}
          label="Open confirmation"
          variant="destructive"
          onClick={() => setDialog(true)}
        />
        <Button
          ref={sheetTrigger}
          label="Open details sheet"
          variant="secondary"
          onClick={() => setSheet(true)}
        />
        <Dialog
          title="Confirm action"
          open={dialog}
          onClose={() => setDialog(false)}
          onClosed={() => dialogTrigger.current?.focus()}
          footer={
            <div className="mudra-overlay-actions">
              <Button label="Cancel action" variant="secondary" onClick={() => setDialog(false)} />
              <Button
                label="Confirm action"
                variant="destructive"
                onClick={() => {
                  setSelection('Confirmed');
                  setDialog(false);
                }}
              />
            </div>
          }
        >
          Synthetic confirmation content. No documents are modified.
        </Dialog>
        <Sheet
          title="Document details"
          open={sheet}
          onClose={() => setSheet(false)}
          onClosed={() => sheetTrigger.current?.focus()}
          footer={<Button label="Done" onClick={() => setSheet(false)} />}
        >
          Synthetic document information.
        </Sheet>
      </section>
    </main>
  );
}

export function OverlaySpecimens({ preset, density }: CoreSpecimenProps) {
  return (
    <ThemeScope mode="public">
      <div className="mudra-specimens">
        <ThemeScope
          mode="preview"
          selection={{
            kind: 'custom',
            preset,
            editable: { ...getPresetEditableTheme(preset), density },
          }}
        >
          <OverlayExamples />
        </ThemeScope>
        <Button label="Outer application action" />
      </div>
    </ThemeScope>
  );
}
