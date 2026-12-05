import type { components } from '@personal-finance/api-client';

type Payment = components['schemas']['CommitmentDefinitionDto'];
export type PaymentCategory = NonNullable<Payment['category']>;
export type PaymentFrequency = Payment['frequency'];
export const paymentCategories = [
  'housing',
  'utilities',
  'groceries',
  'transport',
  'health',
  'insurance',
  'taxes',
  'subscriptions',
  'savings',
  'school',
  'loans',
  'electronics',
  'telecom',
  'vehicleMaintenance',
  'other',
] as const satisfies readonly PaymentCategory[];
