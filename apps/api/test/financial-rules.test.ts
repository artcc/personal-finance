import { describe, expect, it } from 'vitest';
import {
  calculateIncome,
  incomeActiveInMonth,
  incomeTotals,
  salaryMaximum,
} from '../src/modules/income/domain/income.js';
import type { IncomeDefinition } from '../src/modules/income/domain/income.js';
import { projectCommitment } from '../src/modules/commitments/domain/commitment.js';
import type { CommitmentDefinition } from '../src/modules/commitments/domain/commitment.js';
import { activeInMonth, dueDate } from '../src/shared/domain/calendar.js';
import { money, roundRatio } from '../src/shared/domain/money.js';
import { financingTotals } from '../src/modules/financing/domain/financing-totals.js';

it('preserves exact financing sums above the safe integer range and distinguishes zero from unknown', () => {
  const sums = {
    charges: '9007199254740993',
    principal: null,
    principalCount: 0,
    debt: '0',
    debtCount: 1,
  };
  expect(financingTotals(sums)).toEqual({
    monthlyCharge: { currency: 'EUR', minorUnits: '9007199254740993' },
    originalPrincipal: null,
    reportedDebt: money(0n),
    principalCount: 0,
    debtCount: 1,
  });
});

const period = {
  name: 'Example',
  effectiveFromMonth: '2026-01',
  startsOn: '2026-01-01',
  endsOn: null,
  destination: { accountId: 'example-account', spaceId: null },
};
const professional: IncomeDefinition = {
  ...period,
  kind: 'professional',
  netSalary: null,
  base: money(100000n),
  hourlyRate: null,
  hours: null,
  vatRate: '0.21',
  withholdingRate: '0.15',
  commissionRate: '0.10',
};
const annual: CommitmentDefinition = {
  ...period,
  kind: 'fixed',
  frequency: 'annual',
  amount: money(10000n),
  dueDay: null,
  installments: [{ month: 11, day: 20, amount: money(10000n) }],
};

