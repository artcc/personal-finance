import type { EffectivePeriod } from './calendar.js';

export function usedOnOrAfter(
  period: EffectivePeriod,
  fromMonth: string,
  nextRevisionMonth: string | undefined,
  archivedFromMonth: string | null,
  oneOffMonth: string | null,
): boolean {
  const start = [period.effectiveFromMonth, period.startsOn.slice(0, 7)].reduce(
    (latest, month) => (month > latest ? month : latest),
    fromMonth,
  );
  return (
    (!archivedFromMonth || start < archivedFromMonth) &&
    (!nextRevisionMonth || start < nextRevisionMonth) &&
    (!period.endsOn || start <= period.endsOn.slice(0, 7)) &&
    (!oneOffMonth || start <= oneOffMonth)
  );
}

export function boundedEndMonth(
  input: EffectivePeriod,
  archivedFromMonth: string | null,
  oneOffMonth: string | null = null,
): string | null {
  const bounds = [input.endsOn?.slice(0, 7) ?? null, oneOffMonth];
  if (archivedFromMonth) {
    const year = Number(archivedFromMonth.slice(0, 4));
    const month = Number(archivedFromMonth.slice(5));
    bounds.push(month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, '0')}`);
  }
  return bounds.filter((bound): bound is string => bound !== null).sort()[0] ?? null;
}
