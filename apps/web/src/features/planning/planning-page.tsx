import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { formatCalendarDate, formatTimestamp } from '../../i18n/dates';
import { sortByLabel } from '../../i18n/options';
import { monthPattern, useWorkspaceMonth, withMonth } from '../finance/workspace-month';
import { api } from '../../lib/api';
import { requireData } from '../../lib/api-error';
import type { Session } from '../auth/session';
import { Button } from '../../components/ui/button';
import { ConnectionError, LoadingState } from '../../components/ui/feedback';
import { Pagination } from '../finance/shared';
import { useFinancialContext } from '../finance/use-financial-context';
import { formatMoneyShare, formatMoney, type Money } from '../finance/presentation';
import type { components } from '@personal-finance/api-client';
import { BudgetChart, PlanningCharts } from './planning-charts';
import { MonthPicker } from '../finance/month-picker';
import { RecurringExpenses } from './recurring-expenses';
import { WeeklyPayments } from './weekly-payments';
type Overview = Pick<
  components['schemas']['MonthOverviewDto'],
  'summary' | 'incomes' | 'charges' | 'groups' | 'month'
>;

export function PlanningPage({ view = 'overview' }: { view?: 'overview' | 'history' }) {
  const { t, i18n } = useTranslation(['planning', 'finance']);
  const session = useOutletContext<Session>();
  const params = useParams<{ month: string }>();
  const { month: queryMonth } = useWorkspaceMonth();
  const selectedMonth = params.month ?? queryMonth;
  const context = useFinancialContext(session.user.id, !selectedMonth);
  const month = selectedMonth || context.data?.month || '';
  const navigate = useNavigate();
  const result = useQuery({
    queryKey: ['month-overview', session.user.id, month],
    enabled: monthPattern.test(month),
    staleTime: 0,
    queryFn: async ({ signal }) =>
      requireData(
        await api.GET('/api/v1/monthly-plans/overview', { signal, params: { query: { month } } }),
      ),
  });
  if (month && !monthPattern.test(month))
    return (
      <section className="data-empty">
        <h1>{t('invalidMonth')}</h1>
        <Button asChild>
          <Link to="/">{t('currentMonth')}</Link>
        </Button>
      </section>
    );
  const plan = result.data;
  const path = `/planning/${month}`;
  return (
    <>
      <header className="financial-page-heading">
        <div>
          {view === 'history' && plan?.savedPlanId && (
            <p className="eyebrow">{t('shell:monthlyPlan')}</p>
          )}
          <h1>{t(view === 'history' && plan?.savedPlanId ? 'historyTitle' : 'title')}</h1>
          <div className="planning-period">
            <MonthPicker
              key={month}
              month={month}
              disabled={!month}
              onChange={(next) =>
                navigate(`/planning/${next}${view === 'history' ? '/history' : ''}`)
              }
            />
          </div>
        </div>
      </header>
      {plan?.savedPlanId && (
        <nav className="planning-tabs" aria-label={t('navigation')}>
          <Link to={path} aria-current={view === 'overview' ? 'page' : undefined}>
            {t('overviewTab')}
          </Link>
          <Link to={`${path}/history`} aria-current={view === 'history' ? 'page' : undefined}>
            {t('historyTab')}
          </Link>
        </nav>
      )}
      {!month && context.isError ? (
        <ConnectionError retry={() => void context.refetch()} />
      ) : result.isPending ? (
        <LoadingState />
      ) : result.isError || !plan ? (
        <ConnectionError retry={() => void result.refetch()} />
      ) : view === 'history' && plan.savedPlanId ? (
        <PlanHistory key={plan.savedPlanId} id={plan.savedPlanId} userId={session.user.id} />
      ) : (
        <>
          {plan.closed && <p className="closed-plan-notice">{t('closed')}</p>}
          {!plan.incomes.length &&
            !plan.charges.length &&
            plan.recordedExpenses.minorUnits === '0' && (
              <section className="data-empty">
                <h2>{t('emptyTitle')}</h2>
              </section>
            )}
          {plan.weeklyPayments && (
            <WeeklyPayments key={plan.weeklyPayments.start} week={plan.weeklyPayments} />
          )}
          <PlanSummaryView
            plan={plan}
            monthlyExpenses={plan.totalMonthlyExpenses}
            availableAmount={plan.availableAfterExpenses}
          />
          <BudgetChart
            summary={plan.summary}
            recordedExpenses={plan.recordedExpenses}
            availableAmount={plan.availableAfterExpenses}
          />
          {plan.recordedExpenses.minorUnits !== '0' && (
            <RecurringExpenses
              key={month}
              month={month}
              userId={session.user.id}
              total={plan.recordedExpenses}
              categories={plan.recordedExpenseCategories}
            />
          )}
          <PlannedTransfers plan={plan} />
          <nav className="setup-links">
            {sortByLabel(
              [
                { path: '/accounts', label: t('setupAccounts') },
                { path: '/income', label: t('setupIncome') },
                { path: '/commitments', label: t('setupCommitments') },
                { path: '/financing', label: t('shell:financing') },
                { path: '/investments', label: t('shell:investments') },
              ],
              i18n.language,
            ).map(({ path, label }) => (
              <Link key={path} to={withMonth(path, month)}>
                {label}
              </Link>
            ))}
          </nav>
        </>
      )}
    </>
  );
}

