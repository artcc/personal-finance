import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { requireData } from '../../lib/api-error';

export function useMonthlyExpenses(userId: string, month: string, page: number) {
  return useQuery({
    queryKey: ['expenses', userId, month, page],
    enabled: Boolean(month),
    queryFn: async ({ signal }) =>
      requireData(
        await api.GET('/api/v1/expenses', { signal, params: { query: { month, page } } }),
      ),
  });
}
