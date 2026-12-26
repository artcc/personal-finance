import { describe, expect, it } from 'vitest';
import {
  accountListSchema,
  commitmentDefinitionSchema,
  paymentListSchema,
  sourceListSchema,
  sourceOrders,
} from '../src/shared/application/financial-input.js';
import { sourcePage } from '../src/shared/application/source-page.js';
import { paymentPage } from '../src/modules/commitments/application/payment-page.js';
import type { CommitmentRecord } from '../src/modules/commitments/application/commitments.port.js';
import { projectCommitment } from '../src/modules/commitments/domain/commitment.js';
import { money } from '../src/shared/domain/money.js';

const row = (id: string, name: string, startsOn: string, amount: string) => ({
  id,
  revision: { input: { name, startsOn } },
  amount,
});

describe('Payment frequencies and categories', () => {
  it('accepts other as an income kind and only as a category for payments', () => {
    expect(sourceListSchema.parse({ kind: 'other' }).kind).toBe('other');
    expect(paymentListSchema.safeParse({ kind: 'other' }).success).toBe(false);
    expect(paymentListSchema.parse({ category: 'other' }).category).toBe('other');
  });
  const legacy = {
    name: 'Annual cover',
    kind: 'fixed',
    frequency: 'annual',
    amount: money(12000n),
    startsOn: '2030-01-01',
    effectiveFromMonth: '2030-01',
    endsOn: null,
    dueDay: null,
    destination: { accountId: '00000000-0000-4000-8000-000000000001', spaceId: null },
    installments: [{ month: 1, day: 1, amount: money(12000n) }],
  } as const;
  const record = (id: string, value: unknown): CommitmentRecord => {
    const input = commitmentDefinitionSchema.parse(value);
    return {
      id,
      version: 1,
      managedKind: null,
      accountName: 'Household',
      spaceName: null,
      archivedFromMonth: null,
      latestEffectiveFromMonth: input.effectiveFromMonth,
      revision: { id, version: 1, input, createdAt: '2030-01-01T00:00:00Z' },
      projection: projectCommitment(input, '2030-01'),
    };
  };
  it('reads legacy data as Other without adding a field to the stored input', () => {
    const previous = record('a', legacy);
    const categorised = record('b', { ...legacy, category: 'insurance' });
    expect(previous.revision.input).toEqual(legacy);
    expect(previous.projection).toEqual(categorised.projection);
    expect(
      paymentPage([previous, categorised], paymentListSchema.parse({ category: 'other' })).items,
    ).toEqual([previous]);
    expect(commitmentDefinitionSchema.safeParse({ ...legacy, category: 'unknown' }).success).toBe(
      false,
    );
  });
  it('filters each new descriptive category independently of the financial kind', () => {
    const categories = ['school', 'loans', 'electronics', 'telecom', 'vehicleMaintenance'];
    const payments = categories.map((category) => record(category, { ...legacy, category }));
    for (const category of categories) {
      const page = paymentPage(payments, paymentListSchema.parse({ category, kind: 'fixed' }));
      expect(page.items.map(({ id }) => id)).toEqual([category]);
      expect(page.categoryBreakdown.categories).toHaveLength(categories.length);
      expect(page.totals.monthlyCharge).toEqual(money(1000n));
    }
  });
  it('filters before pagination and sorts annual payments by total even when inactive', () => {
    const monthly = record('a', {
      ...legacy,
      frequency: 'monthly',
      installments: [],
      category: 'insurance',
    });
    const smaller = record('b', { ...legacy, category: 'insurance' });
    const larger = record('c', {
      ...legacy,
      category: 'insurance',
      startsOn: '2030-02-01',
      amount: money(24000n),
      installments: [{ month: 3, day: 1, amount: money(24000n) }],
    });
    const page = paymentPage(
      [monthly, smaller, record('d', legacy), larger],
      paymentListSchema.parse({
        frequency: 'annual',
        category: 'insurance',
        order: 'amountDesc',
        pageSize: 1,
      }),
    );
    expect(larger.projection.monthlyCharge.minorUnits).toBe('0');
    expect(page).toEqual({
      items: [larger],
      total: 2,
      categoryBreakdown: {
        total: money(48000n),
        categories: [
          { category: 'insurance', amount: money(36000n), monthlyProvision: money(1000n) },
          { category: 'other', amount: money(12000n), monthlyProvision: money(1000n) },
        ],
      },
      totals: {
        annualAmount: money(36000n),
        monthlyProvision: money(1000n),
        monthlyPayments: money(0n),
        monthlyCharge: money(1000n),
      },
    });
    const all = paymentPage([monthly, smaller, larger], paymentListSchema.parse({ pageSize: 1 }));
    expect(all.totals).toEqual({
      annualAmount: money(36000n),
      monthlyProvision: money(1000n),
      monthlyPayments: money(12000n),
      monthlyCharge: money(13000n),
    });
    expect(all.categoryBreakdown).toEqual({
      total: money(13000n),
      categories: [
        { category: 'insurance', amount: money(13000n), monthlyProvision: money(1000n) },
      ],
    });
  });
  it('keeps the comparison when a category has no matches, without including other accounts, names or kinds', () => {
    const monthly = { ...legacy, name: 'Monthly bill', frequency: 'monthly', installments: [] };
    const records = [
      record('a', monthly),
      record('b', { ...monthly, category: 'utilities', amount: money(500n) }),
      record('c', {
        ...monthly,
        category: 'housing',
        destination: { accountId: '00000000-0000-4000-8000-000000000002', spaceId: null },
      }),
      record('d', { ...monthly, kind: 'subscription' }),
      record('e', { ...monthly, name: 'Different' }),
      record('f', { ...legacy, name: 'Annual bill' }),
    ];
    const result = paymentPage(
      records,
      paymentListSchema.parse({
        category: 'insurance',
        frequency: 'monthly',
        accountId: legacy.destination.accountId,
        q: 'BILL',
        kind: 'fixed',
        pageSize: 1,
      }),
    );
    expect(result.items).toEqual([]);
    expect(result.totals.monthlyCharge).toEqual(money(0n));
    expect(result.categoryBreakdown).toEqual({
      total: money(12500n),
      categories: [
        { category: 'other', amount: money(12000n), monthlyProvision: money(0n) },
        { category: 'utilities', amount: money(500n), monthlyProvision: money(0n) },
      ],
    });
  });
});
const rows = [
  row('a', 'Zero', '2030-01-01', '0'),
  row('b', 'Hill', '2028-01-01', '1000'),
  row('c', 'Hill', '2028-01-01', '1000'),
  row('d', 'Alpha', '2029-01-01', '-99'),
];

describe('Ordering financial lists', () => {
  const expected = {
    titleAsc: 'dbca',
    titleDesc: 'abcd',
    dateAsc: 'bcda',
    dateDesc: 'adbc',
    amountAsc: 'dabc',
    amountDesc: 'bcad',
  };
  it.each(sourceOrders)('applies %s to all matching rows before pagination', (order) => {
    const ids = [1, 2].flatMap((page) => {
      const result = sourcePage([...rows], { order, page, pageSize: 2 }, (r) => r.amount);
      expect(result.total).toBe(4);
      return result.items.map((r) => r.id);
    });
    expect(ids.join('')).toBe(expected[order]);
  });
  it('keeps the original source order when the caller omits sorting', () => {
    const result = sourcePage([...rows], { page: 2, pageSize: 2 }, (r) => r.amount);
    expect(result.items).toEqual(rows.slice(2));
  });
  it('only accepts title ordering for destinations', () => {
    for (const order of sourceOrders) {
      expect(accountListSchema.safeParse({ order }).success).toBe(order.startsWith('title'));
    }
  });
});
