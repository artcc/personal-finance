import { sourcePage } from '../../../shared/application/source-page.js';
import type { PaymentListInput } from '../../../shared/application/financial-input.js';
import type { CommitmentRecord } from './commitments.port.js';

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
  return sourcePage(matches, input, (record) =>
    input.frequency === 'annual'
      ? record.revision.input.amount.minorUnits
      : record.projection.monthlyCharge.minorUnits,
  );
}
