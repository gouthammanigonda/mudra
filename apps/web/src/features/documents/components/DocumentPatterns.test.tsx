import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { ActivityTimeline, DashboardSummary, RecipientProgress } from './DocumentPatterns';

test('dashboard rejects invalid counts and exposes exactly four actions', () => {
  const counts = { actionRequired: 2, drafts: 4, active: 7, completed: 12 };
  const html = renderToStaticMarkup(
    <DashboardSummary counts={counts} onSelect={() => undefined} />,
  );
  expect(html.match(/<button/g)).toHaveLength(4);
  expect(html).toContain('02');
  expect(() =>
    renderToStaticMarkup(
      <DashboardSummary counts={{ ...counts, drafts: -1 }} onSelect={() => undefined} />,
    ),
  ).toThrow('Dashboard counts must be nonnegative integers');
});

test('recipient delivery and progress stay separate, actions require explicit capability', () => {
  const html = renderToStaticMarkup(
    <RecipientProgress
      name="Sam Lee"
      email="sam@example.com"
      role="viewer"
      progress="Viewed"
      delivery="Provider accepted"
    />,
  );
  expect(html).toContain('Viewed');
  expect(html).toContain('Provider accepted');
  expect(html).not.toContain('Resend invitation');
});

test('timeline preserves server order and timestamps without edit actions', () => {
  const html = renderToStaticMarkup(
    <ActivityTimeline
      entries={[
        {
          id: '2',
          summary: 'Later event',
          actorLabel: 'System',
          occurredAt: '2026-12-08T05:12:00Z',
          timeLabel: '10:42',
        },
        {
          id: '1',
          summary: 'Earlier event',
          actorLabel: 'Owner',
          occurredAt: '2026-12-08T03:45:00Z',
          timeLabel: '09:15',
        },
      ]}
    />,
  );
  expect(html.indexOf('Later event')).toBeLessThan(html.indexOf('Earlier event'));
  expect(html).toMatch(/<time datetime="2026-12-08T05:12:00Z">10:42<\/time>/i);
  expect(html).not.toContain('<button');
});
