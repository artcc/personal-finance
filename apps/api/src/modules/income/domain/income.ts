import type { Destination, EffectivePeriod } from '../../../shared/domain/calendar.js';
import { activeInMonth, validatePeriod } from '../../../shared/domain/calendar.js';
import {
  aggregateMoney,
  applyRate,
  cents,
  decimal,
  money,
  roundRatio,
} from '../../../shared/domain/money.js';
import type { Money } from '../../../shared/domain/money.js';
import { FinancialError } from '../../../shared/domain/financial-error.js';

export const incomeKinds = ['salary', 'professional', 'other'] as const;
export type IncomeKind = (typeof incomeKinds)[number];

export interface IncomeDefinition extends EffectivePeriod {
  name: string;
  destination: Destination;
  kind: IncomeKind;
  annualReceiptMonth?: number | undefined;
  netAmount?: Money | undefined;
  netSalary: Money | null;
  annualGrossSalary?: Money | undefined;
  maximumBonusRate?: string | undefined;
  base: Money | null;
  hourlyRate: string | null;
  hours: string | null;
  vatRate: string;
  withholdingRate: string;
  commissionRate: string;
}

export interface IncomeCalculation {
  base: Money;
  vat: Money;
  withholding: Money;
  commission: Money;
  expectedCash: Money;
  taxReserve: Money;
  spendableIncome: Money;
}

export function incomeTotals(records: readonly { calculation: IncomeCalculation }[]) {
  return {
    spendableIncome: aggregateMoney(
      records.reduce(
        (sum, { calculation }) => sum + BigInt(calculation.spendableIncome.minorUnits),
        0n,
      ),
    ),
  };
}

export function incomeActiveInMonth(input: IncomeDefinition, month: string): boolean {
  return (
    activeInMonth(input, month) &&
    (input.annualReceiptMonth === undefined || input.annualReceiptMonth === Number(month.slice(5)))
  );
}

export function salaryMaximum(annualGrossSalary: Money, maximumBonusRate = '0') {
  const fixed = cents(annualGrossSalary);
  const bonus = applyRate(fixed, maximumBonusRate);
  return { maximumBonus: money(bonus), maximumAnnualGross: money(fixed + bonus) };
}

export function calculateIncome(input: IncomeDefinition): IncomeCalculation {
  validatePeriod(input);
  if (!input.name.trim() || input.name.length > 120)
    throw new FinancialError('INVALID_FINANCIAL_INPUT');
  if (input.annualGrossSalary !== undefined || input.maximumBonusRate !== undefined) {
    if (input.kind !== 'salary' || !input.annualGrossSalary)
      throw new FinancialError('INVALID_FINANCIAL_INPUT');
    salaryMaximum(input.annualGrossSalary, input.maximumBonusRate);
  }
  if (input.kind !== 'other' && input.netAmount !== undefined)
    throw new FinancialError('INVALID_FINANCIAL_INPUT');
  if (input.kind === 'salary' || input.kind === 'other') {
    const amount = input.kind === 'salary' ? input.netSalary : input.netAmount;
    if (
      !amount ||
      (input.kind === 'other' && input.netSalary !== null) ||
      input.base !== null ||
      input.hourlyRate !== null ||
      input.hours !== null ||
      [input.vatRate, input.withholdingRate, input.commissionRate].some(
        (rate) => decimal(rate).numerator !== 0n,
      )
    )
      throw new FinancialError('INVALID_FINANCIAL_INPUT');
    const net = money(cents(amount));
    return {
      base: net,
      vat: money(0n),
      withholding: money(0n),
      commission: money(0n),
      expectedCash: net,
      taxReserve: money(0n),
      spendableIncome: net,
    };
  }
  if (input.kind !== 'professional' || input.netSalary !== null)
    throw new FinancialError('INVALID_FINANCIAL_INPUT');
  let base: bigint;
  if (input.base !== null) {
    if (input.hourlyRate !== null || input.hours !== null)
      throw new FinancialError('INVALID_FINANCIAL_INPUT');
    base = cents(input.base);
  } else {
    if (input.hourlyRate === null || input.hours === null)
      throw new FinancialError('INVALID_FINANCIAL_INPUT');
    const rate = decimal(input.hourlyRate);
    const hours = decimal(input.hours);
    base = roundRatio(
      rate.numerator * hours.numerator * 100n,
      rate.denominator * hours.denominator,
    );
  }
  const vat = applyRate(base, input.vatRate);
  const withholding = applyRate(base, input.withholdingRate);
  const commission = applyRate(base, input.commissionRate);
  const expectedCash = base + vat - withholding - commission;
  if (expectedCash < 0n) throw new FinancialError('INVALID_RECEIPT_AMOUNT');
  return {
    base: money(base),
    vat: money(vat),
    withholding: money(withholding),
    commission: money(commission),
    expectedCash: money(expectedCash),
    taxReserve: money(vat),
    spendableIncome: money(expectedCash - vat),
  };
}
