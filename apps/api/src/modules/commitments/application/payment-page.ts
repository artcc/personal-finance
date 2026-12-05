import { sourcePage } from '../../../shared/application/source-page.js';
import type { PaymentListInput } from '../../../shared/application/financial-input.js';
import type { CommitmentRecord } from './commitments.port.js';
import { aggregateMoney } from '../../../shared/domain/money.js';
import type { PaymentCategory } from '../domain/commitment.js';

export function paymentPage(records: CommitmentRecord[], input: PaymentListInput) {
  const search = input.q.toLowerCase();
  const matches: CommitmentRecord[] = [];
  const groups = new Map<PaymentCategory, { amount: bigint; provision: bigint }>();
  let breakdownTotal = 0n;
  let monthly = 0n;
  let annual = 0n;
  let provision = 0n;
  for (const record of records) {
    const payment = record.revision.input;
    if (
      !payment.name.toLowerCase().includes(search) ||
      (input.kind !== 'all' && payment.kind !== input.kind) ||
      (input.frequency && payment.frequency !== input.frequency) ||
      (input.accountId && payment.destination.accountId !== input.accountId)
    )
      continue;

    const category = payment.category ?? 'other';
    const charge = BigInt(record.projection.monthlyCharge.minorUnits);
    const isAnnual = payment.frequency === 'annual';
    const annualAmount = isAnnual ? BigInt(payment.amount.minorUnits) : 0n;
    const amount = input.frequency === 'annual' ? annualAmount : charge;
    const group = groups.get(category) ?? { amount: 0n, provision: 0n };
    group.amount += amount;
    if (isAnnual) group.provision += charge;
    groups.set(category, group);
    breakdownTotal += amount;

    if (input.category && category !== input.category) continue;
    matches.push(record);
    if (isAnnual) {
      annual += annualAmount;
      provision += charge;
    } else {
      monthly += charge;
    }
  }
  const page = sourcePage(matches, input, (record) =>
    input.frequency === 'annual'
      ? record.revision.input.amount.minorUnits
      : record.projection.monthlyCharge.minorUnits,
  );
  return {
    ...page,
    categoryBreakdown: {
      total: aggregateMoney(breakdownTotal),
      categories: Array.from(groups, ([category, group]) => ({
        category,
        amount: aggregateMoney(group.amount),
        monthlyProvision: aggregateMoney(group.provision),
      })),
    },
    totals: {
      monthlyPayments: aggregateMoney(monthly),
      annualAmount: aggregateMoney(annual),
      monthlyProvision: aggregateMoney(provision),
      monthlyCharge: aggregateMoney(monthly + provision),
    },
  };
}
