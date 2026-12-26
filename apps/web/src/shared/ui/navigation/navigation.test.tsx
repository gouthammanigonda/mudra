import { Segmented, Tabs } from 'antd';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { NavigationList, Stepper } from '../index';
import { namedTabBar } from './namedTabBar';

const noop = () => undefined;

test('tabs expose selection, linked panels and only one tab stop', () => {
  const html = renderToStaticMarkup(
    <Tabs
      renderTabBar={namedTabBar('Settings')}
      destroyOnHidden
      items={[
        { key: 'profile', label: 'Profile', children: 'Profile panel' },
        { key: 'appearance', label: 'Appearance', children: 'Appearance panel' },
      ]}
      activeKey="profile"
      onChange={noop}
    />,
  );
  expect(html).toContain('ant-tabs');
  expect(html).toContain('role="tablist"');
  expect(html).toContain('aria-selected="true"');
  expect(html).toContain('tabindex="-1"');
  expect(html).toContain('role="tabpanel"');
  expect(html).not.toContain('Appearance panel');
});

test('segmented controls are native radios with visible labels', () => {
  const html = renderToStaticMarkup(
    <fieldset>
      <legend>Scope</legend>
      <Segmented<string>
        aria-label="Scope"
        value="all"
        onChange={noop}
        options={[{ value: 'all', label: 'All' }]}
      />
    </fieldset>,
  );
  expect(html).toContain('ant-segmented');
  expect(html).toContain('type="radio"');
  expect(html).toContain('checked=""');
  expect(html).toContain('<legend');
});

test('collapsed navigation retains accessible names and current page', () => {
  const html = renderToStaticMarkup(
    <NavigationList
      label="Workspace"
      activeId="documents"
      collapsed
      items={[{ id: 'documents', href: '#documents', label: 'Documents', icon: 'file' }]}
    />,
  );
  expect(html).toContain('aria-current="page"');
  expect(html).toContain('<a ');
  expect(html).toContain('href="#documents"');
  expect(html).toContain('ant-btn-variant-filled');
  expect(html).not.toContain('role="menuitem"');
  expect(html).toContain('mudra-visually-hidden');
  expect(html).toContain('Documents');
});

test('only explicitly visitable steps are interactive', () => {
  const html = renderToStaticMarkup(
    <Stepper
      label="Preparation"
      onStepChange={noop}
      steps={[
        { id: 'upload', label: 'Upload', state: 'completed', canVisit: true },
        { id: 'prepare', label: 'Prepare', state: 'active' },
        { id: 'send', label: 'Send', state: 'upcoming' },
      ]}
    />,
  );
  expect(html).toContain('aria-current="step"');
  expect(html).toContain('ant-steps');
  expect(html.match(/role="button"/g)).toHaveLength(1);
  expect(html).toContain('Upcoming');
});
