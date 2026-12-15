import { queryOptions, useQuery } from '@tanstack/react-query';
import { ApiError } from '../../api/ApiError';
import { getRuntimeLimits } from '../../api/configuration';

type Account = { id: string; emailVerified: boolean } | null;

// Use only within the SessionProvider's disposable account query client.
export function runtimeLimitsOptions(account: Account) {
  const accountId = account?.emailVerified ? account.id : null;
  return queryOptions({
    queryKey: ['configuration', 'limits', accountId] as const,
    enabled: accountId !== null,
    queryFn: ({ signal }) => {
      if (accountId === null) throw new ApiError('AUTHENTICATION_REQUIRED');
      return getRuntimeLimits(signal);
    },
    staleTime: 0,
    retry: false,
    refetchInterval: false,
  });
}

export function useRuntimeLimits(account: Account) {
  const query = useQuery(runtimeLimitsOptions(account));
  // A refetch failure must not expose previously cached limits as current guidance.
  const snapshot = account?.emailVerified && query.isSuccess ? query.data : undefined;
  return { query, snapshot };
}
