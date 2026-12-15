import { expect, test } from 'vitest';
import { isIdentityRouteMode } from './identityMode';

test('only explicit identity builds enable routes and fragment capture', () => {
  for (const mode of ['production', 'development', 'test', '']) {
    expect(isIdentityRouteMode(mode)).toBe(false);
  }
  expect(isIdentityRouteMode('identity-acceptance')).toBe(true);
  expect(isIdentityRouteMode('identity-preview')).toBe(true);
});
