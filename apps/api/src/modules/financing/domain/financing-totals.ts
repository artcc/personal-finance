import { aggregateMoney } from '../../../shared/domain/money.js';

export interface FinancingSums {
  charges: string;
  principal: string | null;
  principalCount: number;
  debt: string | null;
  debtCount: number;
}

export function financingTotals({
  charges,
  principal,
  principalCount,
  debt,
  debtCount,
}: FinancingSums) {
  return {
    monthlyCharge: aggregateMoney(BigInt(charges)),
    originalPrincipal: principal === null ? null : aggregateMoney(BigInt(principal)),
    reportedDebt: debt === null ? null : aggregateMoney(BigInt(debt)),
    principalCount,
    debtCount,
  };
}