function destinationKey({ accountId, spaceId }: components['schemas']['PlanDestinationDto']) {
  return `${accountId}:${spaceId ?? ''}`;
}

function PlannedTransfers({ plan }: { plan: components['schemas']['MonthOverviewDto'] }) {
  const { t, i18n } = useTranslation(['planning', 'finance']);
  const transfers = sortByLabel(
    plan.transfers.map(({ destination, amount }) => ({
      destination,
      amount,
      label: [destination.accountName, destination.spaceName].filter(Boolean).join(' / '),
    })),
    i18n.language,
  );
  const lines = [
    ...plan.charges.map(({ id, name, bucket, amount, destination }) => ({
      id,
      label: name,
      type: t(`buckets.${bucket}`),
      amount,
      destination,
    })),
    ...plan.incomes
      .filter((line) => BigInt(line.taxReserve.minorUnits) > 0n)
      .map((line) => ({
        id: line.id,
        label: line.name,
        type: t('taxReserve'),
        amount: line.taxReserve,
        destination: line.destination,
      })),
  ];
  const byDestination = new Map<string, typeof lines>();
  for (const line of lines) {
    if (line.amount.minorUnits === '0') continue;
    const key = destinationKey(line.destination);
    const items = byDestination.get(key);
    if (items) items.push(line);
    else byDestination.set(key, [line]);
  }
  return (
    <section className="planning-panel">
      <h2>{t('byAccount')}</h2>
      {transfers.length === 0 ? (
        <p className="chart-empty-copy">{t('noCharges')}</p>
      ) : (
        <ul className="planned-amount-list transfer-list">
          {transfers.map(({ destination, amount, label }) => {
            const key = destinationKey(destination);
            return (
              <li key={key}>
                <details>
                  <summary>
                    <span className="transfer-destination">
                      <span>{label}</span>
                      {destination.spaceId === null ? (
                        <span className="stage-badge stage-badge--account">
                          {t('finance:account')}
                        </span>
                      ) : (
                        <span className="stage-badge stage-badge--space">{t('spaceLabel')}</span>
                      )}
                    </span>
                    <strong>{formatMoney(amount)}</strong>
                  </summary>
                  <dl className="transfer-lines">
                    {sortByLabel(byDestination.get(key) ?? [], i18n.language).map((line) => (
                      <div key={line.id}>
                        <dt>
                          <span>{line.label}</span>
                          <small>{line.type}</small>
                        </dt>
                        <dd>{formatMoney(line.amount)}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function PlanSummaryView({
  plan,
  monthlyExpenses,
  availableAmount = plan.summary.plannedAvailability,
}: {
  plan: Overview;
  monthlyExpenses?: Overview['summary']['monthlyCosts'];
  availableAmount?: Money;
}) {
  const { t, i18n } = useTranslation('planning');
  const { spendableIncome, plannedInvestment } = plan.summary;
  const metrics: { label: string; value: Money; share?: string | null }[] = monthlyExpenses
    ? sortByLabel(
        [
          { label: t('totalIncome'), value: spendableIncome },
          {
            label: t('monthlyExpenses'),
            value: monthlyExpenses,
            share: formatMoneyShare(monthlyExpenses, spendableIncome),
          },
          {
            label: t('totalInvestment'),
            value: plannedInvestment,
            share:
              plannedInvestment.minorUnits === '0'
                ? null
                : formatMoneyShare(plannedInvestment, spendableIncome),
          },
        ],
        i18n.language,
      )
    : [
        { label: t('spendableIncome'), value: plan.summary.spendableIncome },
        { label: t('costs'), value: plan.summary.monthlyCosts },
        { label: t('provisions'), value: plan.summary.annualProvisions },
        { label: t('investment'), value: plan.summary.plannedInvestment },
      ];
  const negative = BigInt(availableAmount.minorUnits) < 0n;
  return (
    <>
      <section
        className={`plan-hero${negative ? ' plan-hero--negative' : ''}`}
        aria-labelledby="availability-title"
      >
        <div>
          <h2 id="availability-title">{t(negative ? 'shortfall' : 'availability')}</h2>
          <p className="plan-hero-amount">{formatMoney(availableAmount)}</p>
          <p>{t('availabilityHint')}</p>
        </div>
      </section>
      <div className="plan-metrics">
        {metrics.map((item) => (
          <section key={item.label}>
            <h3>{item.label}</h3>
            <strong>{formatMoney(item.value)}</strong>
            {item.share && (
              <p className="metric-share">{t('shareOfIncome', { share: item.share })}</p>
            )}
          </section>
        ))}
      </div>
    </>
  );
}

function IncomeBreakdown({ incomes }: { incomes: Overview['incomes'] }) {
  const { t } = useTranslation('planning');
  return (
    <section className="planning-panel">
      <h2>{t('incomeBreakdown')}</h2>
      {incomes.length === 0 && <p className="field-hint">{t('noIncome')}</p>}
      {incomes.map((line) => (
        <div className="plan-source-line" key={line.id}>
          <div>
            <h3>{line.name}</h3>
            <p>
              {[line.destination.accountName, line.destination.spaceName]
                .filter(Boolean)
                .join(' / ')}
            </p>
            <p>
              {t(
                line.kind === 'professional' || BigInt(line.taxReserve.minorUnits) !== 0n
                  ? 'receiptAndReserve'
                  : 'receiptOnly',
                {
                  cash: formatMoney(line.expectedCash),
                  reserve: formatMoney(line.taxReserve),
                },
              )}
            </p>
            {line.overrideReason && (
              <p className="override-note">{t('adjusted', { reason: line.overrideReason })}</p>
            )}
          </div>
          <div>
            <strong>{formatMoney(line.spendableIncome)}</strong>
          </div>
        </div>
      ))}
    </section>
  );
}

function HistoricalCharges({ charges }: { charges: Overview['charges'] }) {
  const { t, i18n } = useTranslation('planning');
  const payments = charges
    .flatMap((line) => line.duePayments.map((payment) => ({ ...payment, name: line.name })))
    .sort((a, b) => a.date.localeCompare(b.date));
  return (
    <>
      <section className="planning-panel">
        <h2>{t('chargeBreakdown')}</h2>
        {charges.length === 0 && <p className="field-hint">{t('noCharges')}</p>}
        {charges.map((line) => (
          <div className="plan-source-line" key={line.id}>
            <div>
              <h3>{line.name}</h3>
              <p>
                {t(`buckets.${line.bucket}`)} · {line.destination.accountName}
                {line.destination.spaceName ? ` / ${line.destination.spaceName}` : ''}
              </p>
              {line.overrideReason && (
                <p className="override-note">{t('adjusted', { reason: line.overrideReason })}</p>
              )}
            </div>
            <div>
              <strong>{formatMoney(line.amount)}</strong>
            </div>
          </div>
        ))}
      </section>
      <section className="planning-panel">
        <h2>{t('duePayments')}</h2>
        <p className="field-hint">{t('dueHint')}</p>
        <ul className="planned-amount-list">
          {payments.map((payment, index) => (
            <li key={`${payment.date}-${index}`}>
              <span>
                {payment.name} · {formatCalendarDate(payment.date, i18n.resolvedLanguage)}
              </span>
              <strong>{formatMoney(payment.amount)}</strong>
            </li>
          ))}
        </ul>
        {payments.length === 0 && <p className="field-hint">{t('noPayments')}</p>}
      </section>
    </>
  );
}

function PlanHistory({ id, userId }: { id: string; userId: string }) {
  const { t } = useTranslation('planning');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<number | null>(null);
  const history = useQuery({
    queryKey: ['plan-history', userId, id, page],
    queryFn: async ({ signal }) =>
      requireData(
        await api.GET('/api/v1/monthly-plans/{id}/revisions', {
          signal,
          params: { path: { id }, query: { page } },
        }),
      ),
  });
  const snapshot = useQuery({
    queryKey: ['plan-revision', userId, id, selected],
    enabled: selected !== null,
    queryFn: async ({ signal }) =>
      requireData(
        await api.GET('/api/v1/monthly-plans/{id}/revisions/{revision}', {
          signal,
          params: { path: { id, revision: String(selected) } },
        }),
      ),
  });
  return (
    <>
      <section className="planning-panel" aria-label={t('historyTitle')}>
        <p className="field-hint">{t('historyHint')}</p>
        {history.isPending ? (
          <LoadingState />
        ) : history.isError ? (
          <ConnectionError retry={() => void history.refetch()} />
        ) : (
          <>
            <ul className="plan-history-list">
              {history.data.items.map((item) => (
                <li key={item.revision} aria-current={selected === item.revision || undefined}>
                  <div>
                    <strong>
                      {t('revisionLabel', { revision: item.revision })} · {t(item.state)}
                    </strong>
                    <p>
                      <time dateTime={item.createdAt}>
                        {t('createdOn', { date: formatTimestamp(item.createdAt, true) })}
                      </time>
                    </p>
                    {item.closedAt && (
                      <p>
                        <time dateTime={item.closedAt}>
                          {t('closedOn', { date: formatTimestamp(item.closedAt, true) })}
                        </time>
                      </p>
                    )}
                    {item.reopenReason && <p>{item.reopenReason}</p>}
                  </div>
                  <span>{formatMoney(item.availability)}</span>
                  <Button variant="outline" onClick={() => setSelected(item.revision)}>
                    {t('viewRevision')}
                  </Button>
                </li>
              ))}
            </ul>
            <Pagination page={page} pageSize={20} total={history.data.total} onChange={setPage} />
          </>
        )}
      </section>
      {selected !== null &&
        (snapshot.isPending ? (
          <LoadingState />
        ) : snapshot.isError ? (
          <ConnectionError retry={() => void snapshot.refetch()} />
        ) : (
          snapshot.data && (
            <section className="historical-plan">
              <h2>{t('historicalRevision', { revision: selected })}</h2>
              <PlanSummaryView plan={snapshot.data} />
              <PlanningCharts plan={snapshot.data} userId={userId} />
              <IncomeBreakdown incomes={snapshot.data.incomes} />
              <HistoricalCharges charges={snapshot.data.charges} />
              <HistoricalAccountGroups plan={snapshot.data} />
            </section>
          )
        ))}
    </>
  );
}

function HistoricalAccountGroups({ plan }: { plan: Overview }) {
  const { t } = useTranslation('planning');
  return (
    <section className="planning-panel">
      <h2>{t('accountDistribution')}</h2>
      <p className="field-hint">{t('distributionHint')}</p>
      {plan.groups.length === 0 && <p className="chart-empty-copy">{t('noAllocations')}</p>}
      {plan.groups.map((group) => (
        <section className="allocation-group" key={group.accountId}>
          <div className="section-heading">
            <h3>{group.accountName}</h3>
            <strong>{formatMoney(group.total)}</strong>
          </div>
          <p className="field-hint">
            {t('directAmount', { amount: formatMoney(group.directAmount) })}
          </p>
          <ul>
            {group.allocations.map((row) => (
              <li
                key={row.id}
                className={row.destination.spaceName ? 'allocation-space' : undefined}
              >
                <div>
                  <span>{row.destination.spaceName ?? t('directAccount')}</span>
                  <small>
                    {row.label || t(`purposes.${row.purpose}`)}
                    {row.remainder ? ` · ${t('automaticRemainder')}` : ''}
                  </small>
                </div>
                <strong>{formatMoney(row.amount)}</strong>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}
