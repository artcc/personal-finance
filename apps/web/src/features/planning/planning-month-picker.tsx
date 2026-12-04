import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { monthLabel } from '../../i18n/dates';
import { Field, ResourceDialog } from '../finance/shared';
import { monthPattern } from '../finance/workspace-month';

export function PlanningMonthPicker({
  month,
  onChange,
}: {
  month: string;
  onChange: (month: string) => void;
}) {
  const { t, i18n } = useTranslation('planning');
  const [year, setYear] = useState<string | null>(null);
  const locale = i18n.resolvedLanguage;
  const period = monthLabel(month, locale);
  const label = period.charAt(0).toLocaleUpperCase(locale) + period.slice(1);
  const monthName = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });
  return (
    <>
      <Button
        variant="outline"
        aria-haspopup="dialog"
        aria-expanded={year !== null}
        aria-label={`${label} · ${t('changeMonth')}`}
        onClick={() => setYear(month.slice(0, 4))}
      >
        {label}
        <span aria-hidden="true">▾</span>
      </Button>
      {year !== null && (
        <ResourceDialog title={t('changeMonth')} onClose={() => setYear(null)}>
          <Field id="planning-year" label={t('year')}>
            <Input
              id="planning-year"
              type="number"
              inputMode="numeric"
              min={1900}
              max={9999}
              value={year}
              onChange={(event) => setYear(event.target.value)}
            />
          </Field>
          <div className="planning-month-grid">
            {Array.from({ length: 12 }, (_, index) => {
              const next = `${year}-${String(index + 1).padStart(2, '0')}`;
              return (
                <Button
                  key={index}
                  variant={next === month ? 'default' : 'outline'}
                  aria-current={next === month ? 'date' : undefined}
                  disabled={!monthPattern.test(next)}
                  onClick={() => {
                    setYear(null);
                    if (next !== month) onChange(next);
                  }}
                >
                  {monthName.format(Date.UTC(2000, index, 1))}
                </Button>
              );
            })}
          </div>
        </ResourceDialog>
      )}
    </>
  );
}
