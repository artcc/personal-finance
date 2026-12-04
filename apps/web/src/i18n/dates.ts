import { activeLanguage, datePreference, type DateOrder } from './preferences';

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
