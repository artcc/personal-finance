import { AsyncLocalStorage } from 'node:async_hooks';

export const currencies = ['EUR', 'USD'] as const;
export type Currency = (typeof currencies)[number];

export function storedCurrency(value: string): Currency {
  if (value === 'EUR' || value === 'USD') return value;
  throw new Error('Unsupported stored currency');
}

// Each financial request operates in exactly one denomination, including projections
// reconstructed from integer cents. Never derive it from a caller's money object.
export const currencyScope = new AsyncLocalStorage<Currency>();
export function workspaceCurrency(): Currency {
  return currencyScope.getStore() ?? 'EUR';
}
