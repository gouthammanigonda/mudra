import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button, ColorPicker, DatePicker, Slider } from 'antd';
import dayjs from 'dayjs';
import { labelDatePanel } from '../fields/labelDatePanel';
import { useState } from 'react';
import { ThemeScope } from '../../theme/ThemeScope';
import { TextInput, Typography } from '../index';
import { Field } from '../fields/Field';
import { formatDateOnly, isDateOnly } from '../fields/dateOnly';
import { assertSliderValue, isOpaqueHex } from '../fields/themeControlValues';
import type { CoreSpecimenProps } from './CoreSpecimens';
import { initialColor, initialDate, sliderSettings } from './selectionConfig';
import './specimens.scss';

export function DateThemeSpecimens({ preset, density }: CoreSpecimenProps) {
  const [date, setDate] = useState(initialDate);
  const [radius, setRadius] = useState(sliderSettings.radius.initial);
  const [fontSize, setFontSize] = useState(sliderSettings.fontSize.initial);
  const [color, setColor] = useState(initialColor);
  const [draft, setDraft] = useState(initialColor);
  function updateColor(next: string) {
    setDraft(next);
    if (isOpaqueHex(next)) setColor(next);
  }
  assertSliderValue(
    radius,
    sliderSettings.radius.min,
    sliderSettings.radius.max,
    sliderSettings.radius.step,
  );
  assertSliderValue(
    fontSize,
    sliderSettings.fontSize.min,
    sliderSettings.fontSize.max,
    sliderSettings.fontSize.step,
  );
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
          Date and theme controls
        </Typography>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-11 Date
          </Typography>
          <Field
            label="Signing date"
            hint={date ? 'Date: ' + formatDateOnly(date) : 'Date format: DD/MM/YYYY.'}
          >
            {(attributes) => (
              <div className="mudra-field-control-row">
                <DatePicker
                  panelRender={labelDatePanel}
                  id={attributes.id}
                  aria-label="Signing date"
                  aria-describedby={attributes['aria-describedby']}
                  className="mudra-field-control mudra-antd-field"
                  format="DD/MM/YYYY"
                  value={date ? dayjs(date) : null}
                  allowClear={false}
                  onChange={(next) => {
                    const value = next?.format('YYYY-MM-DD') ?? '';
                    if (value === '' || isDateOnly(value)) setDate(value);
                  }}
                />
                <Button disabled={!date} onClick={() => setDate('')}>
                  Clear signing date
                </Button>
              </div>
            )}
          </Field>
          <Field label="Unavailable date" disabled>
            {(attributes) => (
              <div className="mudra-field-control-row">
                <DatePicker
                  panelRender={labelDatePanel}
                  id={attributes.id}
                  aria-label="Unavailable date"
                  className="mudra-field-control mudra-antd-field"
                  format="DD/MM/YYYY"
                  value={dayjs(initialDate)}
                  allowClear={false}
                  disabled
                />
                <Button disabled>Clear unavailable date</Button>
              </div>
            )}
          </Field>
        </section>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-12 Slider and color
          </Typography>
          <div>
            <span>Radius: {radius} px</span>
            <Slider
              ariaLabelForHandle="Radius"
              ariaValueTextFormatterForHandle={(value) => value + ' px'}
              value={radius}
              min={sliderSettings.radius.min}
              max={sliderSettings.radius.max}
              step={sliderSettings.radius.step}
              onChange={setRadius}
            />
          </div>
          <div>
            <span>Font size: {fontSize} px</span>
            <Slider
              ariaLabelForHandle="Font size"
              ariaValueTextFormatterForHandle={(value) => value + ' px'}
              value={fontSize}
              min={sliderSettings.fontSize.min}
              max={sliderSettings.fontSize.max}
              step={sliderSettings.fontSize.step}
              onChange={setFontSize}
            />
          </div>
          <div className="mudra-color-pair">
            <ColorPicker
              value={color}
              format="hex"
              disabledAlpha
              onChange={(next) => updateColor(next.toHexString())}
            >
              <Button aria-label={'Primary color ' + color.toLowerCase()}>
                {color.toLowerCase()}
              </Button>
            </ColorPicker>
            <TextInput
              label="Primary color hex"
              kind="hex"
              value={draft}
              onValueChange={updateColor}
              error={isOpaqueHex(draft) ? undefined : 'Enter a six-digit hex color.'}
              hint="Use #RRGGBB."
            />
          </div>
        </section>
      </main>
    </ThemeScope>
  );
}

const meta = {
  title: 'Forms/Date and theme',
  component: DateThemeSpecimens,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof DateThemeSpecimens>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
