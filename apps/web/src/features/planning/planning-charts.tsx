import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '../../lib/api';
import { requireData } from '../../lib/api-error';
import { formatMoney, formatMoneyShare } from '../finance/presentation';
import type { Money } from '../finance/presentation';
import { monthLabel } from '../../i18n/dates';
import { sortByLabel } from '../../i18n/options';
import { Button } from '../../components/ui/button';
import { LoadingState } from '../../components/ui/feedback';
import type { MonthlyPlan, PlanTrend } from './planning-api';

// Geometry only: exact API amounts remain the labels and the financial source of truth.
function ratio(amount: bigint, total: bigint, scale = 1000): number {
  return total > 0n ? Number((amount * BigInt(scale)) / total) : 0;
}
function ordinal(month: string): number {
  return Number(month.slice(0, 4)) * 12 + Number(month.slice(5));
}

export function PlanningCharts({ plan, userId }: { plan: MonthlyPlan; userId: string }) {
  const { t } = useTranslation('planning');
  const trend = useQuery({
    queryKey: ['plan-trend', userId, plan.month],
    queryFn: async ({ signal }) =>
      requireData(
        await api.GET('/api/v1/monthly-plans/trend', {
          signal,
          params: { query: { month: plan.month } },
        }),
      ),
  });
  return (
    <div className="planning-chart-grid">
      <section className="planning-panel">
        <h2>{t('trendTitle')}</h2>
        <p className="field-hint">{t('trendHint')}</p>
        {trend.isError ? (
          <p className="field-hint">{t('chartUnavailable')}</p>
        ) : trend.isPending ? (
          <LoadingState />
        ) : !trend.data || trend.data.length < 2 ? (
          <p className="chart-empty-copy">{t('noHistory')}</p>
        ) : (
          <AvailabilityTrend points={trend.data} />
        )}
      </section>
      <BudgetChart summary={plan.summary} />
    </div>
  );
}

function AvailabilityTrend({ points }: { points: PlanTrend[] }) {
  const { t, i18n } = useTranslation('planning');
  const amounts = points.map((point) => BigInt(point.availability.minorUnits));
  const min = amounts.reduce((lowest, amount) => (amount < lowest ? amount : lowest), 0n);
  const max = amounts.reduce((highest, amount) => (amount > highest ? amount : highest), 0n);
  const span = max - min || 1n;
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return null;
  const months = Math.max(1, ordinal(last.month) - ordinal(first.month));
  const coordinates = points.map((point) => ({
    ...point,
    x: 24 + ((ordinal(point.month) - ordinal(first.month)) * 452) / months,
    y: 30 + ratio(max - BigInt(point.availability.minorUnits), span, 130),
  }));
  const zero = 30 + ratio(max, span, 130);
  return (
    <>
      <svg
        className="availability-chart"
        viewBox="0 0 500 200"
        role="img"
        aria-label={t('trendTitle')}
      >
        <line x1="24" x2="476" y1={zero} y2={zero} className="chart-zero" />
        {coordinates.map((point, index) => {
          const previous = coordinates[index - 1];
          return (
            <g key={point.month}>
              {previous && ordinal(point.month) - ordinal(previous.month) === 1 && (
                <line
                  x1={previous.x}
                  y1={previous.y}
                  x2={point.x}
                  y2={point.y}
                  className="chart-series"
                  strokeDasharray={
                    point.state === 'draft' || previous.state === 'draft' ? '6 5' : undefined
                  }
                />
              )}
              <circle cx={point.x} cy={point.y} r="5" className="chart-dot">
                <title>{`${monthLabel(point.month, i18n.resolvedLanguage)}: ${formatMoney(point.availability)}`}</title>
              </circle>
            </g>
          );
        })}
      </svg>
      <p className="chart-period">
        <span>{monthLabel(first.month, i18n.resolvedLanguage)}</span>
        <span>{monthLabel(last.month, i18n.resolvedLanguage)}</span>
      </p>
      <details className="chart-data">
        <summary>{t('exactValues')}</summary>
        <table>
          <thead>
            <tr>
              <th>{t('month')}</th>
              <th>{t('status')}</th>
              <th>{t('availability')}</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.month}>
                <th scope="row">{monthLabel(point.month, i18n.resolvedLanguage)}</th>
                <td>{t(point.state)}</td>
                <td>{formatMoney(point.availability)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <p className="field-hint">{t('draftLineHint')}</p>
    </>
  );
}

const pieRadius = 62.5;

