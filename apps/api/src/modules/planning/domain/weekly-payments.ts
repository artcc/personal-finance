import { aggregateMoney, cents } from '../../../shared/domain/money.js';
import type { ChargeLine } from './plan.js';

export function planningWeek(today: string) {
  const monday = new Date(`${today}T00:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const sunday = new Date(monday);
  sunday.setUTCDate(sunday.getUTCDate() + 6);
  return {
    today,
    start: monday.toISOString().slice(0, 10),
    end: sunday.toISOString().slice(0, 10),
  };
}

export function weeklyPayments(
  week: ReturnType<typeof planningWeek>,
  charges: readonly Pick<ChargeLine, 'name' | 'duePayments'>[],
) {
  const payments = charges
    .flatMap(({ name, duePayments }) =>
      duePayments
        .filter(
          ({ date, amount }) => date >= week.start && date <= week.end && amount.minorUnits !== '0',
        )
        .map((payment) => ({ ...payment, name })),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!payments.length) return null;
  const total = aggregateMoney(payments.reduce((sum, payment) => sum + cents(payment.amount), 0n));
  return { ...week, payments, total };
}
