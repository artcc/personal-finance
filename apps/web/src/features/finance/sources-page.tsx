import { Select } from '../../components/ui/select';
import type { components } from '@personal-finance/api-client';
import { RecordActions } from '../finance/record-actions';
import { RecordDisplay } from './record-display';
import { SectionTotals } from './section-totals';
import { PaymentCategoryBreakdown } from './payment-category-breakdown';
import { RecordHeading } from './record-image';
import { sourceOrders, useRecordFilter, useRecordView } from './use-record-view';
import { useState } from 'react';
import { sortByLabel } from '../../i18n/options';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useOutletContext } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api } from '../../lib/api';
import { requireData, requireSuccess } from '../../lib/api-error';
import { csrfHeaders } from '../../lib/csrf';
import { queryClient } from '../../app/query-client';
import type { Session } from '../auth/session';
import { Input } from '../../components/ui/input';
import { Button } from '../../components/ui/button';
import { Icon } from '../../components/ui/icon';
import { ConnectionError, LoadingState } from '../../components/ui/feedback';
import { Field, FinanceError, Pagination, ResourceDialog } from './shared';
import { useFinancialContext } from './use-financial-context';
import { refreshAssets } from '../assets/asset-api';
import { SourceEditor } from './source-editor';
import { incomeKinds, incomeKindLabels } from './income-kinds';
import type { CommitmentRecord, IncomeRecord, SourceKind } from './source-editor';
import { formatMoney } from './presentation';
import { z } from 'zod';
import { useWorkspaceMonth } from './workspace-month';
import { MonthPicker } from './month-picker';
import { formatCalendarDate, monthLabel } from '../../i18n/dates';
import { numberLocale } from '../../i18n/preferences';
import {
  paymentCategories,
  type PaymentCategory,
  type PaymentFrequency,
} from './payment-categories';

const paymentFrequencies = ['monthly', 'annual', 'all'] as const satisfies readonly (
  PaymentFrequency | 'all'
)[];
const paymentKinds = [
  'fixed',
  'subscription',
  'professional',
  'shared',
  'financing',
  'investment',
] as const;
const paymentKindFilter = z.enum(['all', ...paymentKinds]);
const filterKindSchema = z.union([z.enum(incomeKinds), paymentKindFilter]);

