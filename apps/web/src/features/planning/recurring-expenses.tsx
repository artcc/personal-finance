import { useState } from 'react';
import type { components } from '@personal-finance/api-client';
import { useTranslation } from 'react-i18next';
import { ConnectionError, LoadingState } from '../../components/ui/feedback';
import { formatCalendarDate } from '../../i18n/dates';
import { sortByLabel } from '../../i18n/options';
import { useMonthlyExpenses } from '../expenses/use-monthly-expenses';
import { formatMoney, type Money } from '../finance/presentation';
import { Pagination } from '../finance/shared';

export function RecurringExpenses({
  userId,
  month,
  total,
  categories,
}: {
  userId: string;
  month: string;
  total: Money;
  categories: components['schemas']['MonthOverviewDto']['recordedExpenseCategories'];
}) {
  const { t, i18n } = useTranslation(['planning', 'expenses']);
  const [expanded, setExpanded] = useState(false);
  const preview = sortByLabel(
    categories.map((category) => ({ category, label: t(`expenses:categories.${category}`) })),
    i18n.language,
  ).slice(0, 2);
  const labels = preview.map(({ label }) =>
    i18n.language === 'es-ES' ? label.toLocaleLowerCase(i18n.language) : label,
  );
  if (categories.length > preview.length) {
    const includesOther = preview.some(({ category }) => category === 'other');
    labels.push(t(includesOther ? 'moreExpenseCategories' : 'otherExpensesInList'));
  }
  const categoryList = new Intl.ListFormat(i18n.language).format(labels);
  return (
    <section className="planning-panel" aria-labelledby="recurring-expenses-title">
      <h2 id="recurring-expenses-title">{t('recordedExpensesForMonth')}</h2>
      <ul className="planned-amount-list transfer-list">
        <li>
          <details onToggle={(event) => setExpanded(event.currentTarget.open)}>
            <summary>
              <span>{t('expensesByCategory', { categories: categoryList })}</span>
              <strong>{formatMoney(total)}</strong>
            </summary>
            {expanded && <ExpenseLines userId={userId} month={month} />}
          </details>
        </li>
      </ul>
    </section>
  );
}

function ExpenseLines({ userId, month }: { userId: string; month: string }) {
  const { t } = useTranslation('expenses');
  const [page, setPage] = useState(1);
  const rows = useMonthlyExpenses(userId, month, page);
  if (rows.isError) return <ConnectionError inline retry={() => void rows.refetch()} />;
  if (!rows.data) return <LoadingState />;
  const { items, pageSize, total } = rows.data;
  return (
    <>
      <dl className="transfer-lines">
        {items.map((row) => (
          <div key={row.id}>
            <dt>
              <span>{row.name}</span>
              <small>
                {t(`categories.${row.category}`)}
                {row.date && (
                  <>
                    {' · '}
                    <time dateTime={row.date}>{formatCalendarDate(row.date)}</time>
                  </>
                )}
              </small>
            </dt>
            <dd>{formatMoney(row.amount)}</dd>
          </div>
        ))}
      </dl>
      {(page > 1 || total > pageSize) && (
        <Pagination page={page} pageSize={pageSize} total={total} onChange={setPage} />
      )}
    </>
  );
}
