import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Tabs } from 'antd';
import { useState } from 'react';
import { ThemeScope } from '../theme/ThemeScope';
import { Button, Typography } from '../ui';
import { namedTabBar } from '../ui/navigation/namedTabBar';
import type { CoreSpecimenProps } from '../ui/specimens/CoreSpecimens';
import '../ui/specimens/specimens.scss';
import {
  FieldOverlay,
  FieldPalette,
  FieldProperties,
  PdfWorkspaceFrame,
  type PropertyValues,
  type RecipientSlot,
} from './PdfPatterns';
import './pdf-specimens.scss';

const slots: readonly RecipientSlot[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export function PdfPatterns({ preset, density }: CoreSpecimenProps) {
  const [value, setValue] = useState<PropertyValues>({
    type: 'Signature',
    recipientId: 'alex',
    label: 'Signature',
    required: true,
    placeholder: '',
    radioGroup: '',
  });
  const [paletteOpen, setPaletteOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [tab, setTab] = useState('fields');
  const [zoom, setZoom] = useState(100);
  const [message, setMessage] = useState('');
  const [selected, setSelected] = useState(false);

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
          PDF presentation patterns
        </Typography>
        <p>Synthetic pages only. No PDF loaded, edited or saved.</p>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-28–30 Workspace, fields and properties
          </Typography>
          <PdfWorkspaceFrame
            paletteOpen={paletteOpen}
            inspectorOpen={inspectorOpen}
            onPaletteToggle={() => setPaletteOpen((old) => !old)}
            onInspectorToggle={() => setInspectorOpen((old) => !old)}
            zoomLabel={zoom + '%'}
            onZoomOut={() => setZoom((old) => Math.max(50, old - 25))}
            onZoomIn={() => setZoom((old) => Math.min(150, old + 25))}
            onFit={() => setZoom(100)}
            history={{
              canUndo: false,
              canRedo: false,
              onUndo: () => undefined,
              onRedo: () => undefined,
            }}
            saveLabel="Sample save state"
            palette={
              <Tabs
                renderTabBar={namedTabBar('Workspace sidebar')}
                destroyOnHidden
                activeKey={tab}
                onChange={setTab}
                items={[
                  {
                    key: 'fields',
                    label: 'Fields',
                    children: (
                      <FieldPalette
                        selected={value.type}
                        onSelect={(type) => setValue((old) => ({ ...old, type }))}
                      />
                    ),
                  },
                  {
                    key: 'pages',
                    label: 'Pages',
                    children: (
                      <div className="mudra-pdf-tools">
                        {[1, 2].map((page) => (
                          <Button
                            key={page}
                            label={'Page ' + page}
                            variant="secondary"
                            onClick={() => setMessage('Page requested: ' + page)}
                          />
                        ))}
                      </div>
                    ),
                  },
                ]}
              />
            }
            pages={
              <>
                {[1, 2].map((page) => (
                  <div className="mudra-sample-paper" key={page} data-zoom={zoom}>
                    <strong>Sample page {page}</strong>
                    <p>Agreement — synthetic document</p>
                    <div className="mudra-sample-lines" aria-hidden="true" />
                    {page === 1 && (
                      <FieldOverlay
                        type={value.type}
                        recipient={{ slot: 1, label: 'Alex Morgan' }}
                        required={value.required}
                        selected={selected}
                        onSelect={() => setSelected((old) => !old)}
                      />
                    )}
                  </div>
                ))}
              </>
            }
            inspector={
              <FieldProperties
                value={value}
                recipients={[
                  { value: 'alex', label: 'Alex Morgan' },
                  { value: 'sam', label: 'Sam Lee' },
                ]}
                radioGroups={[{ value: 'sample', label: 'Example group' }]}
                onChange={setValue}
                onDuplicate={() => setMessage('Duplicate requested')}
                onDelete={() => setMessage('Delete requested')}
                overlap
              />
            }
          />
        </section>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            Assignment and overlay states
          </Typography>
          <div className="mudra-specimen-row">
            {slots.map((slot) => (
              <FieldOverlay key={slot} type="Signature" recipient={{ slot, label: 'Recipient' }} />
            ))}
          </div>
          <div className="mudra-specimen-row">
            <FieldOverlay type="Text" invalid />
            <FieldOverlay type="Initials" locked recipient={{ slot: 2, label: 'Sam Lee' }} />
            <FieldOverlay type="Date" selected required recipient={{ slot: 3, label: 'Example' }} />
          </div>
          <div className="mudra-overlay-backgrounds">
            {['white', 'dark', 'cream', 'blue'].map((background) => (
              <div key={background} data-paper={background}>
                <FieldOverlay type="Signature" selected recipient={{ slot: 1, label: 'Alex' }} />
              </div>
            ))}
          </div>
        </section>
        <p role="status">{message}</p>
      </main>
    </ThemeScope>
  );
}

const meta = {
  title: 'PDF/Presentation',
  component: PdfPatterns,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof PdfPatterns>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
