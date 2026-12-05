import { daysInMonth, dueDate, validDate } from '../../../shared/domain/calendar.js';
import { cents, money, MAX_MINOR_UNITS, type Money } from '../../../shared/domain/money.js';
import type { CommitmentDefinition } from '../../commitments/domain/commitment.js';

export type MonthlySchedule = Pick<
  CommitmentDefinition,
  'startsOn' | 'endsOn' | 'dueDay' | 'amount'
>;

function monthNumber(date: string) {
  return Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7));
}

// With no payment day the first active day counts. With a day, count only due dates
// inside both boundaries (including month-end clamping).
function occurrences(start: string, end: string, day: number | null, annualMonth?: number) {
  if (start > end) return 0n;
  const first = start.slice(0, 7);
  const last = end.slice(0, 7);
  let low = monthNumber(first);
  let high = monthNumber(last);
  if (day !== null) {
    if (dueDate(first, day) < start) low++;
    if (dueDate(last, day) > end) high--;
  }
  if (annualMonth !== undefined) {
    low += (annualMonth - (low % 12) + 12) % 12;
    return BigInt(Math.max(0, Math.floor((high - low) / 12) + 1));
  }
  return BigInt(Math.max(0, high - low + 1));
}

export function openingEstimate(plan: MonthlySchedule, today: string): Money {
  const start = validDate(plan.startsOn);
  const end = plan.endsOn && validDate(plan.endsOn) < today ? plan.endsOn : today;
  return money(cents(plan.amount) * occurrences(start, end, plan.dueDay));
}

// Revisions arrive newest first, including version order within an effective month.
export function plannedContributions(
  revisions: CommitmentDefinition[],
  throughMonth: string,
  archivedFromMonth: string | null,
): Money | null {
  let until = `${throughMonth}-${daysInMonth(throughMonth)}`;
  let exclusiveMonth = archivedFromMonth;
  let total = 0n;
  for (const plan of revisions) {
    if (exclusiveMonth && exclusiveMonth <= plan.effectiveFromMonth) continue;
    if (exclusiveMonth && exclusiveMonth <= until.slice(0, 7)) {
      const month = Number(exclusiveMonth.slice(5));
      const year = Number(exclusiveMonth.slice(0, 4));
      const previous =
        month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, '0')}`;
      until = `${previous}-${daysInMonth(previous)}`;
    }
    exclusiveMonth = plan.effectiveFromMonth;
    if (plan.kind !== 'investment') continue;
    const start =
      plan.startsOn.slice(0, 7) < plan.effectiveFromMonth
        ? `${plan.effectiveFromMonth}-01`
        : plan.startsOn;
    const end = plan.endsOn && plan.endsOn < until ? plan.endsOn : until;
    if (plan.frequency === 'monthly') {
      total += cents(plan.amount) * occurrences(start, end, plan.dueDay);
    } else {
      for (const installment of plan.installments)
        total +=
          cents(installment.amount) * occurrences(start, end, installment.day, installment.month);
    }
  }
  return total > MAX_MINOR_UNITS ? null : money(total);
}
