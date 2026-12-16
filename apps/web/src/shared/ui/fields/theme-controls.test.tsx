import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { ColorPicker, Slider } from 'antd';
import { DateControl, TextInput } from '../index';
import { assertSliderValue, isOpaqueHex } from './themeControlValues';
import { formatDateOnly, isDateOnly } from './dateOnly';

const noop = () => undefined;

test('calendar validation handles leap years and date-only formatting', () => {
  expect(isDateOnly('2000-02-29')).toBe(true);
  expect(isDateOnly('1900-02-29')).toBe(false);
  expect(isDateOnly('2026-04-31')).toBe(false);
  expect(isDateOnly('2026-12-07T00:00:00Z')).toBe(false);
  expect(formatDateOnly('2026-12-07')).toBe('07/12/2026');
});

test('date input is native and optional clear is absent for required dates', () => {
  const optional = renderToStaticMarkup(
    <DateControl label="Date" value="2026-12-07" onValueChange={noop} />,
  );
  expect(optional).toContain('type="date"');
  expect(optional).toContain('07/12/2026');
  expect(optional).toContain('aria-label="Clear date"');
  const required = renderToStaticMarkup(
    <DateControl label="Date" value="" required onValueChange={noop} />,
  );
  expect(required).toContain('required=""');
  expect(required).not.toContain('Clear date');
});

test('slider validates exact bounds and color separates invalid draft', () => {
  expect(() => assertSliderValue(7, 4, 16, 2)).toThrow();
  expect(() => assertSliderValue(8, 4, 16, 2)).not.toThrow();
  expect(isOpaqueHex('#12')).toBe(false);
  expect(isOpaqueHex('#A34630')).toBe(true);
  const html = renderToStaticMarkup(
    <>
      <Slider ariaLabelForHandle="Radius" value={8} min={4} max={16} step={2} />
      <ColorPicker value="#A34630" format="hex" disabledAlpha />
      <TextInput label="Primary hex" value="#12" onValueChange={noop} />
    </>,
  );
  expect(html).toContain('role="slider"');
  expect(html).toContain('aria-valuenow="8"');
  expect(html).toContain('ant-color-picker');
  expect(html).toContain('value="#12"');
});
