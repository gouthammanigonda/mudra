import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { TextInput, Textarea } from '../index';

const noop = () => undefined;

test('input has a visible label and stable required, hint and error associations', () => {
  const html = renderToStaticMarkup(
    <TextInput
      id="email"
      label="Email"
      kind="email"
      value=""
      onValueChange={noop}
      required
      hint="Work address"
      error="Enter a valid email"
    />,
  );
  expect(html).toContain('for="email"');
  expect(html).toContain('id="email"');
  expect(html).toContain('ant-input');
  expect(html).toContain('type="email"');
  expect(html).toContain('required=""');
  expect(html).toContain('aria-invalid="true"');
  expect(html).toContain('aria-describedby="email-hint email-error"');
  expect(html).toContain('id="email-error"');
});

test('disabled, read-only and password controls retain native semantics', () => {
  const readOnly = renderToStaticMarkup(
    <TextInput label="Name" value="Sample" onValueChange={noop} readOnly />,
  );
  expect(readOnly).toContain('readOnly=""');
  const disabled = renderToStaticMarkup(
    <TextInput label="Name" value="" onValueChange={noop} disabled />,
  );
  expect(disabled).toContain('disabled=""');
  const password = renderToStaticMarkup(
    <TextInput
      label="Password"
      kind="password"
      value=""
      onValueChange={noop}
      allowPasswordReveal
    />,
  );
  expect(password).toContain('type="password"');
  expect(password).toContain('aria-label="Show password"');
  expect(password).toContain('role="button"');
  expect(password).toContain('tabindex="0"');
});

test('hex is editable text and bounded textarea count is associated without truncating', () => {
  const hex = renderToStaticMarkup(
    <TextInput label="Color" kind="hex" value="#12" onValueChange={noop} />,
  );
  expect(hex).toContain('type="text"');
  expect(hex).toContain('value="#12"');
  const message = renderToStaticMarkup(
    <Textarea id="message" label="Message" value="Sample" onValueChange={noop} maxLength={10} />,
  );
  expect(message).toContain('ant-input');
  expect(message).toMatch(/maxlength="10"/i);
  expect(message).toContain('aria-describedby="message-count"');
  expect(message).toContain('6 / 10');
});
