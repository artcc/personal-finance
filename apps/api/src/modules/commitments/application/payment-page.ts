import { sourcePage } from '../../../shared/application/source-page.js';
import type { PaymentListInput } from '../../../shared/application/financial-input.js';
import type { CommitmentRecord } from './commitments.port.js';
import { aggregateMoney } from '../../../shared/domain/money.js';

export function paymentPage(records: CommitmentRecord[], input: PaymentListInput) {
  const search = input.q.toLowerCase();
  const matches = records.filter(({ revision }) => {
    const payment = revision.input;
    return (
      payment.name.toLowerCase().includes(search) &&
      (input.kind === 'all' || payment.kind === input.kind) &&
      (!input.frequency || payment.frequency === input.frequency) &&
      (!input.category || (payment.category ?? 'other') === input.category) &&
      (!input.accountId || payment.destination.accountId === input.accountId)
    );
  });
  let monthly = 0n;
  let annual = 0n;
  let provision = 0n;
  for (const { revision, projection } of matches) {
    if (revision.input.frequency === 'annual') {
      annual += BigInt(revision.input.amount.minorUnits);
      provision += BigInt(projection.monthlyCharge.minorUnits);
    } else {
      monthly += BigInt(projection.monthlyCharge.minorUnits);
    }
  }
  const page = sourcePage(matches, input, (record) =>
    input.frequency === 'annual'
      ? record.revision.input.amount.minorUnits
      : record.projection.monthlyCharge.minorUnits,
  );
  return {
    ...page,
    totals: {
      monthlyPayments: aggregateMoney(monthly),
      annualAmount: aggregateMoney(annual),
      monthlyProvision: aggregateMoney(provision),
      monthlyCharge: aggregateMoney(monthly + provision),
    },
  };
}
