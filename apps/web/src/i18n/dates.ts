import { activeLanguage, datePreference, type DateOrder } from './preferences';

export function monthOptions(locale: string = activeLanguage()) {
  const formatter = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });
  return Array.from({ length: 12 }, (_, index) => ({
    value: index + 1,
    label: formatter.format(Date.UTC(2000, index, 1)),
  }));
}

export function monthLabel(month: string, locale: string = activeLanguage()): string {
  return new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${month}-01T00:00:00Z`));
}

export function lastDayOfMonth(month: string) {
  const lastDay = new Date(
    Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0),
  ).getUTCDate();
  return `${month}-${lastDay}`;
}

// Show the calendar occurrence in the preview year. The API decides whether payment is due.
export function installmentCalendarDate(year: string, month = '', day = '') {
  if (!/^(19\d{2}|[2-9]\d{3})$/.test(year) || !/^\d{1,2}$/.test(month) || !/^\d{1,2}$/.test(day))
    return null;
  const m = Number(month);
  const d = Number(day);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const period = `${year}-${month.padStart(2, '0')}`;
  const date = `${period}-${day.padStart(2, '0')}`;
  const lastDay = lastDayOfMonth(period);
  return date > lastDay ? lastDay : date;
}

export function formatCalendarDate(
  value: string,
  locale: string = activeLanguage(),
  order: DateOrder = datePreference(),
) {
  if (order === 'auto') {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(
      new Date(`${value}T00:00:00Z`),
    );
  }
  if (order === 'ymd') return value;
  const [year, month, day] = value.split('-');
  return order === 'dmy' ? `${day}/${month}/${year}` : `${month}/${day}/${year}`;
}

export function formatTimestamp(value: string, withTime = false) {
  const instant = new Date(value);
  const locale = activeLanguage();
  if (datePreference() === 'auto') {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      ...(withTime && { timeStyle: 'short' }),
    }).format(instant);
  }
  const year = String(instant.getFullYear()).padStart(4, '0');
  const month = String(instant.getMonth() + 1).padStart(2, '0');
  const day = String(instant.getDate()).padStart(2, '0');
  const date = formatCalendarDate(`${year}-${month}-${day}`, locale);
  if (!withTime) return date;
  return `${date} ${new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(instant)}`;
}
