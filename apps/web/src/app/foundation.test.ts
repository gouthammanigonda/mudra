import { expect, test } from 'vitest';
import { foundationTitle } from './foundation';

test('development foundation identifies Mudra', () => {
  expect(foundationTitle).toBe('Mudra');
});
