import { afterEach, expect, test, vi } from 'vitest';
import { isSessionExpired, scheduleSessionExpiry } from './sessionExpiry';

afterEach(() => vi.useRealTimers());

test('expiry uses the exact deadline and fails closed on an invalid timestamp', () => {
  const expiresAt = '2026-12-16T00:00:00.000Z';
  const deadline = Date.parse(expiresAt);
  expect(isSessionExpired(expiresAt, deadline - 1)).toBe(false);
  expect(isSessionExpired(expiresAt, deadline)).toBe(true);
  expect(isSessionExpired('invalid', deadline)).toBe(true);
});

test('timer calls expiry only at the deadline and supports disposal', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-09T00:00:00.000Z'));
  const expire = vi.fn();
  const deadline = new Date(Date.now() + 1000).toISOString();
  const cancel = scheduleSessionExpiry(deadline, expire);
  vi.advanceTimersByTime(999);
  expect(expire).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(expire).toHaveBeenCalledTimes(1);
  cancel();
  const cancelSecond = scheduleSessionExpiry(new Date(Date.now() + 1000).toISOString(), expire);
  cancelSecond();
  vi.advanceTimersByTime(1000);
  expect(expire).toHaveBeenCalledTimes(1);
});

test('long deadlines do not overflow the browser timer', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-09T00:00:00.000Z'));
  const expire = vi.fn();
  const delay = 2_147_483_647 + 5000;
  const cancel = scheduleSessionExpiry(new Date(Date.now() + delay).toISOString(), expire);
  vi.advanceTimersByTime(delay - 1);
  expect(expire).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(expire).toHaveBeenCalledTimes(1);
  cancel();
});
