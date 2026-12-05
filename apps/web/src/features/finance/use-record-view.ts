import { useState } from 'react';
import type { components } from '@personal-finance/api-client';
import { recordViewPreference, saveRecordView, type RecordView } from '../../i18n/preferences';

export const titleOrders = ['titleAsc', 'titleDesc'] as const satisfies readonly NonNullable<
  components['schemas']['AccountListQueryDto']['order']
>[];
export const sourceOrders = [
  ...titleOrders,
  'dateAsc',
  'dateDesc',
  'amountAsc',
  'amountDesc',
] as const satisfies readonly NonNullable<components['schemas']['SourceListQueryDto']['order']>[];

export function useRecordView() {
  const [view, setView] = useState(recordViewPreference);
  function changeView(next: RecordView) {
    saveRecordView(next);
    setView(next);
  }
  return { view, changeView };
}
