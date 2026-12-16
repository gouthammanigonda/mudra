import { getPresetEditableTheme } from '@mudra/design-tokens';
import { useState } from 'react';
import { ThemeScope } from '../../theme/ThemeScope';
import { ColorPicker, DateControl, Slider, Typography } from '../index';
import { isOpaqueHex } from '../fields/ThemeControls';
import type { CoreSpecimenProps } from './CoreSpecimens';
import './specimens.scss';

export function DateThemeSpecimens({ preset, density, family }: CoreSpecimenProps) {
  const Container = family ? 'div' : 'main';
  const [date, setDate] = useState('2026-12-01');
  const [radius, setRadius] = useState(8);
  const [fontSize, setFontSize] = useState(14);
  const [color, setColor] = useState('#A34630');
  const [draft, setDraft] = useState('#A34630');
  function updateColor(next: string) {
    setDraft(next);
    if (isOpaqueHex(next)) setColor(next);
  }
  return (
    <ThemeScope
      mode="preview"
      selection={{
        kind: 'custom',
        preset,
        editable: { ...getPresetEditableTheme(preset), density },
      }}
    >
      <Container className={family ? 'mudra-specimens mudra-specimens--single' : 'mudra-specimens'}>
        {!family && (
          <Typography as="h1" role="page-title">
            Date and theme controls
          </Typography>
        )}
        {(!family || family === 'CMP-11') && (
          <section className="mudra-specimen-panel" data-specimen-family="CMP-11">
            <Typography as="h2" role="section-title">
              CMP-11 Date
            </Typography>
            <DateControl
              label="Signing date"
              value={date}
              onValueChange={setDate}
              hint="Select a calendar date. Display follows your browser locale."
            />
            <DateControl
              label="Unavailable date"
              value="2026-12-01"
              disabled
              onValueChange={() => undefined}
            />
          </section>
        )}
        {(!family || family === 'CMP-12') && (
          <section className="mudra-specimen-panel" data-specimen-family="CMP-12">
            <Typography as="h2" role="section-title">
              CMP-12 Slider and color
            </Typography>
            <Slider
              label="Radius"
              value={radius}
              min={4}
              max={16}
              step={2}
              unit="px"
              onValueChange={setRadius}
            />
            <Slider
              label="Font size"
              value={fontSize}
              min={14}
              max={18}
              step={1}
              unit="px"
              onValueChange={setFontSize}
            />
            <ColorPicker
              label="Primary color"
              color={color}
              hexDraft={draft}
              onHexChange={updateColor}
              error={isOpaqueHex(draft) ? undefined : 'Enter a six-digit hex color.'}
            />
          </section>
        )}
      </Container>
    </ThemeScope>
  );
}
