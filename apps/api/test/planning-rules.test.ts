import { describe, expect, it } from 'vitest';
import { money } from '../src/shared/domain/money.js';
import { snapshotSchema } from '../src/modules/planning/application/planning.schemas.js';
import { planningWeek, weeklyPayments } from '../src/modules/planning/domain/weekly-payments.js';
import {
  assertClosable,
  calculatePlan,
  makeSnapshot,
  monthlyOverview,
  mergeSnapshot,
} from '../src/modules/planning/domain/plan.js';
import type { Allocation, PlanInputs, PlanSnapshot } from '../src/modules/planning/domain/plan.js';

const destination = {
  accountId: 'account',
  accountName: 'Main',
  spaceId: null,
  spaceName: null,
  institution: null,
  reference: null,
};
const source = {
  sourceId: 'source',
  sourceRevisionId: 'revision',
  sourceVersion: 1,
  name: 'Source',
  sourceInput: {},
  destination,
};
function inputs(): PlanInputs {
  return {
    fingerprint: 'a'.repeat(64),
    destinations: [destination],
    incomes: [
      {
        ...source,
        id: 'income',
        kind: 'salary',
        expectedCash: money(200000n),
        taxReserve: money(0n),
        base: money(200000n),
        vat: money(0n),
        withholding: money(0n),
        commission: money(0n),
      },
    ],
    charges: [
      {
        ...source,
        id: 'cost',
        sourceId: 'cost',
        kind: 'fixed',
        bucket: 'cost',
        amount: money(80000n),
        duePayments: [],
      },
      {
        ...source,
        id: 'provision',
        sourceId: 'provision',
        kind: 'fixed',
        bucket: 'provision',
        amount: money(10000n),
        duePayments: [{ date: '2026-10-20', amount: money(120000n) }],
      },
      {
        ...source,
        id: 'investment',
        sourceId: 'investment',
        kind: 'investment',
        bucket: 'investment',
        amount: money(20000n),
        duePayments: [],
      },
    ],
  };
}
function discretionary(
  id: string,
  purpose: 'everyday' | 'remaining',
  amount: bigint,
  remainder = false,
): Allocation {
  return { id, purpose, amount: money(amount), remainder, destination, sourceLineId: null };
}

