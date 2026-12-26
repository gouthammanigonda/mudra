import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { Announcement, ContentState, LoadingState, Notice, Toast } from '../index';

test('persistent notices do not automatically create live announcements', () => {
  const html = renderToStaticMarkup(
    <Notice title="Saved" message="Changes saved." tone="success" />,
  );
  expect(html).toContain('ant-alert');
  expect(html).toContain('Saved');
  expect(html).toContain('Changes saved.');
  expect(html).not.toContain('role="alert"');
  expect(html).not.toContain('role="status"');
});

test('toast uses mounted polite and urgent announcement regions', () => {
  const html = renderToStaticMarkup(<Toast message={null} onDismiss={() => undefined} />);
  expect(html).toContain('role="status"');
  expect(html).toContain('role="alert"');
  const urgent = renderToStaticMarkup(<Announcement urgent message="Upload failed" />);
  expect(urgent).toContain('role="alert"');
  expect(urgent).toContain('Upload failed');
});

test('access states cannot invent recovery actions', () => {
  const html = renderToStaticMarkup(
    <ContentState
      kind="unavailable"
      title="Link expired"
      message="Ask the owner for a new link."
    />,
  );
  expect(html).toContain('Link expired');
  expect(html).not.toContain('<button');
});

test('loading skeleton is decorative and exposes a loading status', () => {
  const html = renderToStaticMarkup(<LoadingState label="Loading documents" />);
  expect(html).toContain('role="status"');
  expect(html).toContain('aria-busy="true"');
  expect(html).toContain('ant-skeleton');
  expect(html).toContain('aria-hidden="true"');
});
