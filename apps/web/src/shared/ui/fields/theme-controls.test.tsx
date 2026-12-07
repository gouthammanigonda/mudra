import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { ColorPicker, DateControl, Slider } from '../index';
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
  expect(() =>
    renderToStaticMarkup(
      <Slider label="Radius" value={7} min={4} max={16} step={2} onValueChange={noop} />,
    ),
  ).toThrow();
  const html = renderToStaticMarkup(
    <ColorPicker label="Primary" color="#A34630" hexDraft="#12" onHexChange={noop} />,
  );
  expect(html).toContain('type="color"');
  expect(html).toContain('value="#a34630"');
  expect(html).toContain('value="#12"');
});
