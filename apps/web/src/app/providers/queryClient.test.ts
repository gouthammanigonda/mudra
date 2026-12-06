import { expect, test } from 'vitest';
import { createScopeQueryClient } from './queryClient';

test('separate query clients do not share cached records', () => {
  const first = createScopeQueryClient();
  const second = createScopeQueryClient();
  try {
    first.setQueryData(['synthetic'], 'first scope');
    expect(second.getQueryData(['synthetic'])).toBeUndefined();
    expect(first.getDefaultOptions().mutations?.retry).toBe(false);
    expect(first.getDefaultOptions().queries?.retry).toBe(false);
  } finally {
    first.clear();
    second.clear();
  }
});