describe('Approved financial calculation policies', () => {
  it('sums rounded spendable income without discarding negative amounts', () => {
    const calculation = calculateIncome({
      ...professional,
      base: money(5n),
      vatRate: '0.5',
      withholdingRate: '1',
      commissionRate: '0.5',
    });
    expect(incomeTotals([{ calculation }, { calculation }])).toEqual({
      spendableIncome: money(-6n),
    });
  });
  it('includes an annual receipt only in its configured month within its effective period', () => {
    const income = { ...professional, annualReceiptMonth: 6, endsOn: '2027-05-01' };
    expect(incomeActiveInMonth(income, '2026-06')).toBe(true);
    expect(incomeActiveInMonth(income, '2026-07')).toBe(false);
    expect(incomeActiveInMonth(income, '2027-06')).toBe(false);
  });
  it('separates expected cash, the VAT reserve, and spendable income', () => {
    const result = calculateIncome(professional);
    expect(result.expectedCash.minorUnits).toBe('96000');
    expect(result.taxReserve.minorUnits).toBe('21000');
    expect(result.spendableIncome.minorUnits).toBe('75000');
    expect(result.withholding.minorUnits).toBe('15000');
    expect(result.commission.minorUnits).toBe('10000');
  });
  it('rounds each exact half-cent component away from zero', () => {
    const result = calculateIncome({
      ...professional,
      base: money(5n),
      vatRate: '0.1',
      withholdingRate: '0',
      commissionRate: '0',
    });
    expect(result.vat.minorUnits).toBe('1');
    expect(result.expectedCash.minorUnits).toBe('6');
    expect(roundRatio(-5n, 10n)).toBe(-1n);
  });
  it('calculates hourly income without floating-point intermediates', () => {
    const result = calculateIncome({
      ...professional,
      base: null,
      hourlyRate: '20.005',
      hours: '8.25',
    });
    expect(result.base.minorUnits).toBe('16504');
    expect(result.vat.minorUnits).toBe('3466');
    expect(result.expectedCash.minorUnits).toBe('15844');
    expect(result.spendableIncome.minorUnits).toBe('12378');
  });
  it('counts other income in full and rejects mixed income definitions', () => {
    const netAmount = money(12345n);
    const other: IncomeDefinition = {
      ...professional,
      kind: 'other',
      netAmount,
      base: null,
      vatRate: '0',
      withholdingRate: '0',
      commissionRate: '0',
    };
    expect(calculateIncome(other)).toEqual({
      base: netAmount,
      expectedCash: netAmount,
      spendableIncome: netAmount,
      taxReserve: money(0n),
      vat: money(0n),
      withholding: money(0n),
      commission: money(0n),
    });
    for (const invalid of [
      { netAmount: undefined },
      { netAmount: money(-1n) },
      { netSalary: netAmount },
      { annualGrossSalary: netAmount },
      { maximumBonusRate: '0' },
      { base: netAmount },
      { hourlyRate: '10', hours: '2' },
      { vatRate: '0.21' },
      { withholdingRate: '0.15' },
      { commissionRate: '0.01' },
    ])
      expect(() => calculateIncome({ ...other, ...invalid })).toThrow();
    expect(() => calculateIncome({ ...professional, netAmount })).toThrow();
    expect(() => calculateIncome({ ...other, kind: 'salary', netSalary: netAmount })).toThrow();
  });
  it('uses an explicit net salary without gross-pay inference', () => {
    const salary: IncomeDefinition = {
      ...professional,
      kind: 'salary',
      netSalary: money(316000n),
      base: null,
      vatRate: '0',
      withholdingRate: '0',
      commissionRate: '0',
    };
    const fixed = money(4000000n);
    const result = calculateIncome({
      ...salary,
      annualGrossSalary: fixed,
      maximumBonusRate: '0.1',
    });
    expect(result).toEqual(calculateIncome(salary));
    expect(result.expectedCash.minorUnits).toBe('316000');
    expect(result.taxReserve.minorUnits).toBe('0');
    expect(result.spendableIncome.minorUnits).toBe('316000');
    expect(() => calculateIncome({ ...salary, maximumBonusRate: '0.1' })).toThrow();
    expect(() => calculateIncome({ ...professional, annualGrossSalary: fixed })).toThrow();
  });
  it('keeps the fixed gross separate and rounds the maximum bonus to cents', () => {
    const fixed = money(4000005n);
    expect(salaryMaximum(fixed, '0.10')).toEqual({
      maximumBonus: money(400001n),
      maximumAnnualGross: money(4400006n),
    });
    expect(salaryMaximum(fixed)).toEqual({ maximumBonus: money(0n), maximumAnnualGross: fixed });
    expect(() => salaryMaximum(fixed, '1.001')).toThrow();
  });
  it('preserves every cent across the full annual provision cycle', () => {
    const shares = Array.from(
      { length: 12 },
      (_, index) =>
        projectCommitment(annual, `2026-${String(index + 1).padStart(2, '0')}`).monthlyCharge
          .minorUnits,
    );
    expect(shares.slice(0, 4)).toEqual(['834', '834', '834', '834']);
    expect(shares.slice(4)).toEqual(Array(8).fill('833'));
    expect(shares.reduce((sum, amount) => sum + BigInt(amount), 0n)).toBe(10000n);
  });
  it('does not catch up previous months or deduct a due payment twice', () => {
    const input = {
      ...annual,
      amount: money(12000n),
      startsOn: '2026-10-15',
      installments: [{ month: 11, day: 20, amount: money(12000n) }],
    };
    expect(projectCommitment(input, '2026-09').monthlyCharge.minorUnits).toBe('0');
    expect(projectCommitment(input, '2026-10').monthlyCharge.minorUnits).toBe('1000');
    const november = projectCommitment(input, '2026-11');
    expect(november.monthlyCharge.minorUnits).toBe('1000');
    expect(november.duePayments).toEqual([{ date: '2026-11-20', amount: money(12000n) }]);
  });
  it('requires installment totals to match the annual obligation', () => {
    expect(() =>
      projectCommitment(
        { ...annual, installments: [{ month: 11, day: 20, amount: money(9000n) }] },
        '2026-11',
      ),
    ).toThrow('INSTALLMENT_TOTAL_MISMATCH');
  });
  it('handles inclusive validity and real calendar boundaries', () => {
    expect(
      activeInMonth({ ...period, startsOn: '2026-02-28', endsOn: '2026-02-28' }, '2026-02'),
    ).toBe(true);
    expect(dueDate('2026-02', 31)).toBe('2026-02-28');
    expect(dueDate('2028-02', 31)).toBe('2028-02-29');
    expect(() => activeInMonth({ ...period, startsOn: '2026-02-29' }, '2026-02')).toThrow(
      'INVALID_EFFECTIVE_PERIOD',
    );
  });
  it('rejects excess precision and conflicting income bases', () => {
    expect(() => calculateIncome({ ...professional, vatRate: '0.123456789' })).toThrow(
      'INVALID_DECIMAL',
    );
    expect(() => calculateIncome({ ...professional, hourlyRate: '10', hours: '2' })).toThrow(
      'INVALID_FINANCIAL_INPUT',
    );
  });
});
