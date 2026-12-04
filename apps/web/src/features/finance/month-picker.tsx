import { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { monthLabel } from '../../i18n/dates';
import { Field, ResourceDialog } from './shared';
import { monthPattern } from './workspace-month';

export function MonthPicker({
  id,
  fieldLabel,
  error,
  disabled = false,
  allowCurrentMonth = false,
  month,
  onChange,
}: {
  id?: string;
  fieldLabel?: string;
  error?: string | undefined;
  disabled?: boolean;
  allowCurrentMonth?: boolean;
  month: string;
  onChange: (month: string) => void;
}) {
  const { t, i18n } = useTranslation('planning');
  const [year, setYear] = useState<string | null>(null);
  const yearId = useId();
  const buttonId = id ?? `${yearId}-month`;
  const locale = i18n.resolvedLanguage;
  const period = month ? monthLabel(month, locale) : t('changeMonth');
  const label = period.charAt(0).toLocaleUpperCase(locale) + period.slice(1);
  const monthName = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });
  const button = (
    <Button
      id={buttonId}
      variant="outline"
      disabled={disabled}
      aria-haspopup="dialog"
      aria-expanded={year !== null}
      aria-label={fieldLabel ? `${fieldLabel}: ${label}` : `${label} · ${t('changeMonth')}`}
      onClick={() => setYear(month.slice(0, 4))}
    >
      {label}
      <span aria-hidden="true">▾</span>
    </Button>
  );
  return (
    <>
      {fieldLabel ? (
        <Field id={buttonId} label={fieldLabel} error={error}>
          {button}
        </Field>
      ) : (
        button
      )}
      {year !== null &&
        createPortal(
          <ResourceDialog title={t('changeMonth')} onClose={() => setYear(null)}>
            <Field id={yearId} label={t('year')}>
              <Input
                id={yearId}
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
            {allowCurrentMonth && (
              <div className="dialog-actions">
                <Button
                  variant="outline"
                  onClick={() => {
                    setYear(null);
                    onChange('');
                  }}
                >
                  {t('currentMonth')}
                </Button>
              </div>
            )}
          </ResourceDialog>,
          document.body,
        )}
    </>
  );
}