function arcPoint(share: number) {
  const angle = share * 2 * Math.PI - Math.PI / 2;
  return `${80 + pieRadius * Math.cos(angle)} ${80 + pieRadius * Math.sin(angle)}`;
}

export function BudgetChart({
  summary,
  recordedExpenses,
  availableAmount = summary.plannedAvailability,
}: {
  recordedExpenses?: Money;
  availableAmount?: Money;
  summary: Pick<
    MonthlyPlan['summary'],
    | 'spendableIncome'
    | 'plannedAvailability'
    | 'monthlyCosts'
    | 'annualProvisions'
    | 'plannedInvestment'
  >;
}) {
  const { t, i18n } = useTranslation('planning');
  const [view, setView] = useState<'pie' | 'bars'>('pie');
  const income = BigInt(summary.spendableIncome.minorUnits);
  const available = BigInt(availableAmount.minorUnits);
  const canChart = income > 0n && available >= 0n;
  const values: Array<{ key: string; amount: Money; color: string }> = [
    { key: 'costs', amount: summary.monthlyCosts, color: 'var(--chart-costs)' },
    {
      key: 'annualPaymentProvision',
      amount: summary.annualProvisions,
      color: 'var(--chart-provisions)',
    },
    { key: 'totalInvestment', amount: summary.plannedInvestment, color: 'var(--chart-investment)' },
    ...(recordedExpenses && recordedExpenses.minorUnits !== '0'
      ? [
          {
            key: 'recordedExpenses',
            amount: recordedExpenses,
            color: 'var(--chart-recorded-expenses)',
          },
        ]
      : []),
    { key: 'availability', amount: availableAmount, color: 'var(--primary)' },
  ];
  let offset = 0n;
  const slices = values.map((value) => {
    const cents = BigInt(value.amount.minorUnits);
    const start = canChart ? Number(offset) / Number(income) : 0;
    offset += cents;
    const end = canChart ? Number(offset) / Number(income) : 0;
    const share = canChart ? Number(cents) / Number(income) : 0;
    const label = t(value.key);
    const amount = formatMoney(value.amount);
    const percentage = canChart ? formatMoneyShare(value.amount, summary.spendableIncome) : null;
    return {
      ...value,
      start,
      end,
      share,
      label,
      amount,
      percentage,
      description: `${label}: ${amount}`,
    };
  });
  return (
    <section
      className={canChart && view === 'pie' ? 'planning-panel budget-pie-panel' : 'planning-panel'}
    >
      <h2>{t('budgetTitle')}</h2>
      {canChart ? (
        <>
          <div className="view-switch" role="group" aria-label={t('chartType')}>
            {sortByLabel(
              (['pie', 'bars'] as const).map((value) => ({ value, label: t(value) })),
              i18n.language,
            ).map(({ value, label }) => (
              <Button
                key={value}
                variant={view === value ? 'default' : 'outline'}
                aria-pressed={view === value}
                onClick={() => setView(value)}
              >
                {label}
              </Button>
            ))}
          </div>
          {view === 'pie' && (
            <svg className="budget-chart" viewBox="0 0 160 160" role="img" aria-label={t('pie')}>
              {slices
                .filter((slice) => slice.share > 0)
                .map((slice) =>
                  slice.share === 1 ? (
                    <circle key={slice.key} cx="80" cy="80" r={pieRadius} fill={slice.color}>
                      <title>{slice.description}</title>
                    </circle>
                  ) : (
                    <path
                      key={slice.key}
                      d={`M 80 80 L ${arcPoint(slice.start)} A ${pieRadius} ${pieRadius} 0 ${slice.share > 0.5 ? 1 : 0} 1 ${arcPoint(slice.end)} Z`}
                      fill={slice.color}
                    >
                      <title>{slice.description}</title>
                    </path>
                  ),
                )}
            </svg>
          )}
        </>
      ) : (
        <p className="chart-empty-copy">
          {t(available < 0n ? 'shortfallChartHint' : 'zeroIncomeChartHint')}
        </p>
      )}
      <dl className="budget-legend-live">
        {sortByLabel(slices, i18n.language).map((slice) => (
          <div key={slice.key} title={slice.description}>
            <dt>
              <span style={{ background: slice.color }} aria-hidden="true" />
              {slice.label}
            </dt>
            <dd>
              {slice.percentage && <span className="budget-share">{slice.percentage}</span>}
              {slice.amount}
            </dd>
            {canChart && view === 'bars' && (
              <dd className="budget-bar-track" aria-hidden="true">
                <span style={{ width: `${slice.share * 100}%`, background: slice.color }} />
              </dd>
            )}
          </div>
        ))}
      </dl>
    </section>
  );
}
