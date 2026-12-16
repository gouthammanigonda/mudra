import { Checkbox, Radio, Switch } from 'antd';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { Button, Select } from '../index';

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

test('mixed checkbox and switch expose the correct accessible states through AntD', () => {
  const checkbox = renderToStaticMarkup(
    <Checkbox checked={false} indeterminate aria-checked="mixed" onChange={noop}>
      Select all
    </Checkbox>,
  );
  expect(checkbox).toContain('ant-checkbox');
  expect(checkbox).toContain('aria-checked="mixed"');
  const toggle = renderToStaticMarkup(<Switch aria-label="Show hints" checked onChange={noop} />);
  expect(toggle).toContain('role="switch"');
  expect(toggle).toContain('ant-switch');
  expect(toggle).toContain('aria-checked="true"');
});

test('radio group exposes a legend, shared name and optional clear', () => {
  const html = renderToStaticMarkup(
    <fieldset>
      <legend>Role</legend>
      <Radio.Group
        aria-label="Role"
        name="role"
        value="signer"
        onChange={noop}
        options={[{ value: 'signer', label: 'Signer' }]}
      />
      <Button variant="tertiary" label="Clear selection" onClick={noop} />
    </fieldset>,
  );
  expect(html).toContain('ant-radio-group');
  expect(html).toContain('<fieldset');
  expect(html).toContain('<legend');
  expect(html).toContain('name="role"');
  expect(html).toContain('aria-label="Clear selection"');
});
