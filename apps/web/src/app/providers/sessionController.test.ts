import { expect, test, vi } from 'vitest';
import type { AccountSession } from '../../api/auth';
import { createSessionController } from './sessionController';

function account(id: string, verified = true): AccountSession {
  return {
    user: { id, name: 'Synthetic', email: 'test@example.invalid', emailVerified: verified },
    session: { expiresAt: new Date(Date.now() + 86_400_000).toISOString() },
    csrfToken: 'a'.repeat(43),
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test('bootstrap resolves anonymous and verified states with separate clients', async () => {
  const read = vi
    .fn<(signal: AbortSignal) => Promise<AccountSession | null>>()
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce(account('a'));
  const controller = createSessionController({ read, revoke: vi.fn() });
  expect(controller.getSnapshot().state.kind).toBe('loading');
  await controller.refresh();
  const first = controller.getSnapshot().client!;
  expect(controller.getSnapshot().state.kind).toBe('anonymous');
  first.setQueryData(['synthetic'], 'old');
  await controller.refresh();
  const second = controller.getSnapshot().client!;
  expect(controller.getSnapshot().state.kind).toBe('verified');
  expect(second).not.toBe(first);
  expect(first.getQueryData(['synthetic'])).toBeUndefined();
  expect(second.getQueryData(['synthetic'])).toBeUndefined();
  controller.reset();
});

test('account changes clear old query and mutation caches', async () => {
  const read = vi
    .fn<(signal: AbortSignal) => Promise<AccountSession | null>>()
    .mockResolvedValueOnce(account('a'))
    .mockResolvedValueOnce(account('b', false));
  const controller = createSessionController({ read, revoke: vi.fn() });
  await controller.refresh();
  const old = controller.getSnapshot().client!;
  old.setQueryData(['private'], 'a');
  old.getMutationCache().build(old, { mutationKey: ['private'] });
  await controller.refresh();
  expect(old.getQueryCache().getAll()).toHaveLength(0);
  expect(old.getMutationCache().getAll()).toHaveLength(0);
  expect(controller.getSnapshot().state.kind).toBe('unverified');
  expect(controller.getSnapshot().client?.getQueryData(['private'])).toBeUndefined();
  controller.reset();
});

test('superseded responses cannot restore a previous account', async () => {
  const earlier = deferred<AccountSession | null>();
  const read = vi
    .fn<(signal: AbortSignal) => Promise<AccountSession | null>>()
    .mockReturnValueOnce(earlier.promise)
    .mockResolvedValueOnce(account('b'));
  const controller = createSessionController({ read, revoke: vi.fn() });
  const first = controller.refresh();
  await controller.refresh();
  expect(read.mock.calls[0]?.[0].aborted).toBe(true);
  earlier.resolve(account('a'));
  await first;
  expect(controller.getSnapshot().state).toMatchObject({
    kind: 'verified',
    account: { user: { id: 'b' } },
  });
  controller.reset();
});

test('read failure keeps protected content unavailable, not anonymous', async () => {
  const controller = createSessionController({
    read: vi.fn().mockRejectedValue(new Error('offline')),
    revoke: vi.fn(),
  });
  await controller.refresh();
  expect(controller.getSnapshot()).toMatchObject({ state: { kind: 'unavailable' }, client: null });
});

test('logout clears local data before acknowledgement and serializes revocation', async () => {
  const result = deferred<void>();
  const revoke = vi.fn().mockReturnValue(result.promise);
  const read = vi.fn().mockResolvedValue(account('a'));
  const controller = createSessionController({ read, revoke });
  await controller.refresh();
  const old = controller.getSnapshot().client!;
  old.setQueryData(['private'], 'old');
  const pending = controller.logout();
  expect(controller.getSnapshot().client).toBeNull();
  expect(old.getQueryCache().getAll()).toHaveLength(0);
  expect(revoke).toHaveBeenCalledWith({ kind: 'session', token: 'a'.repeat(43) });
  await expect(controller.logout()).resolves.toBe(false);
  await controller.refresh();
  expect(read).toHaveBeenCalledTimes(1);
  result.resolve(undefined);
  await expect(pending).resolves.toBe(true);
  expect(controller.getSnapshot().state.kind).toBe('anonymous');
  expect(controller.getSnapshot().client).not.toBe(old);
  controller.reset();
});

test('failed logout remains explicitly unconfirmed with no protected cache', async () => {
  const revoke = vi.fn().mockRejectedValue(new Error('offline'));
  const controller = createSessionController({
    read: vi.fn().mockResolvedValue(account('a')),
    revoke,
  });
  await controller.refresh();
  await expect(controller.logout()).resolves.toBe(false);
  expect(controller.getSnapshot()).toMatchObject({
    state: { kind: 'unavailable' },
    client: null,
    logoutUnconfirmed: true,
  });
  expect(revoke).toHaveBeenCalledTimes(1);
});

test('reset aborts pending bootstrap and prevents a late response from restoring state', async () => {
  const result = deferred<AccountSession | null>();
  const read = vi
    .fn<(signal: AbortSignal) => Promise<AccountSession | null>>()
    .mockReturnValue(result.promise);
  const controller = createSessionController({ read, revoke: vi.fn() });
  const pending = controller.refresh();
  controller.reset();
  expect(read.mock.calls[0]?.[0].aborted).toBe(true);
  result.resolve(account('a'));
  await pending;
  expect(controller.getSnapshot()).toMatchObject({ state: { kind: 'loading' }, client: null });
});

test('scope transitions notify consumers and unsubscribe safely', async () => {
  const controller = createSessionController({
    read: vi.fn().mockResolvedValue(null),
    revoke: vi.fn(),
  });
  const listener = vi.fn();
  const unsubscribe = controller.subscribe(listener);
  await controller.refresh();
  expect(listener).toHaveBeenCalledTimes(2);
  unsubscribe();
  controller.reset();
  expect(listener).toHaveBeenCalledTimes(2);
});

test('expired server response cannot expose an account or a query client', async () => {
  const expired = account('a');
  expired.session.expiresAt = new Date(Date.now() - 1000).toISOString();
  const controller = createSessionController({
    read: vi.fn().mockResolvedValue(expired),
    revoke: vi.fn(),
  });
  await controller.refresh();
  expect(controller.getSnapshot()).toMatchObject({
    state: { kind: 'unavailable' },
    client: null,
  });
});

test('passive revalidation disposes the old scope when server reports expiry', async () => {
  const read = vi
    .fn<(signal: AbortSignal) => Promise<AccountSession | null>>()
    .mockResolvedValueOnce(account('a'))
    .mockResolvedValueOnce(null);
  const controller = createSessionController({ read, revoke: vi.fn() });
  await controller.refresh();
  const previous = controller.getSnapshot().client!;
  previous.setQueryData(['private'], 'old');
  await controller.revalidate();
  expect(previous.getQueryCache().getAll()).toHaveLength(0);
  expect(controller.getSnapshot().state.kind).toBe('anonymous');
  controller.reset();
});

test('passive revalidation coalesces concurrent foreground signals', async () => {
  const next = deferred<AccountSession | null>();
  const read = vi
    .fn<(signal: AbortSignal) => Promise<AccountSession | null>>()
    .mockResolvedValueOnce(account('a'))
    .mockReturnValueOnce(next.promise);
  const controller = createSessionController({ read, revoke: vi.fn() });
  await controller.refresh();
  const pending = controller.revalidate();
  expect(controller.getSnapshot().client).toBeNull();
  await controller.revalidate();
  expect(read).toHaveBeenCalledTimes(2);
  next.resolve(account('b'));
  await pending;
  expect(controller.getSnapshot().state).toMatchObject({
    kind: 'verified',
    account: { user: { id: 'b' } },
  });
  controller.reset();
});

test('foreground signals cannot reopen an unconfirmed logout or interrupt anonymous input', async () => {
  const read = vi
    .fn<(signal: AbortSignal) => Promise<AccountSession | null>>()
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce(account('a'));
  const controller = createSessionController({
    read,
    revoke: vi.fn().mockRejectedValue(new Error('offline')),
  });
  await controller.refresh();
  await controller.revalidate();
  expect(read).toHaveBeenCalledTimes(1);
  await controller.refresh();
  await controller.logout();
  await controller.revalidate();
  expect(read).toHaveBeenCalledTimes(2);
  expect(controller.getSnapshot()).toMatchObject({
    logoutUnconfirmed: true,
    state: { kind: 'unavailable' },
    client: null,
  });
});
