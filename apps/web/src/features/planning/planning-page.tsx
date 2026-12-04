import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { formatCalendarDate, formatTimestamp } from '../../i18n/dates';
import { monthPattern, useWorkspaceMonth, withMonth } from '../finance/workspace-month';
import { api } from '../../lib/api';
import { requireData } from '../../lib/api-error';
import { csrfHeaders } from '../../lib/csrf';
import type { Session } from '../auth/session';
import { Button } from '../../components/ui/button';
import { ConnectionError, LoadingState } from '../../components/ui/feedback';
import { FinanceError, Pagination } from '../finance/shared';
import { useFinancialContext } from '../finance/use-financial-context';
import { formatMoney } from '../finance/presentation';
import { acceptPlan, useMonthlyPlan } from './planning-api';
import type { MonthlyPlan, PlanIncome, PlanCharge } from './planning-api';
import { PlanningCharts } from './planning-charts';
import { MonthPicker } from '../finance/month-picker';
import { AllocationEditor, AllocationGroups } from './allocation-editor';
import { PlanLifecycleDialog, PlanOverrideDialog, PlanRefreshDialog } from './planning-dialogs';

export function PlanningPage({
  view = 'overview',
}: {
  view?: 'overview' | 'allocation' | 'history';
}) {
  const { t } = useTranslation(['planning', 'finance']);
  const session = useOutletContext<Session>();
  const context = useFinancialContext(session.user.id);
  const params = useParams<{ month: string }>();
  const { month: queryMonth } = useWorkspaceMonth();
  const month = params.month ?? (queryMonth || context.data?.month || '');
  const navigate = useNavigate();
  const result = useMonthlyPlan(session.user.id, month);
  const [lifecycle, setLifecycle] = useState<'close' | 'reopen' | null>(null);
  const [refresh, setRefresh] = useState(false);
  const create = useMutation({
    mutationFn: async () =>
      requireData(
        await api.POST('/api/v1/monthly-plans', {
          params: { header: csrfHeaders() },
          body: { month },
        }),
      ),
    onSuccess: (data) => acceptPlan(session.user.id, data),
  });
  if (!month && context.isPending) return <LoadingState />;
  if (!month && context.isError) return <ConnectionError retry={() => void context.refetch()} />;
  if (!monthPattern.test(month))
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
          <p className="eyebrow">{t('shell:monthlyPlan')}</p>
          <h1>
            {t(
              view === 'allocation'
                ? 'allocationTitle'
                : view === 'history'
                  ? 'historyTitle'
                  : 'title',
            )}
          </h1>
          <div className="planning-period">
            <MonthPicker
              key={month}
              month={month}
              onChange={(next) => {
                setLifecycle(null);
                setRefresh(false);
                navigate(`/planning/${next}${view === 'overview' ? '' : `/${view}`}`);
              }}
            />
            {plan && <span className="stage-badge">{t(plan.state)}</span>}
          </div>
        </div>
        {plan &&
          view === 'overview' &&
          (plan.state === 'draft' && BigInt(plan.summary.unallocatedCash.minorUnits) !== 0n ? (
            <Button asChild>
              <Link to={`${path}/allocation`}>{t('reviewAllocation')}</Link>
            </Button>
          ) : (
            <Button onClick={() => setLifecycle(plan.state === 'closed' ? 'reopen' : 'close')}>
              {t(plan.state === 'closed' ? 'reopenAction' : 'closeAction')}
            </Button>
          ))}
      </header>
      <nav className="planning-tabs" aria-label={t('navigation')}>
        <Link to={path} aria-current={view === 'overview' ? 'page' : undefined}>
          {t('overviewTab')}
        </Link>
        <Link to={`${path}/allocation`} aria-current={view === 'allocation' ? 'page' : undefined}>
          {t('allocationTab')}
        </Link>
        <Link to={`${path}/history`} aria-current={view === 'history' ? 'page' : undefined}>
          {t('historyTab')}
        </Link>
      </nav>
      {result.isPending ? (
        <LoadingState />
      ) : result.isError && !plan ? (
        <ConnectionError retry={() => void result.refetch()} />
      ) : !plan ? (
        <section className="data-empty">
          <h2>{t('emptyTitle')}</h2>
          <p>{t('emptyHint')}</p>
          {create.isError && <FinanceError error={create.error} />}
          <Button disabled={create.isPending} onClick={() => create.mutate()}>
            {t(create.isPending ? 'preparing' : 'prepare')}
          </Button>
          <ol className="setup-links">
            <li>
              <Link to={withMonth('/accounts', month)}>{t('setupAccounts')}</Link>
            </li>
            <li>
              <Link to={withMonth('/income', month)}>{t('setupIncome')}</Link>
            </li>
            <li>
              <Link to={withMonth('/commitments', month)}>{t('setupCommitments')}</Link>
            </li>
          </ol>
        </section>
      ) : (
        <>
          {result.isError && (
            <p className="feedback-banner" role="status">
              {t('staleView')}
            </p>
          )}
          {plan.state === 'closed' && (
            <p className="closed-plan-notice">{t('closedNotice', { revision: plan.revision })}</p>
          )}
          {view === 'overview' ? (
            <>
              <div className="plan-overview-columns">
                <div>
                  <PlanSummaryView plan={plan} />
                </div>
                <section className="planning-panel allocation-overview">
                  <h2>{t('allocationStatus')}</h2>
                  <dl className="preview-values">
                    <div>
                      <dt>{t('unallocated')}</dt>
                      <dd>{formatMoney(plan.summary.unallocatedCash)}</dd>
                    </div>
                    <div>
                      <dt>{t('everyday')}</dt>
                      <dd>{formatMoney(plan.summary.everydayAllocation)}</dd>
                    </div>
                    <div>
                      <dt>{t('remainingAvailability')}</dt>
                      <dd>{formatMoney(plan.summary.remainingAvailability)}</dd>
                    </div>
                  </dl>
                  <p className="field-hint">{t('everydayHint')}</p>
                  <Button asChild>
                    <Link to={`${path}/allocation`}>{t('reviewAllocation')}</Link>
                  </Button>
                </section>
              </div>
              <div className="plan-toolbar">
                <p>{t('savedSnapshotHint')}</p>
                {plan.state === 'draft' && (
                  <Button variant="outline" onClick={() => setRefresh(true)}>
                    {t('refreshAction')}
                  </Button>
                )}
              </div>
              <PlanningCharts plan={plan} userId={session.user.id} />
              <PlanLines key={plan.id} plan={plan} userId={session.user.id} />
            </>
          ) : view === 'allocation' ? (
            <AllocationEditor key={plan.id} plan={plan} userId={session.user.id} />
          ) : (
            <PlanHistory key={plan.id} plan={plan} userId={session.user.id} />
          )}
          {lifecycle && (
            <PlanLifecycleDialog
              plan={plan}
              userId={session.user.id}
              mode={lifecycle}
              onClose={() => setLifecycle(null)}
            />
          )}
          {refresh && (
            <PlanRefreshDialog
              plan={plan}
              userId={session.user.id}
              onClose={() => setRefresh(false)}
            />
          )}
        </>
      )}
    </>
  );
}

