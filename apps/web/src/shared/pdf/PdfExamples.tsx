import { Tabs } from 'antd';
import { useState } from 'react';
import { Button, Typography } from '../ui';
import { namedTabBar } from '../ui/navigation/namedTabBar';
import {
  fieldTypes,
  FieldOverlay,
  FieldPalette,
  FieldProperties,
  PdfWorkspaceFrame,
  type PropertyValues,
  type RecipientSlot,
} from './PdfPatterns';
import './pdf-specimens.scss';

const slots: readonly RecipientSlot[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export function PdfExamples({
  variant = 'all',
}: {
  variant?:
    | 'all'
    | 'workspace'
    | 'collapsed'
    | 'palette'
    | 'palette-disabled'
    | 'overlays'
    | 'properties'
    | 'text-properties'
    | 'radio-properties'
    | 'locked-properties';
}) {
  const [value, setValue] = useState<PropertyValues>({
    type:
      variant === 'text-properties'
        ? 'Text'
        : variant === 'radio-properties'
          ? 'Radio'
          : 'Signature',
    recipientId: 'alex',
    label: 'Signature',
    required: true,
    placeholder: '',
    radioGroup: '',
  });
  const [paletteOpen, setPaletteOpen] = useState(variant !== 'collapsed');
  const [inspectorOpen, setInspectorOpen] = useState(variant !== 'collapsed');
  const [tab, setTab] = useState('fields');
  const [zoom, setZoom] = useState(100);
  const [message, setMessage] = useState('');
  const [selected, setSelected] = useState(false);

  const inspector = (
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
      disabled={variant === 'locked-properties'}
      overlap
    />
  );

  return (
    <>
      {['all', 'workspace', 'collapsed'].includes(variant) && (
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
            inspector={inspector}
          />
        </section>
      )}
      {['all', 'overlays'].includes(variant) && (
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            Assignment and overlay states
          </Typography>
          {variant === 'overlays' && (
            <div className="mudra-specimen-row">
              {fieldTypes.map((type) => (
                <FieldOverlay key={type} type={type} recipient={{ slot: 1, label: 'Example' }} />
              ))}
            </div>
          )}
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
      )}
      {['palette', 'palette-disabled'].includes(variant) && (
        <FieldPalette
          selected={value.type}
          disabled={variant === 'palette-disabled'}
          onSelect={(type) => setValue((old) => ({ ...old, type }))}
        />
      )}
      {['properties', 'text-properties', 'radio-properties', 'locked-properties'].includes(
        variant,
      ) && inspector}
      <p role="status">{message}</p>
    </>
  );
}
