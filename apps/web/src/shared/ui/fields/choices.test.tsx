import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { Checkbox, RadioGroup, Select, Switch } from '../index';

const noop = () => undefined;

test('select retains native label, option and required semantics', () => {
  const html = renderToStaticMarkup(
    <Select
      id="role"
      label="Role"
      required
      value="signer"
      onValueChange={noop}
      options={[
        { value: 'signer', label: 'Signer' },
        { value: 'viewer', label: 'Viewer', disabled: true },
      ]}
    />,
  );
  expect(html).toContain('for="role"');
  expect(html).toContain('required=""');
  expect(html).toContain('selected=""');
  expect(html).toContain('disabled=""');
});

test('mixed checkbox is explicit and switch retains checkbox semantics', () => {
  const checkbox = renderToStaticMarkup(
    <Checkbox label="Select all" checked={false} indeterminate onCheckedChange={noop} />,
  );
  expect(checkbox).toContain('aria-checked="mixed"');
  const toggle = renderToStaticMarkup(
    <Switch label="Show hints" checked onCheckedChange={noop} />,
  );
  expect(toggle).toContain('role="switch"');
  expect(toggle).toContain('checked=""');
});

test('radio group exposes a legend, shared name and optional clear', () => {
  const html = renderToStaticMarkup(
    <RadioGroup
      label="Role"
      name="role"
      value="signer"
      onValueChange={noop}
      options={[{ value: 'signer', label: 'Signer' }]}
      allowClear
    />,
  );
  expect(html).toContain('<fieldset');
  expect(html).toContain('<legend');
  expect(html).toContain('name="role"');
  expect(html).toContain('aria-label="Clear selection"');
});
