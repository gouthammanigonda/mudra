import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../api/ApiError';
import { getProfile, updateProfileName } from '../../api/account';

export function useAccountProfile(accountId: string) {
  const client = useQueryClient();
  // The SessionProvider owns and discards this query cache with the active account scope.
  const queryKey = ['account', 'profile'] as const;
  const query = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const profile = await getProfile(signal);
      if (profile.id !== accountId) throw new ApiError('INVALID_API_RESPONSE');
      return profile;
    },
    retry: false,
  });

  async function saveName(name: string, csrfToken: string) {
    const profile = await updateProfileName(name, csrfToken);
    if (profile.id !== accountId) throw new ApiError('INVALID_API_RESPONSE');
    await client.cancelQueries({ queryKey });
    client.setQueryData(queryKey, profile);
  }

  return { query, saveName };
}