export function SourcesPage({ kind }: { kind: SourceKind }) {
  const { t, i18n } = useTranslation(['sources', 'finance']);
  const session = useOutletContext<Session>();
  const context = useFinancialContext(session.user.id);
  const { month, setMonth } = useWorkspaceMonth();
  const [page, setPage] = useState(1);
  const display = useRecordView();
  const [order, setOrder] = useState<(typeof sourceOrders)[number]>('titleAsc');
  const [q, setQ] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [recurrence, setRecurrence] = useState<'monthly' | 'once'>('monthly');
  const [frequency, setFrequency] = useRecordFilter(
    kind === 'commitments' ? 'payment_frequency' : null,
    paymentFrequencies,
    'monthly',
  );
  const [category, setCategory] = useState<PaymentCategory | ''>('');
  const [filterKind, setFilterKind] = useState<z.output<typeof filterKindSchema>>('all');
  const [accountId, setAccountId] = useState('');
  const [accountSearch, setAccountSearch] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const accountOptions = useQuery({
    queryKey: ['destinations', session.user.id, accountSearch],
    enabled: filtersOpen,
    queryFn: async ({ signal }) =>
      requireData(
        await api.GET('/api/v1/accounts', {
          signal,
          params: { query: { q: accountSearch, pageSize: 100, includeArchived: 'true' } },
        }),
      ),
  });
  const [editing, setEditing] = useState<{ id: string | null } | null>(null);
  const [archiving, setArchiving] = useState<IncomeRecord | CommitmentRecord | null>(null);
  const breakdownScope = [
    kind,
    session.user.id,
    month,
    q,
    includeArchived,
    recurrence,
    filterKind,
    accountId,
    ...(kind === 'commitments' ? [frequency] : []),
  ];
  const rows = useQuery<components['schemas']['IncomePageDto' | 'CommitmentsPageDto']>({
    queryKey: [...breakdownScope, page, order, category],
    // Keep only the comparison visible while its filtered list is loading.
    placeholderData: (previous, query) =>
      kind === 'commitments' && breakdownScope.every((value, i) => value === query?.queryKey[i])
        ? previous
        : undefined,
    queryFn: async ({ signal }) => {
      const query = {
        page,
        pageSize: 25,
        order,
        q,
        kind: filterKind,
        accountId,
        includeArchived: includeArchived ? ('true' as const) : ('false' as const),
        ...(month ? { month } : {}),
      };
      if (kind === 'income')
        return recurrence === 'once'
          ? requireData(await api.GET('/api/v1/income-entries', { signal, params: { query } }))
          : requireData(await api.GET('/api/v1/income-sources', { signal, params: { query } }));
      return requireData(
        await api.GET('/api/v1/commitments', {
          signal,
          params: {
            query: {
              ...query,
              kind: paymentKindFilter.parse(filterKind),
              ...(frequency !== 'all' && { frequency }),
              ...(category && { category }),
            },
          },
        }),
      );
    },
  });
  const activeMonth = month || rows.data?.month || context.data?.month || '';
  const totals =
    rows.isSuccess && !rows.isPlaceholderData && rows.data.total > 0 ? rows.data.totals : null;
  function selectCategory(next: PaymentCategory | '') {
    setCategory(next);
    setPage(1);
  }
  const filtered = Boolean(
    q ||
    accountId ||
    filterKind !== 'all' ||
    recurrence === 'once' ||
    includeArchived ||
    (kind === 'commitments' && category),
  );
  const emptyTitle =
    kind === 'income'
      ? filtered
        ? 'noIncomeFound'
        : 'noIncomeThisMonth'
      : filtered || frequency === 'all'
        ? 'noPaymentsFound'
        : frequency === 'annual'
          ? 'noAnnualPayments'
          : 'noMonthlyPayments';
  const createLabel =
    kind === 'income' && recurrence === 'once' && activeMonth
      ? t('createOneOff', { month: monthLabel(activeMonth) })
      : t(kind === 'income' ? 'createIncome' : 'createCommitment');
  return (
    <>
      <header className="financial-page-heading">
        <div>
          <h1>{t(kind === 'income' ? 'incomeTitle' : 'commitmentsTitle')}</h1>
          <p>{t(kind === 'income' ? 'incomeDescription' : 'commitmentsDescription')}</p>
        </div>
        <Button disabled={!context.data} onClick={() => setEditing({ id: null })}>
          {createLabel}
        </Button>
      </header>
      {kind === 'commitments' && (
        <div role="group" aria-label={t('frequency')} className="view-switch section-filter-switch">
          {sortByLabel(
            paymentFrequencies.map((value) => ({
              value,
              label: t(value === 'all' ? 'allPayments' : value),
            })),
            i18n.language,
          ).map(({ value, label }) => (
            <Button
              key={value}
              aria-pressed={frequency === value}
              variant={frequency === value ? 'default' : 'outline'}
              onClick={() => {
                setFrequency(value);
                setPage(1);
              }}
            >
              {label}
            </Button>
          ))}
        </div>
      )}
      <div className="data-toolbar">
        <Field id="source-search" label={t('finance:search')}>
          <Input
            id="source-search"
            type="search"
            value={q}
            onChange={(event) => {
              setQ(event.target.value);
              setPage(1);
            }}
          />
        </Field>
        <MonthPicker
          id="source-month"
          fieldLabel={t('planning:month')}
          month={activeMonth}
          allowCurrentMonth
          onChange={(next) => {
            setMonth(next);
            setPage(1);
          }}
        />
        {kind === 'commitments' && (
          <Field id="payment-category-filter" label={t('category')}>
            <Select
              id="payment-category-filter"
              value={category}
              onChange={(event) => {
                selectCategory(
                  paymentCategories.find((value) => value === event.target.value) ?? '',
                );
              }}
              options={[
                { value: '', label: t('allCategories') },
                ...paymentCategories.map((value) => ({ value, label: t(`categories.${value}`) })),
              ]}
            />
          </Field>
        )}
        {kind === 'income' && (
          <Field id="income-recurrence-filter" label={t('recurrence')}>
            <Select
              id="income-recurrence-filter"
              value={recurrence}
              onChange={(event) => {
                setRecurrence(event.target.value === 'once' ? 'once' : 'monthly');
                setPage(1);
              }}
              options={[
                { value: 'monthly', label: t('recurring') },
                { value: 'once', label: t('once') },
              ]}
            />
          </Field>
        )}
        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(event) => {
              setIncludeArchived(event.target.checked);
              setPage(1);
            }}
          />
          {t('finance:includeArchived')}
        </label>
      </div>
      <details
        className="source-filters"
        onToggle={(event) => setFiltersOpen(event.currentTarget.open)}
      >
        <summary>
          {t('filters', { count: Number(filterKind !== 'all') + Number(accountId !== '') })}
        </summary>
        <div className="source-filter-fields">
          <Field id="source-kind-filter" label={t('kind')}>
            <Select
              id="source-kind-filter"
              value={filterKind}
              onChange={(event) => {
                setFilterKind(filterKindSchema.parse(event.target.value));
                setPage(1);
              }}
              options={[
                { value: 'all', label: t('allTypes') },
                ...(kind === 'income'
                  ? incomeKinds.map((value) => ({ value, label: t(incomeKindLabels[value]) }))
                  : paymentKinds.map((value) => ({ value, label: t(`kinds.${value}`) }))),
              ]}
            />
          </Field>
          <Field id="filter-account-search" label={t('finance:searchAccount')}>
            <Input
              id="filter-account-search"
              type="search"
              value={accountSearch}
              onChange={(event) => setAccountSearch(event.target.value)}
            />
          </Field>
          <Field id="source-account-filter" label={t('finance:account')}>
            <Select
              id="source-account-filter"
              value={accountId}
              onChange={(event) => {
                setAccountId(event.target.value);
                setPage(1);
              }}
              options={[
                { value: '', label: t('allAccounts') },
                ...(accountId && !accountOptions.data?.items.some((item) => item.id === accountId)
                  ? [{ value: accountId, label: t('finance:currentDestination') }]
                  : []),
                ...(accountOptions.data?.items ?? []).map((item) => ({
                  value: item.id,
                  label: item.name,
                })),
              ]}
            />
          </Field>
          {accountOptions.data && accountOptions.data.total > 100 && (
            <p className="field-hint">{t('finance:refineSearch')}</p>
          )}
          {accountOptions.isError && (
            <p role="alert" className="field-error">
              {t('finance:destinationLoadError')}
            </p>
          )}
        </div>
      </details>
      <RecordDisplay
        {...display}
        orders={sourceOrders}
        order={order}
        onOrder={(next) => {
          setOrder(next);
          setPage(1);
        }}
      />
      {context.isError && <ConnectionError retry={() => void context.refetch()} />}
      {totals && 'spendableIncome' in totals && (
        <SectionTotals
          metrics={[{ label: t('planning:totalIncome'), value: totals.spendableIncome }]}
        />
      )}
      {totals && 'monthlyPayments' in totals && (
        <SectionTotals
          metrics={[
            ...(frequency !== 'annual'
              ? [{ label: t('planning:costs'), value: totals.monthlyPayments }]
              : []),
            ...(frequency !== 'monthly'
              ? [{ label: t('planning:provisions'), value: totals.monthlyProvision }]
              : []),
            ...(frequency === 'annual'
              ? [{ label: t('annualAmount'), value: totals.annualAmount }]
              : []),
            ...(frequency === 'all'
              ? [{ label: t('monthlyImpact'), value: totals.monthlyCharge }]
              : []),
          ]}
        />
      )}
      {kind === 'commitments' && (
        <PaymentCategoryBreakdown
          breakdown={
            rows.data && 'categoryBreakdown' in rows.data ? rows.data.categoryBreakdown : undefined
          }
          frequency={frequency}
          selected={category}
          onSelect={selectCategory}
        />
      )}
      {rows.isPending || rows.isPlaceholderData ? (
        <LoadingState />
      ) : rows.isError ? (
        <ConnectionError retry={() => void rows.refetch()} />
      ) : rows.data.items.length === 0 ? (
        <section className="data-empty">
          <h2>{t(emptyTitle)}</h2>
          <p>
            {t(
              filtered
                ? 'noResultsHint'
                : kind === 'income'
                  ? 'firstIncomeHint'
                  : 'firstPaymentHint',
            )}
          </p>
          <Button disabled={!context.data} onClick={() => setEditing({ id: null })}>
            {createLabel}
          </Button>
        </section>
      ) : (
        <div className={`source-list records--${display.view}`}>
          {rows.data.items.map((row) => {
            const income = 'calculation' in row;
            const annual = !income && row.revision.input.frequency === 'annual';
            const active = income ? row.active : row.projection.active;
            const amount = income ? row.calculation.spendableIncome : row.projection.monthlyCharge;
            const archived = row.archivedFromMonth !== null && row.archivedFromMonth <= activeMonth;
            const label = income
              ? t(incomeKindLabels[row.revision.input.kind])
              : t(`categories.${row.revision.input.category ?? 'other'}`);
            const startLabel =
              order === 'dateAsc' || order === 'dateDesc'
                ? `${t('startsOn')}: ${formatCalendarDate(row.revision.input.startsOn)}`
                : null;
            const status = (
              <span className={`record-status ${active ? 'record-status--active' : ''}`}>
                {t(archived ? 'archived' : active ? 'active' : 'notActive')}
              </span>
            );
            return (
              <article className="source-card" key={row.id}>
                {income ? (
                  <div>
                    <RecordHeading
                      image={row.image}
                      icon="income"
                      title={row.revision.input.name}
                      description={[
                        label,
                        t(row.recurrence),
                        t('effectiveSince', {
                          month: monthLabel(row.revision.input.effectiveFromMonth),
                        }),
                        startLabel,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    />
                    {status}
                  </div>
                ) : (
                  <div className="source-card-main">
                    <span className="account-emblem payment-emblem" aria-hidden="true">
                      <Icon name={row.revision.input.category ?? 'other'} />
                    </span>
                    <div>
                      <h2>{row.revision.input.name}</h2>
                      <p className="payment-destination">
                        {[row.accountName, row.spaceName].filter(Boolean).join(' / ')}
                      </p>
                      <p>{[label, startLabel].filter(Boolean).join(' · ')}</p>
                      {status}
                    </div>
                  </div>
                )}
                <div className="source-card-value">
                  {annual ? (
                    <>
                      <strong>
                        {t('perYear', { amount: formatMoney(row.revision.input.amount) })}
                      </strong>
                      <span>{t('monthlyShare', { amount: formatMoney(amount) })}</span>
                    </>
                  ) : (
                    <>
                      <strong>{formatMoney(amount)}</strong>
                      <span>{t(income ? 'calculation.spendableIncome' : 'monthlyImpact')}</span>
                    </>
                  )}
                  {income && row.revision.salaryMaximum && (
                    <dl className="salary-maximum">
                      <div>
                        <dt>{t('maximumAnnualGross')}</dt>
                        <dd>{formatMoney(row.revision.salaryMaximum.maximumAnnualGross)}</dd>
                      </div>
                      {row.revision.input.maximumBonusRate !== undefined && (
                        <div>
                          <dt>{t('maximumBonus')}</dt>
                          <dd>
                            {formatMoney(row.revision.salaryMaximum.maximumBonus)} (
                            {new Intl.NumberFormat(numberLocale(), {
                              style: 'percent',
                              maximumFractionDigits: 6,
                            }).format(row.revision.input.maximumBonusRate as `${number}`)}
                            )
                          </dd>
                        </div>
                      )}
                    </dl>
                  )}
                </div>
                <div className="record-actions">
                  <RecordActions
                    onEdit={context.data ? () => setEditing({ id: row.id }) : undefined}
                    editLabel={
                      archived
                        ? t('finance:view')
                        : row.latestEffectiveFromMonth > activeMonth
                          ? t('editScheduled', { month: monthLabel(row.latestEffectiveFromMonth) })
                          : t('finance:edit')
                    }
                    onArchive={row.archivedFromMonth ? undefined : () => setArchiving(row)}
                    kind={income ? 'income' : 'commitment'}
                    userId={session.user.id}
                    id={row.id}
                    name={row.revision.input.name}
                    version={row.version}
                  />
                </div>
              </article>
            );
          })}
        </div>
      )}
      {rows.data && !rows.isPlaceholderData && (
        <Pagination
          page={page}
          pageSize={rows.data.pageSize}
          total={rows.data.total}
          onChange={setPage}
        />
      )}
      {editing && context.data && (
        <SourceEditor
          kind={kind}
          id={editing.id}
          recurrence={recurrence}
          onIncomeCreated={(savedRecurrence) => {
            if (savedRecurrence !== recurrence) {
              setRecurrence(savedRecurrence);
              setPage(1);
            }
          }}
          paymentDefaults={{
            frequency: frequency === 'all' ? 'monthly' : frequency,
            category: category || 'other',
          }}
          onPaymentSaved={(savedFrequency) => {
            if (frequency !== 'all') setFrequency(savedFrequency);
            setPage(1);
          }}
          userId={session.user.id}
          context={{
            month: activeMonth,
            today: activeMonth === context.data.month ? context.data.today : `${activeMonth}-01`,
          }}
          onClose={() => setEditing(null)}
        />
      )}
      {archiving && (
        <SourceArchive
          kind={kind}
          source={archiving}
          userId={session.user.id}
          month={activeMonth}
          onClose={() => setArchiving(null)}
        />
      )}
    </>
  );
}

function SourceArchive({
  kind,
  source,
  userId,
  month,
  onClose,
}: {
  kind: SourceKind;
  source: IncomeRecord | CommitmentRecord;
  userId: string;
  month: string;
  onClose: () => void;
}) {
  const { t } = useTranslation(['sources', 'finance']);
  const [fromMonth, setFromMonth] = useState(month);
  const archive = useMutation({
    mutationFn: async () => {
      const options = {
        params: { path: { id: source.id }, header: csrfHeaders() },
        body: { expectedVersion: source.version, archivedFromMonth: fromMonth },
      };
      requireSuccess(
        kind === 'income'
          ? await api.POST('/api/v1/income-sources/{id}/archive', options)
          : await api.POST('/api/v1/commitments/{id}/archive', options),
      );
    },
    onSuccess: async () => {
      onClose();
      if (kind === 'commitments') await refreshAssets(userId);
      else await queryClient.invalidateQueries({ queryKey: [kind, userId] });
    },
  });
  return (
    <ResourceDialog
      title={t('archiveTitle', { name: source.revision.input.name })}
      onClose={onClose}
      busy={archive.isPending}
    >
      <p className="form-intro">{t('archiveHint')}</p>
      <MonthPicker
        id="source-archive-month"
        fieldLabel={t('finance:effectiveMonth')}
        disabled={archive.isPending}
        month={fromMonth}
        onChange={setFromMonth}
      />
      {archive.isError && <FinanceError error={archive.error} />}
      <div className="dialog-actions">
        <Button variant="outline" disabled={archive.isPending} onClick={onClose}>
          {t('finance:cancel')}
        </Button>
        <Button disabled={!fromMonth || archive.isPending} onClick={() => archive.mutate()}>
          {t('finance:archive')}
        </Button>
      </div>
    </ResourceDialog>
  );
}
