import { describe, expect, it } from 'vitest';
import { money } from '../src/shared/domain/money.js';
import {
  summarizeMovements,
  investmentTotals,
  validateMovement,
} from '../src/modules/investments/domain/movements.js';
import type { Movement } from '../src/modules/investments/domain/movements.js';
import {
  openingEstimate,
  plannedContributions,
} from '../src/modules/investments/domain/contribution-schedule.js';
import type { CommitmentDefinition } from '../src/modules/commitments/domain/commitment.js';

it('keeps scheduled contributions separate from known cash and flags an unknown opening', () => {
  const totals = investmentTotals(
    [money(1250n)],
    [
      { kind: 'opening', amount: 0n, unknown: true },
      { kind: 'buy', amount: 503n, unknown: false },
      { kind: 'contribution', amount: 100n, unknown: false },
      { kind: 'sell', amount: 400n, unknown: false },
      { kind: 'withdrawal', amount: 350n, unknown: false },
    ],
  );
  expect(totals).toEqual({
    monthlyCharge: money(1250n),
    moneyIn: money(603n),
    moneyOut: money(750n),
    netCashFlow: money(-147n),
    openingCapitalUnknown: true,
  });
});

describe('Scheduled investment contributions', () => {
  const plan: CommitmentDefinition = {
    name: 'Monthly contribution',
    kind: 'investment',
    frequency: 'monthly',
    amount: money(1234n),
    startsOn: '2024-01-20',
    endsOn: null,
    effectiveFromMonth: '2024-01',
    dueDay: 31,
    destination: { accountId: 'account', spaceId: null },
    installments: [],
  };
  it('only suggests instalments due by today, clamping the due day in short months', () => {
    expect(openingEstimate(plan, '2024-02-28')).toEqual(money(1234n));
    expect(openingEstimate(plan, '2024-02-29')).toEqual(money(2468n));
    expect(openingEstimate({ ...plan, endsOn: '2024-02-27' }, '2024-03-31')).toEqual(money(1234n));
    expect(openingEstimate({ ...plan, dueDay: 10 }, '2024-02-09')).toEqual(money(0n));
    expect(openingEstimate({ ...plan, dueDay: null }, '2024-02-01')).toEqual(money(2468n));
    expect(openingEstimate(plan, '2023-12-31')).toEqual(money(0n));
  });
  it('uses the effective revision for each month and stops before archive', () => {
    const revisions = [
      { ...plan, effectiveFromMonth: '2024-06', amount: money(500n) },
      { ...plan, effectiveFromMonth: '2024-02', amount: money(2000n) },
      { ...plan, effectiveFromMonth: '2024-02', amount: money(1000n) },
      plan,
    ];
    expect(plannedContributions(revisions, '2024-01', null)).toEqual(money(1234n));
    expect(plannedContributions(revisions, '2024-08', '2024-04')).toEqual(money(5234n));
    expect(plannedContributions(revisions, '2023-12', null)).toEqual(money(0n));
  });
  it('counts annual instalments on their due dates including December across year boundaries', () => {
    const annual: CommitmentDefinition = {
      ...plan,
      frequency: 'annual',
      dueDay: null,
      installments: [{ month: 12, day: 31, amount: money(1234n) }],
    };
    expect(plannedContributions([annual], '2026-01', null)).toEqual(money(2468n));
    expect(plannedContributions([{ ...annual, endsOn: '2025-12-30' }], '2026-01', null)).toEqual(
      money(1234n),
    );
  });
  it('keeps records readable when a projection exceeds the supported money range', () => {
    expect(
      plannedContributions([{ ...plan, amount: money(999999999999999n) }], '2024-02', null),
    ).toBeNull();
  });
});