function PlanSummaryView({ plan }: { plan: MonthlyPlan }) {
  const { t } = useTranslation('planning');
  const negative = BigInt(plan.summary.plannedAvailability.minorUnits) < 0n;
  return (
    <>
      <section
        className={`plan-hero${negative ? ' plan-hero--negative' : ''}`}
        aria-labelledby="availability-title"
      >
        <div>
          <h2 id="availability-title">{t(negative ? 'shortfall' : 'availability')}</h2>
          <p className="plan-hero-amount">{formatMoney(plan.summary.plannedAvailability)}</p>
          <p>{t('availabilityHint')}</p>
        </div>
        <span className="stage-badge">{t('revisionLabel', { revision: plan.revision })}</span>
      </section>
      <div className="plan-metrics">
        {[
          { label: 'spendableIncome', value: plan.summary.spendableIncome },
          { label: 'costs', value: plan.summary.monthlyCosts },
          { label: 'provisions', value: plan.summary.annualProvisions },
          { label: 'investment', value: plan.summary.plannedInvestment },
        ].map((item) => (
          <section key={item.label}>
            <h3>{t(item.label)}</h3>
            <strong>{formatMoney(item.value)}</strong>
          </section>
        ))}
      </div>
      {BigInt(plan.summary.fundingGap.minorUnits) > 0n && (
        <p className="funding-notice">
          {t('fundingGapNotice', {
            amount: formatMoney(plan.summary.fundingGap),
          })}
        </p>
      )}
    </>
  );
}

