import { RecordActions } from '../finance/record-actions';
import { RecordViewSwitch } from '../finance/record-display';
import { useRecordFilter, useRecordView } from '../finance/use-record-view';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { components } from '@personal-finance/api-client';
import { Link, useOutletContext } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api } from '../../lib/api';
import { requireData } from '../../lib/api-error';
import { Button } from '../../components/ui/button';
import type { MenuAction } from '../../components/ui/action-menu';
import { Input } from '../../components/ui/input';
import { LoadingState, ConnectionError } from '../../components/ui/feedback';
import { Field, Pagination } from '../finance/shared';
import { useFinancialContext } from '../finance/use-financial-context';
import { formatMoney, formatUnitPrice, decimalInput } from '../finance/presentation';
import { SourceEditor } from '../finance/source-editor';
import type { Session } from '../auth/session';
import { AssetEditor } from './asset-editor';
import { MovementEditor } from './investment-movements';
import { ReportDialog } from './record-dialogs';
import type { AssetKind, Financing, Investment } from './asset-api';
import { investmentKinds } from './asset-api';
import { formatCalendarDate, formatTimestamp, monthLabel } from '../../i18n/dates';
import { sortByLabel } from '../../i18n/options';
import { useWorkspaceMonth, withMonth } from '../finance/workspace-month';
import { MonthPicker } from '../finance/month-picker';
import { SectionTotals } from '../finance/section-totals';