describe('Monthly plan financial invariants', () => {
  it('preserves other income in a saved month without creating a tax transfer', () => {
    const account = { ...destination, accountId: '3114b7f5-e7b4-4a2d-b3c8-7b6fc11fa2bb' };
    const data = inputs();
    const netAmount = money(12537n);
    const snapshot = makeSnapshot('2026-10', {
      ...data,
      destinations: [account],
      charges: [],
      incomes: [
        {
          ...data.incomes[0]!,
          kind: 'other',
          sourceInput: { kind: 'other', netAmount },
          destination: account,
          base: netAmount,
          expectedCash: netAmount,
        },
      ],
    });
    const restored = snapshotSchema.parse(snapshot);
    expect(restored.incomes[0]?.sourceInput.netAmount).toEqual(netAmount);
    expect(calculatePlan(restored).summary.plannedAvailability).toEqual(netAmount);
    expect(monthlyOverview(restored).transfers).toEqual([]);
  });
  it('uses the entire Monday–Sunday week across a year boundary, including both endpoints', () => {
    const week = planningWeek('2027-01-01');
    expect(week).toEqual({ today: '2027-01-01', start: '2026-12-28', end: '2027-01-03' });
    for (const date of [week.start, week.end]) {
      expect(planningWeek(date)).toMatchObject({ start: week.start, end: week.end });
    }
    const entries = [
      { date: '2027-01-04', amount: money(2000n) },
      { date: week.end, amount: money(12000n) },
      { date: '2026-12-27', amount: money(1000n) },
      { date: week.start, amount: money(1n) },
      { date: week.end, amount: money(0n) },
    ];
    const calendar = weeklyPayments(week, [{ name: 'Instalment', duePayments: entries }]);
    expect(calendar?.payments.map((payment) => payment.date)).toEqual([week.start, week.end]);
    expect(calendar?.total).toEqual(money(12001n));
    expect(
      weeklyPayments(planningWeek('2027-02-01'), [{ name: 'Instalment', duePayments: entries }]),
    ).toBeNull();
  });
  it('groups fixed charges and provisions by destination without charging the annual bill twice', () => {
    const data = inputs();
    const result = monthlyOverview(data);
    expect(result.fixedExpenses).toEqual(money(90000n));
    expect(result.summary.plannedAvailability).toEqual(money(90000n));
    expect(result.groups[0]?.total).toEqual(money(110000n));
    expect(result.charges[1]?.duePayments[0]?.amount).toEqual(money(120000n));
  });
  it('combines charges and tax reserves by destination without repeating the account subtotal', () => {
    const data = inputs();
    const space = { ...destination, spaceId: 'space', spaceName: 'Bills' };
    data.charges = data.charges.map((line) => ({
      ...line,
      destination: line.bucket === 'investment' ? destination : space,
    }));
    data.incomes = data.incomes.map((line) => ({
      ...line,
      destination: space,
      taxReserve: money(201n),
    }));
    expect(monthlyOverview(data).transfers).toEqual([
      { destination: space, amount: money(90201n) },
      { destination, amount: money(20000n) },
    ]);
    expect(
      monthlyOverview({
        incomes: [],
        charges: data.charges.map((line) => ({ ...line, amount: money(0n) })),
      }).transfers,
    ).toEqual([]);
  });
  it('counts recorded spending once in the monthly total and available amount, including deficits', () => {
    const data = inputs();
    const original = monthlyOverview(data);
    for (const spent of [0n, 12345n, 90000n, 90001n, 9999999999999999n]) {
      const result = monthlyOverview(data, [], spent);
      expect(result.recordedExpenses.minorUnits).toBe(String(spent));
      expect(result.totalMonthlyExpenses.minorUnits).toBe(String(90000n + spent));
      expect(result.availableAfterExpenses.minorUnits).toBe(String(90000n - spent));
      expect(result.summary).toEqual(original.summary);
      expect(result.transfers).toEqual(original.transfers);
    }
  });
  it('keeps availability, everyday allocations, and unallocated cash distinct', () => {
    const snapshot = makeSnapshot('2026-10', inputs());
    snapshot.allocations.push(
      discretionary('daily', 'everyday', 60000n),
      discretionary('remainder', 'remaining', 0n, true),
    );
    const result = calculatePlan(snapshot);
    expect(result.summary.plannedAvailability.minorUnits).toBe('90000');
    expect(result.summary.everydayAllocation.minorUnits).toBe('60000');
    expect(result.summary.remainingAvailability.minorUnits).toBe('30000');
    expect(result.summary.unallocatedCash.minorUnits).toBe('0');
    expect(result.summary.planningCharges.minorUnits).toBe('110000');
    expect(result.allocations.find((row) => row.id === 'remainder')?.amount.minorUnits).toBe(
      '30000',
    );
    expect(() => assertClosable(snapshot, false)).not.toThrow();
  });
  it('does not double-charge due payments or account group totals', () => {
    const snapshot = makeSnapshot('2026-10', inputs());
    snapshot.allocations.push(discretionary('rest', 'remaining', 90000n));
    snapshot.allocations[0] = {
      ...snapshot.allocations[0]!,
      destination: { ...destination, spaceId: 'space', spaceName: 'Bills' },
    };
    const result = calculatePlan(snapshot);
    expect(result.groups[0]?.total.minorUnits).toBe('200000');
    expect(result.groups[0]?.directAmount.minorUnits).toBe('120000');
    expect(result.summary.plannedAvailability.minorUnits).toBe('90000');
  });
  it('reserves VAT from expected cash exactly once', () => {
    const input = inputs();
    const original = input.incomes[0];
    if (!original) throw new Error('Missing fixture');
    input.incomes = [{ ...original, expectedCash: money(96000n), taxReserve: money(21000n) }];
    input.charges = [];
    const snapshot = makeSnapshot('2026-10', input);
    snapshot.allocations.push(discretionary('rest', 'remaining', 0n, true));
    const result = calculatePlan(snapshot);
    expect(result.summary.spendableIncome.minorUnits).toBe('75000');
    expect(result.summary.plannedAvailability.minorUnits).toBe('75000');
    expect(result.summary.allocatedCash.minorUnits).toBe('96000');
  });
  it('requires reconciled cash and explicit acknowledgement of underfunding', () => {
    const input = inputs();
    const income = input.incomes[0];
    const cost = input.charges[0];
    if (!income || !cost) throw new Error('Missing fixture');
    input.incomes = [{ ...income, expectedCash: money(100000n) }];
    input.charges = [{ ...cost, amount: money(120000n) }];
    const snapshot = makeSnapshot('2026-10', input);
    expect(() => assertClosable(snapshot, true)).toThrow('ALLOCATION_MISMATCH');
    const funding = snapshot.allocations[0];
    if (!funding) throw new Error('Missing fixture');
    snapshot.allocations = [{ ...funding, amount: money(100000n) }];
    expect(calculatePlan(snapshot).summary.plannedAvailability.minorUnits).toBe('-20000');
    expect(() => assertClosable(snapshot, false)).toThrow('SHORTFALL_ACKNOWLEDGEMENT_REQUIRED');
    expect(() => assertClosable(snapshot, true)).not.toThrow();
  });
  it('preserves compatible overrides and requires explicit removal of orphaned ones', () => {
    const input = inputs();
    const snapshot = makeSnapshot('2026-10', input);
    snapshot.overrides = [
      {
        lineId: 'cost',
        sourceKind: 'charge:fixed:cost',
        amount: money(70000n),
        taxReserve: null,
        reason: 'Monthly exception',
      },
    ];
    const refreshed = mergeSnapshot(snapshot, input, [], false);
    expect(calculatePlan(refreshed).summary.monthlyCosts.minorUnits).toBe('70000');
    const removed = { ...input, charges: input.charges.filter((line) => line.id !== 'cost') };
    expect(() => mergeSnapshot(snapshot, removed, [], true)).toThrow('PLAN_REFRESH_CONFLICT');
    expect(mergeSnapshot(snapshot, removed, ['cost'], true).overrides).toHaveLength(0);
  });
  it('rejects duplicate residual destinations and invalid funding links', () => {
    const snapshot: PlanSnapshot = makeSnapshot('2026-10', inputs());
    snapshot.allocations = [
      discretionary('one', 'remaining', 0n, true),
      discretionary('two', 'remaining', 0n, true),
    ];
    expect(() => calculatePlan(snapshot)).toThrow('INVALID_PLAN_INPUT');
    snapshot.allocations = [
      { ...discretionary('bad', 'remaining', 0n), purpose: 'commitment', sourceLineId: 'missing' },
    ];
    expect(() => calculatePlan(snapshot)).toThrow('INVALID_PLAN_INPUT');
  });
});