function PlanLines({
  plan,
  userId,
  readOnly = false,
}: {
  plan: MonthlyPlan;
  userId: string;
  readOnly?: boolean;
}) {
  const { t, i18n } = useTranslation('planning');
  const [editing, setEditing] = useState<PlanIncome | PlanCharge | null>(null);
  const payments = plan.charges
    .flatMap((line) => line.duePayments.map((payment) => ({ ...payment, name: line.name })))
    .sort((a, b) => a.date.localeCompare(b.date));
  return (
    <div>
      <section className="planning-panel">
        <h2>{t('incomeBreakdown')}</h2>
        {plan.incomes.length === 0 && <p className="field-hint">{t('noIncome')}</p>}
        {plan.incomes.map((line) => (
          <div className="plan-source-line" key={line.id}>
            <div>
              <h3>{line.name}</h3>
              <p>{t('sourceRevision', { version: line.sourceVersion })}</p>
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
              {!readOnly && plan.state === 'draft' && (
                <Button
                  variant="outline"
                  onClick={() => setEditing(line)}
                  aria-label={t('adjustLine', { name: line.name })}
                >
                  {t('adjust')}
                </Button>
              )}
            </div>
          </div>
        ))}
      </section>
      <section className="planning-panel">
        <h2>{t('chargeBreakdown')}</h2>
        {plan.charges.length === 0 && <p className="field-hint">{t('noCharges')}</p>}
        {plan.charges.map((line) => (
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
              {!readOnly && plan.state === 'draft' && (
                <Button
                  variant="outline"
                  onClick={() => setEditing(line)}
                  aria-label={t('adjustLine', { name: line.name })}
                >
                  {t('adjust')}
                </Button>
              )}
            </div>
          </div>
        ))}
      </section>
      <section className="planning-panel">
        <h2>{t('duePayments')}</h2>
        <p className="field-hint">{t('dueHint')}</p>
        <ul className="due-payments">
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
      {editing && (
        <PlanOverrideDialog
          plan={plan}
          line={editing}
          userId={userId}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function PlanHistory({ plan, userId }: { plan: MonthlyPlan; userId: string }) {
  const { t } = useTranslation('planning');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<number | null>(null);
  const history = useQuery({
    queryKey: ['plan-history', userId, plan.id, page],
    queryFn: async ({ signal }) =>
      requireData(
        await api.GET('/api/v1/monthly-plans/{id}/revisions', {
          signal,
          params: { path: { id: plan.id }, query: { page } },
        }),
      ),
  });
  const snapshot = useQuery({
    queryKey: ['plan-revision', userId, plan.id, selected, plan.version],
    enabled: selected !== null,
    queryFn: async ({ signal }) =>
      requireData(
        await api.GET('/api/v1/monthly-plans/{id}/revisions/{revision}', {
          signal,
          params: { path: { id: plan.id, revision: String(selected) } },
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
              <PlanLines plan={snapshot.data} userId={userId} readOnly />
              <AllocationGroups plan={snapshot.data} />
            </section>
          )
        ))}
    </>
  );
}
