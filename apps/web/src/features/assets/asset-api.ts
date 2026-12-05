import type { components } from '@personal-finance/api-client';
import { queryClient } from '../../app/query-client';

export type Financing = components['schemas']['FinancingDto'];
export type Investment = components['schemas']['InvestmentDto'];
export const investmentKinds = [
  'fund',
  'pension',
  'crypto',
  'other',
] as const satisfies readonly Investment['kind'][];
export type Movement = components['schemas']['MovementDto'];
export type AssetKind = 'financing' | 'investments';
export async function refreshAssets(userId: string): Promise<void> {
  await queryClient.invalidateQueries({
    predicate: (query) =>
      [
        'financing',
        'investments',
        'asset-reports',
        'investment-entries',
        'investment-detail',
        'commitments',
        'commitments-detail',
      ].includes(String(query.queryKey[0])) && query.queryKey[1] === userId,
  });
}
