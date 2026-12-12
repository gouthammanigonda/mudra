import { QueryClientProvider } from '@tanstack/react-query';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import type { SessionState } from '../../features/auth';
import { createSessionController } from './sessionController';
import { scheduleSessionExpiry } from './sessionExpiry';

interface SessionContextValue {
  state: SessionState;
  logoutUnconfirmed: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<boolean>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({
  children,
  pending,
  independentContent,
}: {
  children: ReactNode;
  pending: ReactNode;
  independentContent?: ReactNode;
}) {
  const [controller] = useState(createSessionController);
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  useEffect(() => {
    void controller.refresh();
    return controller.reset;
  }, [controller]);

  const state = snapshot.state;
  const expiresAt =
    state.kind === 'verified' || state.kind === 'unverified'
      ? state.account.session.expiresAt
      : null;
  useEffect(() => {
    if (!expiresAt) return;
    return scheduleSessionExpiry(expiresAt, () => {
      void controller.revalidate();
    });
  }, [controller, expiresAt, snapshot.scope]);

  useEffect(() => {
    function revalidateWhenVisible() {
      if (document.visibilityState === 'visible') void controller.revalidate();
    }
    window.addEventListener('focus', revalidateWhenVisible);
    window.addEventListener('online', revalidateWhenVisible);
    document.addEventListener('visibilitychange', revalidateWhenVisible);
    return () => {
      window.removeEventListener('focus', revalidateWhenVisible);
      window.removeEventListener('online', revalidateWhenVisible);
      document.removeEventListener('visibilitychange', revalidateWhenVisible);
    };
  }, [controller]);

  return (
    <SessionContext.Provider
      value={{
        state: snapshot.state,
        logoutUnconfirmed: snapshot.logoutUnconfirmed,
        refresh: controller.refresh,
        logout: controller.logout,
      }}
    >
      {independentContent}
      {snapshot.client ? (
        <QueryClientProvider key={snapshot.scope} client={snapshot.client}>
          {children}
        </QueryClientProvider>
      ) : independentContent ? null : (
        pending
      )}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);
  if (!context) throw new Error('SessionProvider is required.');
  return context;
}
