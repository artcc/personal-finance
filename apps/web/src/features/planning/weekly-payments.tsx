import type { components } from '@personal-finance/api-client';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../components/ui/icon';
import { formatCalendarDate } from '../../i18n/dates';
import { datePreference } from '../../i18n/preferences';
import { formatMoney } from '../finance/presentation';

export function WeeklyPayments({ week }: { week: components['schemas']['WeeklyPaymentsDto'] }) {
  const { t, i18n } = useTranslation('planning');
  const locale = i18n.resolvedLanguage;
  const automatic = datePreference() === 'auto';
  const dates = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  const weekdays = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  const dateLabel = (date: string) =>
    automatic ? weekdays.format(new Date(date)) : formatCalendarDate(date, locale);
  const range = automatic
    ? dates.formatRange(new Date(week.start), new Date(week.end))
    : `${formatCalendarDate(week.start, locale)} – ${formatCalendarDate(week.end, locale)}`;
  const next = week.payments.find((payment) => payment.date >= week.today);
  return (
    <details className="weekly-payments">
      <summary>
        <Icon name="commitments" />
        <span className="weekly-title">
          <strong>{t('weeklyPayments')}</strong> · {range}
        </span>
        <span className="weekly-total">
          {t('paymentCount', { count: week.payments.length })} ·{' '}
          <strong>{formatMoney(week.total)}</strong>
        </span>
        {next && (
          <span className="weekly-next">
            {next.date === week.today ? t('today') : dateLabel(next.date)} · {next.name} ·{' '}
            {formatMoney(next.amount)}
          </span>
        )}
      </summary>
      <ul>
        {week.payments.map((payment, index) => (
          <li key={`${payment.date}-${index}`}>
            <time dateTime={payment.date}>
              {payment.date === week.today && `${t('today')} · `}
              {dateLabel(payment.date)}
            </time>
            <span>{payment.name}</span>
            <strong>{formatMoney(payment.amount)}</strong>
          </li>
        ))}
      </ul>
    </details>
  );
}