function entry(
  id: string,
  kind: Movement['kind'],
  quantity: string | null,
  amount: bigint | null,
  sequence: number,
): Movement {
  return {
    id,
    kind,
    quantity,
    amount: amount === null ? null : money(amount),
    date: '2026-01-02',
    sequence,
    orderSequence: kind === 'opening' ? 0 : sequence,
    note: null,
    replacesId: null,
    voidedAt: null,
    voidReason: null,
  };
}
describe('Investment movements without cost-basis accounting', () => {
  it('weights active purchases by quantity even after selling the entire position', () => {
    const result = summarizeMovements('units', [
      entry('opening', 'opening', '1', 100n, 0),
      { ...entry('old', 'buy', '0.1', 40000n, 1), voidedAt: '2026-01-03T00:00:00Z' },
      { ...entry('replacement', 'buy', '0.01', 60000n, 3), replacesId: 'old', orderSequence: 1 },
      entry('second', 'buy', '0.02', 90000n, 2),
      entry('sale', 'sell', '1.03', 3500000n, 4),
    ]);
    expect(result.units).toBe('0');
    expect(result.averagePurchasePrice).toBe('50000');
  });
  it('keeps the same rounded unit price when purchases at that price are repeated', () => {
    const buys = Array.from({ length: 4 }, (_, i) => entry(String(i), 'buy', '300', 1n, i + 1));
    expect(summarizeMovements('units', buys.slice(0, 1)).averagePurchasePrice).toBe('0.00003333');
    expect(summarizeMovements('units', buys).averagePurchasePrice).toBe('0.00003333');
  });
  it('distinguishes no purchases from zero-cost and sub-cent purchases', () => {
    expect(summarizeMovements('units', []).averagePurchasePrice).toBeNull();
    const price = (quantity: string, cost: bigint) =>
      summarizeMovements('units', [entry('buy', 'buy', quantity, cost, 1)]).averagePurchasePrice;
    expect(price('3', 0n)).toBe('0');
    expect(price('3', 2n)).toBe('0.00666667');
    expect(price('10000000000', 1n)).toBe('0.000000000001');
  });
  it('preserves eight-place unit precision and reports cash flows rather than profit', () => {
    const result = summarizeMovements('units', [
      entry('buy', 'buy', '1.00000001', 10000n, 1),
      entry('sell', 'sell', '0.50000001', 7000n, 2),
    ]);
    expect(result.units).toBe('0.5');
    expect(result.moneyIn.minorUnits).toBe('10000');
    expect(result.moneyOut.minorUnits).toBe('7000');
    expect(result.netCashFlow.minorUnits).toBe('3000');
    expect(result).not.toHaveProperty('profit');
    expect(result).not.toHaveProperty('costBasis');
  });
  it('rejects sales without sufficient units at their date', () => {
    expect(() =>
      summarizeMovements('units', [
        entry('sell', 'sell', '1', 100n, 1),
        entry('buy', 'buy', '1', 100n, 2),
      ]),
    ).toThrow('INSUFFICIENT_UNITS');
  });
  it('keeps corrected same-day purchases in their original chronological position', () => {
    const previous = {
      ...entry('old', 'buy', '2', 20000n, 1),
      voidedAt: '2026-01-03T00:00:00Z',
      voidReason: 'Correction',
    };
    const corrected = {
      ...entry('new', 'buy', '3', 30000n, 3),
      orderSequence: 1,
      replacesId: 'old',
    };
    expect(
      summarizeMovements('units', [previous, entry('sale', 'sell', '1', 15000n, 2), corrected])
        .units,
    ).toBe('2');
  });
  it('keeps unknown opening capital explicit', () => {
    const result = summarizeMovements('units', [
      entry('opening', 'opening', '1', null, 2),
      entry('purchase', 'buy', '0.25', 1000n, 3),
    ]);
    expect(result.units).toBe('1.25');
    expect(result.openingCapitalUnknown).toBe(true);
    expect(result.moneyIn.minorUnits).toBe('1000');
  });
  it('does not reinterpret contributions as units or future plans as actual movements', () => {
    const contribution = entry('cash', 'contribution', null, 10000n, 1);
    expect(summarizeMovements('contributions', [contribution]).units).toBeNull();
    expect(() => validateMovement('units', contribution, '2026-01-02')).toThrow(
      'INVALID_INVESTMENT_INPUT',
    );
    expect(() =>
      validateMovement('contributions', { ...contribution, date: '2026-01-03' }, '2026-01-02'),
    ).toThrow('FUTURE_RECORD_DATE');
  });
  it('rejects duplicate or late openings', () => {
    expect(() =>
      summarizeMovements('units', [
        entry('one', 'opening', '1', null, 1),
        entry('two', 'opening', '1', null, 2),
      ]),
    ).toThrow('INVALID_OPENING_RECORD');
    expect(() =>
      summarizeMovements('units', [
        entry('buy', 'buy', '1', 100n, 1),
        { ...entry('opening', 'opening', '1', null, 2), date: '2026-01-03' },
      ]),
    ).toThrow('INVALID_OPENING_RECORD');
  });
});
