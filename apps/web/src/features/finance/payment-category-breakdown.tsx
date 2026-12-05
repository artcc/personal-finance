import type { components } from '@personal-finance/api-client';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui/button';
import { formatMoney, formatMoneyShare } from './presentation';
import type { PaymentCategory, PaymentFrequency } from './payment-categories';

export function PaymentCategoryBreakdown({
  breakdown,
  frequency,
  selected,
  onSelect,
}: {
  breakdown: components['schemas']['PaymentCategoryBreakdownDto'] | undefined;
  frequency: PaymentFrequency | 'all';
  selected: PaymentCategory | '';
  onSelect: (category: PaymentCategory | '') => void;
}) {
  const { t, i18n } = useTranslation('sources');
  const [open, setOpen] = useState(false);
  const summary = useRef<HTMLElement>(null);
  if (!breakdown?.categories.length) return null;
  const collator = new Intl.Collator(i18n.language);
  const rows = breakdown.categories
    .map((row) => ({
      ...row,
      label: t(`categories.${row.category}`),
      cents: BigInt(row.amount.minorUnits),
    }))
    .sort((a, b) =>
      a.cents === b.cents ? collator.compare(a.label, b.label) : a.cents > b.cents ? -1 : 1,
    );
  const total = BigInt(breakdown.total.minorUnits);
  return (
    <details
      className="payment-breakdown"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary ref={summary}>{t('categoryBreakdown')}</summary>
      <p className="field-hint">
        {t('allCategories')} · {formatMoney(breakdown.total)}
      </p>
      <ul>
        {rows.map(({ category, label, amount, monthlyProvision, cents }) => (
          <li key={category}>
            <button
              type="button"
              aria-pressed={selected === category}
              onClick={() => onSelect(category)}
            >
              <span>
                {selected === category && <span aria-hidden="true">✓ </span>}
                {label}
              </span>
              <span className="breakdown-track" aria-hidden="true">
                {total > 0n && (
                  <span style={{ width: `${(Number(cents) / Number(total)) * 100}%` }} />
                )}
              </span>
              <strong>{formatMoney(amount)}</strong>
              <span className="breakdown-share">{formatMoneyShare(amount, breakdown.total)}</span>
              {frequency === 'annual' && (
                <small>{t('monthlyShare', { amount: formatMoney(monthlyProvision) })}</small>
              )}
            </button>
          </li>
        ))}
      </ul>
      {selected && (
        <Button
          variant="outline"
          onClick={() => {
            summary.current?.focus();
            onSelect('');
          }}
        >
          {t('showAllCategories')}
        </Button>
      )}
    </details>
  );
}
