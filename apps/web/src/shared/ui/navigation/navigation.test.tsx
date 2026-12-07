import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { NavigationList, SegmentedControl, Stepper, Tabs } from '../index';

const noop = () => undefined;

test('tabs expose selection, linked panels and only one tab stop', () => {
  const html = renderToStaticMarkup(
    <Tabs
      label="Settings"
      items={[
        { value: 'profile', label: 'Profile', panel: 'Profile panel' },
        { value: 'appearance', label: 'Appearance', panel: 'Appearance panel' },
      ]}
      value="profile"
      onValueChange={noop}
    />,
  );
  expect(html).toContain('role="tablist"');
  expect(html).toContain('aria-selected="true"');
  expect(html).toContain('tabIndex="-1"');
  expect(html).toContain('role="tabpanel"');
  expect(html).not.toContain('Appearance panel');
});

test('segmented controls are native radios with visible labels', () => {
  const html = renderToStaticMarkup(
    <SegmentedControl
      label="Scope"
      value="all"
      onValueChange={noop}
      items={[{ value: 'all', label: 'All' }]}
    />,
  );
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
  expect(html.match(/<button/g)).toHaveLength(1);
  expect(html).toContain('Upcoming');
});
