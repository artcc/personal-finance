import { useTranslation } from 'react-i18next';
import { sortByLabel } from '../../i18n/options';
import { formatMoney, type Money } from './presentation';

export function SectionTotals({
  metrics,
  note,
}: {
  metrics: { label: string; value: Money | null; hint?: string | undefined }[];
  note?: string | undefined;
}) {
  const { t, i18n } = useTranslation(['finance', 'assets']);
  return (
    <section aria-label={t('sectionTotals')}>
      <h2>{t('sectionTotals')}</h2>
      <div className="plan-metrics">
        {sortByLabel(metrics, i18n.language).map(({ label, value, hint }) => (
          <section key={label}>
            <h3>{label}</h3>
            <strong>{value === null ? t('assets:unknown') : formatMoney(value)}</strong>
            {hint && <p className="field-hint">{hint}</p>}
          </section>
        ))}
      </div>
      {note && <p className="field-hint">{note}</p>}
    </section>
  );
}
