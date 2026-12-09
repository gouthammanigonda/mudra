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

interface SessionContextValue {
  state: SessionState;
  logoutUnconfirmed: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<boolean>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

// Kept unmounted until the approved identity acceptance path is ready.
export function SessionProvider({
  children,
  pending,
}: {
  children: ReactNode;
  pending: ReactNode;
}) {
  const [controller] = useState(createSessionController);
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  useEffect(() => {
    void controller.refresh();
    return controller.reset;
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
      {snapshot.client ? (
        <QueryClientProvider key={snapshot.scope} client={snapshot.client}>
          {children}
        </QueryClientProvider>
      ) : (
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
