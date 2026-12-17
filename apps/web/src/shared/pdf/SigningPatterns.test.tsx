import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { SigningNavigator } from './SigningNavigator';
import { SigningReview, SubmissionStatus } from './SigningReview';

test('required progress excludes optional fields', () => {
  const html = renderToStaticMarkup(
    <SigningNavigator
      fields={[
        { id: '1', label: 'Name', pageLabel: 'Page 1', required: true, state: 'complete' },
        { id: '2', label: 'Text', pageLabel: 'Page 1', required: false, state: 'empty' },
      ]}
      currentId="1"
      onSelect={() => undefined}
      onReview={() => undefined}
    />,
  );
  expect(html).toContain('1 of 1 completed');
  expect(html).toContain('aria-current="true"');
  expect(html).toContain('ant-btn-variant-filled');
  expect(html).toContain('ant-btn-variant-outlined');
  expect(html).toMatch(/<button(?=[^>]*\bdisabled="")(?=[^>]*\baria-label="Next required")[^>]*>/);
});

test('review cannot finish when an optional populated value is invalid', () => {
  const html = renderToStaticMarkup(
    <SigningReview
      mode="sign"
      items={[{ id: 'email', label: 'Email', value: 'Invalid', issue: 'Invalid email' }]}
      canFinish
      onEdit={() => undefined}
      onBack={() => undefined}
      onFinish={() => undefined}
    />,
  );
  expect(html).toMatch(/<button(?=[^>]*\bdisabled="")(?=[^>]*\baria-label="Finish signing")[^>]*>/);
});

test('waiting state never offers final PDF access', () => {
  const html = renderToStaticMarkup(
    <SubmissionStatus
      state="waiting"
      onViewFinal={() => undefined}
      onDownloadFinal={() => undefined}
    />,
  );
  expect(html).toContain('Waiting for remaining signers.');
  expect(html).not.toContain('Download final PDF');
  expect(html).not.toContain('View final PDF');
});

test('pending review disables submission and editing', () => {
  const html = renderToStaticMarkup(
    <SigningReview
      mode="sign"
      items={[{ id: 'name', label: 'Name', value: 'Alex Morgan' }]}
      canFinish
      pending
      onEdit={() => undefined}
      onBack={() => undefined}
      onFinish={() => undefined}
    />,
  );
  expect(html).toMatch(/<button(?=[^>]*\bdisabled="")(?=[^>]*\baria-label="Submitting…")[^>]*>/);
  expect(html).toMatch(/<button(?=[^>]*\bdisabled="")(?=[^>]*\baria-label="Edit Name")[^>]*>/);
});
