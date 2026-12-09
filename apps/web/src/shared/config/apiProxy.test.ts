import { expect, test } from 'vitest';
import { resolveApiProxyTarget } from './apiProxy';

test('development target is configurable and defaults to the existing API port', () => {
  expect(resolveApiProxyTarget(undefined)).toBe('http://127.0.0.1:3000');
  expect(resolveApiProxyTarget('https://api.example.invalid/')).toBe('https://api.example.invalid');
});

test.each([
  '',
  'ftp://example.invalid',
  'https://user:secret@example.invalid',
  'https://example.invalid/api',
  'https://example.invalid/?token=x',
  'https://example.invalid/#fragment',
])('rejects invalid proxy targets', (value) => {
  expect(() => resolveApiProxyTarget(value)).toThrow('MUDRA_API_PROXY_TARGET');
});
