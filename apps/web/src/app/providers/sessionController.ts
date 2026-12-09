import type { QueryClient } from '@tanstack/react-query';
import { getSession, signOut, type AccountSession, type SignOutProof } from '../../api/auth';
import { resolveSessionState, type SessionState } from '../../features/auth';
import { createScopeQueryClient } from './queryClient';
import { isSessionExpired } from './sessionExpiry';

interface SessionSnapshot {
  state: SessionState;
  client: QueryClient | null;
  scope: number;
  logoutUnconfirmed: boolean;
}

interface SessionDependencies {
  read: (signal: AbortSignal) => Promise<AccountSession | null>;
  revoke: (proof: SignOutProof) => Promise<void>;
}

export function createSessionController(
  dependencies: SessionDependencies = { read: getSession, revoke: signOut },
) {
  let snapshot: SessionSnapshot = {
    state: { kind: 'loading' },
    client: null,
    scope: 0,
    logoutUnconfirmed: false,
  };
  let generation = 0;
  let pendingRead: AbortController | null = null;
  let signingOut = false;
  const listeners = new Set<() => void>();

  function publish(next: SessionSnapshot) {
    snapshot = next;
    for (const listener of listeners) listener();
  }

  function clearScope(state: SessionState, logoutUnconfirmed = false) {
    // Cancel in-flight reads and discard both query and mutation caches before exposing a new scope.
    const previous = snapshot.client;
    if (previous) {
      void previous.cancelQueries();
      previous.clear();
    }
    publish({ state, client: null, scope: snapshot.scope + 1, logoutUnconfirmed });
  }

  function resolve(account: AccountSession | null) {
    publish({
      state: resolveSessionState(account),
      client: createScopeQueryClient(),
      scope: snapshot.scope,
      logoutUnconfirmed: false,
    });
  }

  async function refresh(): Promise<void> {
    if (signingOut) return;
    const revision = ++generation;
    pendingRead?.abort();
    const controller = new AbortController();
    pendingRead = controller;
    clearScope({ kind: 'loading' }, snapshot.logoutUnconfirmed);
    try {
      const account = await dependencies.read(controller.signal);
      // Ignore responses from a superseded read, logout or unmounted provider.
      if (generation !== revision) return;
      if (account && isSessionExpired(account.session.expiresAt)) {
        // The client clock is not authority; an inconsistent deadline cannot expose protected data.
        clearScope({ kind: 'unavailable' }, snapshot.logoutUnconfirmed);
        return;
      }
      resolve(account);
    } catch {
      if (generation === revision) {
        clearScope({ kind: 'unavailable' }, snapshot.logoutUnconfirmed);
      }
    } finally {
      if (pendingRead === controller) pendingRead = null;
    }
  }

  async function revalidate(): Promise<void> {
    const state = snapshot.state;
    // Background signals must not restore protected content after an uncertain logout.
    if (snapshot.logoutUnconfirmed || pendingRead || signingOut) return;
    if (state.kind === 'verified' || state.kind === 'unverified') {
      await refresh();
    }
  }

  async function logout(): Promise<boolean> {
    if (signingOut) return false;
    const state = snapshot.state;
    if (state.kind !== 'verified' && state.kind !== 'unverified' && state.kind !== 'anonymous') {
      return false;
    }
    const proof: SignOutProof =
      state.kind === 'anonymous'
        ? { kind: 'bootstrap' }
        : { kind: 'session', token: state.account.csrfToken };
    signingOut = true;
    const revision = ++generation;
    pendingRead?.abort();
    pendingRead = null;
    clearScope({ kind: 'loading' });
    try {
      await dependencies.revoke(proof);
      if (generation !== revision) return false;
      resolve(null);
      return true;
    } catch {
      // Local data is cleared, but a failed request cannot establish server revocation.
      if (generation === revision) clearScope({ kind: 'unavailable' }, true);
      return false;
    } finally {
      signingOut = false;
    }
  }

  function reset() {
    ++generation;
    pendingRead?.abort();
    pendingRead = null;
    clearScope({ kind: 'loading' }, snapshot.logoutUnconfirmed || signingOut);
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    refresh,
    revalidate,
    logout,
    reset,
  };
}
