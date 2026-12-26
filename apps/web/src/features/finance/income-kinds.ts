import type { components } from '@personal-finance/api-client';

type IncomeKind = components['schemas']['IncomeDefinitionDto']['kind'];
export const incomeKinds = [
  'salary',
  'professional',
  'other',
] as const satisfies readonly IncomeKind[];
export const incomeKindLabels = {
  salary: 'kinds.salary',
  professional: 'kinds.professionalIncome',
  other: 'kinds.other',
} as const satisfies Record<IncomeKind, string>;