export function AssetsPage({ kind }: { kind: AssetKind }) {
  const { t, i18n } = useTranslation(['assets', 'finance']);
  const session = useOutletContext<Session>();
  const context = useFinancialContext(session.user.id);
  const { month, setMonth } = useWorkspaceMonth();
  const { view, changeView } = useRecordView();
  const [page, setPage] = useState(1);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [q, setQ] = useState('');
  const [investmentKind, setInvestmentKind] = useRecordFilter(
    kind === 'investments' ? 'investment_kind' : null,
    ['all', ...investmentKinds] as const,
    'all',
  );
  const [editing, setEditing] = useState<{ record: Financing | Investment | null } | null>(null);
  const [reporting, setReporting] = useState<Financing | Investment | null>(null);
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [contributing, setContributing] = useState<Investment | null>(null);
  const records = useQuery<components['schemas']['FinancingsPageDto' | 'InvestmentsPageDto']>({
    queryKey: [kind, session.user.id, month, includeArchived, q, page, investmentKind],
    // Keep the type buttons mounted while a different page or filter loads.
    placeholderData: (previous, query) => {
      const key = query?.queryKey;
      return kind === 'investments' &&
        key?.[0] === kind &&
        key[1] === session.user.id &&
        key[2] === month &&
        key[3] === includeArchived
        ? previous
        : undefined;
    },
    queryFn: async ({ signal }) => {
      const query = {
        page,
        pageSize: 25,
        q,
        includeArchived: includeArchived ? ('true' as const) : ('false' as const),
        ...(month && { month }),
      };
      return kind === 'financing'
        ? requireData(await api.GET('/api/v1/financings', { signal, params: { query } }))
        : requireData(
            await api.GET('/api/v1/investments', {
              signal,
              params: {
                query: {
                  ...query,
                  ...(investmentKind !== 'all' && { kind: investmentKind }),
                },
              },
            }),
          );
    },
  });
  const coinMarketCap = useQuery({
    queryKey: ['integrations', 'coinmarketcap'],
    queryFn: async ({ signal }) =>
      requireData(await api.GET('/api/v1/integrations/coinmarketcap', { signal })),
    enabled: kind === 'investments',
    staleTime: 60_000,
  });
  const cryptoInvestmentsForQuotes = useMemo(() => {
    if (
      kind !== 'investments' ||
      !records.data ||
      !('availableKinds' in records.data) ||
      records.isPlaceholderData ||
      records.isFetching
    )
      return [];
    return records.data.items
      .filter((record) => record.kind === 'crypto' && Boolean(record.ticker?.trim()))
      .map((record) => ({
        id: record.id,
        ticker: record.ticker?.trim() ?? '',
        version: record.version,
      }));
  }, [kind, records.data, records.isFetching, records.isPlaceholderData]);
  const cryptoInvestmentIds = useMemo(
    () => cryptoInvestmentsForQuotes.map(({ id }) => id),
    [cryptoInvestmentsForQuotes],
  );
  const cryptoQuotes = useQuery<components['schemas']['CryptoQuotesDto']>({
    queryKey: [
      'investment-crypto-quotes',
      session.user.id,
      session.user.currency,
      cryptoInvestmentsForQuotes,
    ],
    queryFn: async ({ signal }) =>
      requireData(
        await api.GET('/api/v1/investments/crypto-quotes', {
          signal,
          params: { query: { investmentIds: cryptoInvestmentIds.join(',') } },
        }),
      ),
    enabled:
      kind === 'investments' &&
      coinMarketCap.data?.configured === true &&
      cryptoInvestmentIds.length > 0,
    staleTime: 15_000,
    retry: false,
  });
  const cryptoQuotesByInvestment = useMemo<
    Map<string, components['schemas']['CryptoQuoteItemDto']>
  >(() => {
    if (
      coinMarketCap.data?.configured !== true ||
      cryptoQuotes.isError ||
      !cryptoQuotes.data?.configured
    )
      return new Map();
    return new Map(cryptoQuotes.data.items.map((item) => [item.investmentId, item]));
  }, [coinMarketCap.data?.configured, cryptoQuotes.data, cryptoQuotes.isError]);
  const availableKinds =
    records.data && 'availableKinds' in records.data ? records.data.availableKinds : undefined;
  if (
    availableKinds &&
    !records.isPlaceholderData &&
    !records.isFetching &&
    investmentKind !== 'all' &&
    !availableKinds.includes(investmentKind)
  ) {
    setInvestmentKind('all');
    setPage(1);
  }
  const activeMonth = month || records.data?.month || context.data?.month || '';
  function renderRecordActions(record: Financing | Investment) {
    const editable = Boolean(context.data) && !record.archivedFromMonth;
    const financing = 'lender' in record;
    const investment = financing ? null : record;
    const cryptoQuoteEnabled =
      investment?.kind === 'crypto' &&
      Boolean(investment.ticker?.trim()) &&
      cryptoInvestmentIds.includes(investment.id) &&
      coinMarketCap.data?.configured === true;
    const hasCurrentUnits =
      cryptoQuoteEnabled &&
      investment?.mode === 'units' &&
      investment.summary.lastMovementDate !== null;
    const reportAction = financing
      ? 'reportDebt'
      : cryptoQuoteEnabled
        ? hasCurrentUnits
          ? 'refreshCurrentValue'
          : 'refreshCryptoQuote'
        : 'reportValuation';
    const menuActions: MenuAction[] = [
      {
        id: reportAction,
        label: t(reportAction),
        run: !editable
          ? undefined
          : cryptoQuoteEnabled
            ? cryptoQuotes.isFetching
              ? undefined
              : () => void cryptoQuotes.refetch()
            : () => setReporting(record),
      },
    ];
    const plan = record.planning;
    if (plan) {
      const editPlan = financing ? 'editInstalment' : 'editContribution';
      menuActions.push({
        id: editPlan,
        label: t(editPlan),
        run: editable ? () => setSourceId(plan.id) : undefined,
      });
    }
    if (!financing && record.mode === 'contributions') {
      menuActions.push({
        id: 'addContribution',
        label: t('addContribution'),
        run: editable ? () => setContributing(record) : undefined,
      });
    }
    return (
      <RecordActions
        kind={financing ? 'financing' : 'investment'}
        userId={session.user.id}
        month={activeMonth}
        onEdit={editable ? () => setEditing({ record }) : undefined}
        archived={Boolean(record.archivedFromMonth)}
        id={record.id}
        name={record.name}
        version={record.version}
        planningVersion={plan?.version ?? null}
        additionalActions={menuActions}
      />
    );
  }
  return (
    <>
      <header className="financial-page-heading">
        <div>
          <h1>{t(kind === 'financing' ? 'financingTitle' : 'investmentsTitle')}</h1>
          <p>{t(kind === 'financing' ? 'financingDescription' : 'investmentsDescription')}</p>
        </div>
        <Button disabled={!context.data} onClick={() => setEditing({ record: null })}>
          {t(kind === 'financing' ? 'createFinancing' : 'createInvestment')}
        </Button>
      </header>
      {kind === 'investments' && (
        <div role="group" aria-label={t('kind')} className="view-switch section-filter-switch">
          {sortByLabel(
            [
              { value: 'all' as const, label: t('allInvestments') },
              ...(availableKinds ?? []).map((value) => ({ value, label: t(`kinds.${value}`) })),
            ],
            i18n.language,
          ).map(({ value, label }) => (
            <Button
              key={value}
              aria-pressed={investmentKind === value}
              variant={investmentKind === value ? 'default' : 'outline'}
              onClick={() => {
                setInvestmentKind(value);
                setPage(1);
              }}
            >
              {label}
            </Button>
          ))}
        </div>
      )}
      <div className="data-toolbar">
        <Field id="asset-search" label={t('finance:search')}>
          <Input
            id="asset-search"
            type="search"
            value={q}
            onChange={(event) => {
              setQ(event.target.value);
              setPage(1);
            }}
          />
        </Field>
        <MonthPicker
          id="asset-month"
          fieldLabel={t('planning:month')}
          month={activeMonth}
          allowCurrentMonth
          onChange={(next) => {
            setMonth(next);
            setPage(1);
          }}
        />
        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(e) => {
              setIncludeArchived(e.target.checked);
              setPage(1);
            }}
          />
          {t('finance:includeArchived')}
        </label>
      </div>
      <div className="record-display">
        <RecordViewSwitch view={view} changeView={changeView} />
      </div>
      {records.isSuccess && !records.isPlaceholderData && records.data.total > 0 && (
        <AssetTotals page={records.data} />
      )}
      {context.isError && <ConnectionError retry={() => void context.refetch()} />}
      {records.isPending || records.isPlaceholderData ? (
        <LoadingState />
      ) : records.isError ? (
        <ConnectionError retry={() => void records.refetch()} />
      ) : records.data.items.length === 0 ? (
        <section className="data-empty">
          <h2>{t(kind === 'financing' ? 'noFinancingFound' : 'noInvestmentsFound')}</h2>
          <p>{t(kind === 'financing' ? 'emptyFinancing' : 'emptyInvestment')}</p>
        </section>
      ) : (
        <div className={`asset-grid records--${view}`}>
          {records.data.items.map((record) => (
            <article className="asset-card" key={record.id}>
              <div className="asset-card-details">
                <header>
                  <h2>{record.name}</h2>
                  <p>
                    {'lender' in record
                      ? record.lender
                      : [record.platform, record.ticker].filter(Boolean).join(' · ')}
                  </p>
                </header>
                {record.archivedFromMonth && (
                  <p>
                    {t('finance:archivedFrom', { month: monthLabel(record.archivedFromMonth) })}
                  </p>
                )}
                {'lender' in record ? (
                  <dl className="asset-values">
                    <div>
                      <dt>{t('plannedMonthly', { month: monthLabel(records.data.month) })}</dt>
                      <dd>{formatMoney(record.planning.monthlyCharge)}</dd>
                    </div>
                    <div>
                      <dt>{t('originalPrincipal')}</dt>
                      <dd>
                        {record.originalPrincipal
                          ? formatMoney(record.originalPrincipal)
                          : t('unknown')}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <>
                    <dl className="asset-values">
                      {record.planning && (
                        <div>
                          <dt>
                            {t('plannedContribution', { month: monthLabel(records.data.month) })}
                          </dt>
                          <dd>{formatMoney(record.planning.monthlyCharge)}</dd>
                        </div>
                      )}
                      <div>
                        <dt>{t('recordedIn')}</dt>
                        <dd>{formatMoney(record.summary.moneyIn)}</dd>
                      </div>
                      {record.planning && (
                        <div>
                          <dt>
                            {t('plannedThroughMonth', { month: monthLabel(records.data.month) })}
                          </dt>
                          <dd>
                            {record.plannedThroughMonth
                              ? formatMoney(record.plannedThroughMonth)
                              : t('unknown')}
                          </dd>
                        </div>
                      )}
                      <div>
                        <dt>{t('recordedOut')}</dt>
                        <dd>{formatMoney(record.summary.moneyOut)}</dd>
                      </div>
                      {record.summary.units !== null && (
                        <div>
                          <dt>{t('units')}</dt>
                          <dd>{decimalInput(record.summary.units)}</dd>
                        </div>
                      )}
                      {record.summary.averagePurchasePrice !== null && (
                        <div>
                          <dt>{t('averagePurchasePrice')}</dt>
                          <dd>
                            {formatUnitPrice(
                              record.summary.averagePurchasePrice,
                              record.summary.moneyIn.currency,
                            )}
                          </dd>
                        </div>
                      )}
                    </dl>
                    {record.summary.openingCapitalUnknown && (
                      <p className="field-hint">{t('partialCapital')}</p>
                    )}
                  </>
                )}
                {record.planning && (
                  <p className="field-hint">
                    {t(record.planning.active ? 'planLinked' : 'planInactive', {
                      name: record.planning.definition.name,
                      month: monthLabel(record.planning.definition.effectiveFromMonth),
                    })}
                  </p>
                )}
              </div>
              <ReportedValue
                record={record}
                cryptoQuote={cryptoQuotesByInvestment.get(record.id)}
                quoteLoading={coinMarketCap.data?.configured === true && cryptoQuotes.isFetching}
              />
              <div className="record-actions">
                {renderRecordActions(record)}
                {'summary' in record && (
                  <Button asChild>
                    <Link to={withMonth(`/investments/${record.id}`, month)}>{t('movements')}</Link>
                  </Button>
                )}
                {'lender' in record && (
                  <Button asChild variant="outline">
                    <Link to={withMonth(`/financing/${record.id}`, month)}>{t('reports')}</Link>
                  </Button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      {records.data && !records.isPlaceholderData && (
        <Pagination
          page={page}
          pageSize={records.data.pageSize}
          total={records.data.total}
          onChange={setPage}
        />
      )}
      {editing && context.data && (
        <AssetEditor
          kind={kind}
          existing={editing.record}
          userId={session.user.id}
          context={{ month: activeMonth, today: context.data.today }}
          onClose={() => setEditing(null)}
        />
      )}
      {contributing && context.data && (
        <MovementEditor
          record={contributing}
          existing={null}
          contributionOnly
          userId={session.user.id}
          today={context.data.today}
          onClose={() => setContributing(null)}
        />
      )}
      {reporting && context.data && (
        <ReportDialog
          kind={kind}
          record={reporting}
          userId={session.user.id}
          today={context.data.today}
          onClose={() => setReporting(null)}
        />
      )}
      {sourceId && context.data && (
        <SourceEditor
          kind="commitments"
          id={sourceId}
          userId={session.user.id}
          context={{ month: activeMonth, today: context.data.today }}
          onClose={() => setSourceId(null)}
        />
      )}
    </>
  );
}

function AssetTotals({
  page,
}: {
  page: components['schemas']['FinancingsPageDto' | 'InvestmentsPageDto'];
}) {
  const { t } = useTranslation('assets');
  const month = monthLabel(page.month);
  if ('availableKinds' in page) {
    const totals = page.totals;
    return (
      <SectionTotals
        metrics={[
          { label: t('plannedContribution', { month }), value: totals.monthlyCharge },
          { label: t('recordedIn'), value: totals.moneyIn },
          { label: t('recordedOut'), value: totals.moneyOut },
          { label: t('netCashFlow'), value: totals.netCashFlow },
        ]}
        note={totals.openingCapitalUnknown ? t('partialCapital') : undefined}
      />
    );
  }
  const coverage = (known: number) =>
    known < page.total ? t('reportedCoverage', { known, total: page.total }) : undefined;
  return (
    <SectionTotals
      metrics={[
        { label: t('plannedInstalments', { month }), value: page.totals.monthlyCharge },
        {
          label: t('originalPrincipal'),
          value: page.totals.originalPrincipal,
          hint: coverage(page.totals.principalCount),
        },
        {
          label: t('reportedDebt'),
          value: page.totals.reportedDebt,
          hint: coverage(page.totals.debtCount),
        },
      ]}
    />
  );
}

function ReportedValue({
  record,
  cryptoQuote,
  quoteLoading,
}: {
  record: Financing | Investment;
  cryptoQuote?: components['schemas']['CryptoQuoteItemDto'] | undefined;
  quoteLoading: boolean;
}) {
  const { t, i18n } = useTranslation('assets');
  const financing = 'lender' in record;
  const investment = financing ? null : record;
  const quote = investment?.kind === 'crypto' ? (cryptoQuote?.quote ?? null) : null;
  const report = financing ? record.latestDebt : record.latestValuation;
  const estimatedValue = quote?.estimatedValue ?? null;
  const useEstimatedValue = estimatedValue !== null;
  const amount = useEstimatedValue ? estimatedValue : (report?.amount ?? null);
  return (
    <dl className="reported-value">
      <dt>
        {t(
          financing
            ? 'reportedDebt'
            : useEstimatedValue
              ? 'estimatedCurrentValue'
              : 'manualValuation',
        )}
      </dt>
      <dd>
        <strong>{amount ? formatMoney(amount) : t('unknown')}</strong>
        {useEstimatedValue && quote ? (
          <span className="crypto-quote-source">
            {t('currentQuoteAsOf', { date: formatTimestamp(quote.asOf, true) })}
          </span>
        ) : (
          report && (
            <span>
              {t(financing ? 'debtDate' : 'valuationAsOf')} ·{' '}
              <time dateTime={report.asOf}>
                {formatCalendarDate(report.asOf, i18n.resolvedLanguage)}
              </time>
            </span>
          )
        )}
        {quote && (
          <span className="crypto-unit-price">
            {t('cryptoUnitPrice', {
              amount: formatUnitPrice(quote.unitPrice, quote.currency, 4),
            })}
          </span>
        )}
        {quoteLoading && investment?.kind === 'crypto' && investment.ticker && (
          <p className="crypto-quote-loading" role="status">
            <span className="loading-indicator" aria-hidden="true" />
            {t('loadingCurrentQuote')}
          </p>
        )}
        {!financing && !useEstimatedValue && record.valuationStale && (
          <small>{t('staleValuation')}</small>
        )}
      </dd>
    </dl>
  );
}
