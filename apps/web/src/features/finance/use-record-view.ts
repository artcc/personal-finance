import { useEffect, useState } from 'react';
import type { components } from '@personal-finance/api-client';
import {
  recordFilterPreference,
  recordViewPreference,
  saveRecordFilter,
  saveRecordView,
  type RecordFilter,
  type RecordView,
} from '../../i18n/preferences';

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

export function useRecordFilter<T extends string>(
  name: RecordFilter | null,
  choices: readonly T[],
  fallback: T,
) {
  const [value, setValue] = useState(() =>
    name ? recordFilterPreference(name, choices, fallback) : fallback,
  );
  useEffect(() => {
    if (name) saveRecordFilter(name, value);
  }, [name, value]);
  return [value, setValue] as const;
}
