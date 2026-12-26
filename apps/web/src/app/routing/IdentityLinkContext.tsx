import { createContext, useContext, type ReactNode } from 'react';
import type { IdentityLink } from './identityLink';

const IdentityLinkContext = createContext<IdentityLink | null>(null);

export function IdentityLinkProvider({
  value,
  children,
}: {
  value: IdentityLink | null;
  children: ReactNode;
}) {
  return <IdentityLinkContext.Provider value={value}>{children}</IdentityLinkContext.Provider>;
}

export function useIdentityLink(): IdentityLink | null {
  return useContext(IdentityLinkContext);
}
