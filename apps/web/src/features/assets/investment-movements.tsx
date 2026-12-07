import { Select } from '../../components/ui/select';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useOutletContext, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api } from '../../lib/api';
import { ApiError, requireData } from '../../lib/api-error';
import { csrfHeaders } from '../../lib/csrf';
import { Input } from '../../components/ui/input';
import { Button } from '../../components/ui/button';
import { ActionMenu } from '../../components/ui/action-menu';
import { LoadingState, ConnectionError } from '../../components/ui/feedback';
import { Field, FinanceError, Pagination, ResourceDialog } from '../finance/shared';
import { useFinancialContext } from '../finance/use-financial-context';
import {
  decimalInput,
  formatMoney,
  formatUnitPrice,
  moneyInput,
  parseDecimalInput,
  parseMoneyInput,
} from '../finance/presentation';
import type { Session } from '../auth/session';
import type { Investment, Movement, AssetKind } from './asset-api';
import { refreshAssets } from './asset-api';
import { formatCalendarDate } from '../../i18n/dates';
import { useWorkspaceMonth, withMonth } from '../finance/workspace-month';
import { ReportDialog } from './record-dialogs';

export function InvestmentMovementsPage() {
  const { month } = useWorkspaceMonth();
  const { t, i18n } = useTranslation(['assets', 'finance']);
  const session = useOutletContext<Session>();
  const { id = '' } = useParams<{ id: string }>();
  const context = useFinancialContext(session.user.id);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<{ entry: Movement | null } | null>(null);
  const [voiding, setVoiding] = useState<Movement | null>(null);
  const [report, setReport] = useState(false);
  const [showReports, setShowReports] = useState(false);
  const investment = useQuery({
    queryKey: ['investment-detail', session.user.id, id],
    queryFn: async ({ signal }) =>
      requireData(await api.GET('/api/v1/investments/{id}', { signal, params: { path: { id } } })),
  });
  const entries = useQuery({
    queryKey: ['investment-entries', session.user.id, id, page],
    queryFn: async ({ signal }) =>
      requireData(
        await api.GET('/api/v1/investments/{id}/entries', {
          signal,
          params: { path: { id }, query: { page, pageSize: 20 } },
        }),
      ),
  });
  if (investment.isPending) return <LoadingState />;
  if (investment.isError) return <ConnectionError retry={() => void investment.refetch()} />;
  const record = investment.data;
  return (
    <>
      <header className="financial-page-heading">
        <div>
          <p className="eyebrow">{t('movements')}</p>
          <h1>{record.name}</h1>
          <p>{t('movementPageHint')}</p>
        </div>
        <div className="record-actions">
          <Button
            disabled={!context.data || Boolean(record.archivedFromMonth)}
            onClick={() => setEditing({ entry: null })}
          >
            {t('addMovement')}
          </Button>
          <ActionMenu
            name={record.name}
            actions={[
              {
                id: 'reportValuation',
                label: t('reportValuation'),
                run: context.data && !record.archivedFromMonth ? () => setReport(true) : undefined,
              },
            ]}
          />
        </div>
      </header>
      <Link to={withMonth('/investments', month)} className="back-link">
        {t('backInvestments')}
      </Link>
      <div className="asset-summary-strip">
        <span>
          {t('recordedIn')}
          <strong>{formatMoney(record.summary.moneyIn)}</strong>
        </span>
        <span>
          {t('recordedOut')}
          <strong>{formatMoney(record.summary.moneyOut)}</strong>
        </span>
        <span>
          {t('netCashFlow')}
          <strong>{formatMoney(record.summary.netCashFlow)}</strong>
        </span>
        {record.summary.units !== null && (
          <span>
            {t('units')}
            <strong>{decimalInput(record.summary.units)}</strong>
          </span>
        )}
        {record.mode === 'units' && (
          <span>
            {t('averagePurchasePrice')}
            <strong>
              {record.summary.averagePurchasePrice === null
                ? t('noPurchases')
                : formatUnitPrice(
                    record.summary.averagePurchasePrice,
                    record.summary.moneyIn.currency,
                  )}
            </strong>
          </span>
        )}
      </div>
      {record.summary.openingCapitalUnknown && (
        <p className="record-status">{t('partialCapital')}</p>
      )}
      <p className="field-hint">{t('cashFlowHint')}</p>
      {entries.isPending ? (
        <LoadingState />
      ) : entries.isError ? (
        <ConnectionError retry={() => void entries.refetch()} />
      ) : (
        <section className="planning-panel">
          <h2>{t('movements')}</h2>
          {entries.data.items.length === 0 && <p className="form-intro">{t('noMovements')}</p>}
          <div className="asset-table-wrap">
            <table className="asset-table">
              <thead>
                <tr>
                  <th>{t('date')}</th>
                  <th>{t('movementKind')}</th>
                  <th className="amount-column">{t('amount')}</th>
                  {record.mode === 'units' && <th>{t('movementUnits')}</th>}
                  <th>{t('status')}</th>
                  <th>{t('actions')}</th>
                </tr>
              </thead>
              <tbody>
                {entries.data.items.map((entry) => (
                  <tr key={entry.id}>
                    <td data-label={t('date')}>
                      <time dateTime={entry.date}>
                        {formatCalendarDate(entry.date, i18n.resolvedLanguage)}
                      </time>
                    </td>
                    <td data-label={t('movementKind')}>{t(`movementKinds.${entry.kind}`)}</td>
                    <td className="amount-column" data-label={t('amount')}>
                      {entry.amount === null ? t('unknown') : formatMoney(entry.amount)}
                    </td>
                    {record.mode === 'units' && (
                      <td data-label={t('movementUnits')}>
                        {entry.quantity === null ? t('unknown') : decimalInput(entry.quantity)}
                      </td>
                    )}
                    <td data-label={t('status')}>
                      {t(entry.voidedAt ? 'voided' : entry.replacesId ? 'corrected' : 'recorded')}
                      {entry.note && <small>{entry.note}</small>}
                      {entry.voidReason && <small>{entry.voidReason}</small>}
                    </td>
                    <td data-label={t('actions')}>
                      <div className="record-actions">
                        <Button
                          variant="outline"
                          disabled={
                            Boolean(record.archivedFromMonth) ||
                            entry.voidedAt !== null ||
                            !context.data
                          }
                          onClick={() => setEditing({ entry })}
                        >
                          {t('correct')}
                        </Button>
                        <Button
                          variant="outline"
                          disabled={Boolean(record.archivedFromMonth) || entry.voidedAt !== null}
                          onClick={() => setVoiding(entry)}
                        >
                          {t('void')}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            pageSize={entries.data.pageSize}
            total={entries.data.total}
            onChange={setPage}
          />
        </section>
      )}
      <details
        className="revision-history"
        onToggle={(event) => setShowReports(event.currentTarget.open)}
      >
        <summary>{t('valuationHistory')}</summary>
        {showReports && <AmountReports kind="investments" id={id} userId={session.user.id} />}
      </details>
      {editing && context.data && (
        <MovementEditor
          record={record}
          existing={editing.entry}
          userId={session.user.id}
          today={context.data.today}
          onClose={() => setEditing(null)}
        />
      )}
      {voiding && (
        <VoidMovement
          record={record}
          entry={voiding}
          userId={session.user.id}
          onClose={() => setVoiding(null)}
        />
      )}
      {report && context.data && (
        <ReportDialog
          kind="investments"
          record={record}
          userId={session.user.id}
          today={context.data.today}
          onClose={() => setReport(false)}
        />
      )}
    </>
  );
}

export function MovementEditor({
  record,
  existing,
  contributionOnly = false,
  userId,
  today,
  onClose,
}: {
  record: Investment;
  existing: Movement | null;
  contributionOnly?: boolean;
  userId: string;
  today: string;
  onClose: () => void;
}) {
  const { t } = useTranslation(['assets', 'finance']);
  const units = record.mode === 'units';
  const [expectedVersion] = useState(record.version);
  const schema = z
    .object({
      date: z.iso.date({ error: 'invalidRecordDate' }),
      kind: z.enum(['opening', 'contribution', 'withdrawal', 'buy', 'sell']),
      quantity: z.string(),
      amount: z.string(),
      note: z.string().max(500, 'invalidInput'),
      reason: z.string().max(500, 'invalidInput'),
      unknownCapital: z.boolean(),
    })
    .superRefine((value, context) => {
      if (value.date > today)
        context.addIssue({ code: 'custom', path: ['date'], message: 'invalidRecordDate' });
      if (units)
        try {
          parseDecimalInput(value.quantity);
        } catch {
          context.addIssue({ code: 'custom', path: ['quantity'], message: 'invalidDecimal' });
        }
      if (!(units && value.kind === 'opening' && value.unknownCapital))
        try {
          parseMoneyInput(value.amount);
        } catch {
          context.addIssue({ code: 'custom', path: ['amount'], message: 'invalidMoney' });
        }
      if (existing && !value.reason.trim())
        context.addIssue({ code: 'custom', path: ['reason'], message: 'required' });
    });
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      date: existing?.date ?? today,
      kind: existing?.kind ?? (units ? 'buy' : 'contribution'),
      quantity: decimalInput(existing?.quantity ?? null),
      amount: moneyInput(existing?.amount ?? null),
      note: existing?.note ?? '',
      reason: '',
      unknownCapital: existing?.kind === 'opening' && existing.amount === null,
    },
  });
  const watched = useWatch({ control: form.control });
  const dateLabels = { buy: 'purchaseDate', sell: 'saleDate' } as const;
  const dateLabel =
    watched.kind === 'buy' || watched.kind === 'sell' ? dateLabels[watched.kind] : 'date';
  const save = useMutation({
    mutationFn: async (values: z.output<typeof schema>) => {
      const input = {
        date: values.date,
        kind: values.kind,
        quantity: units ? parseDecimalInput(values.quantity) : null,
        amount:
          units && values.kind === 'opening' && values.unknownCapital
            ? null
            : parseMoneyInput(values.amount),
        note: values.note.trim() || null,
      };
      return existing
        ? requireData(
            await api.POST('/api/v1/investments/{id}/entries/{entryId}/correct', {
              params: { path: { id: record.id, entryId: existing.id }, header: csrfHeaders() },
              body: { expectedVersion, input, reason: values.reason },
            }),
          )
        : requireData(
            await api.POST('/api/v1/investments/{id}/entries', {
              params: { path: { id: record.id }, header: csrfHeaders() },
              body: { expectedVersion, input },
            }),
          );
    },
    onSuccess: async () => {
      onClose();
      await refreshAssets(userId);
    },
  });
  const kinds = units
    ? (['buy', 'sell', 'opening'] as const)
    : (['contribution', 'withdrawal', 'opening'] as const);
  return (
    <ResourceDialog
      title={t(contributionOnly ? 'addContribution' : existing ? 'correctMovement' : 'addMovement')}
      busy={save.isPending}
      onClose={onClose}
    >
      <form noValidate onSubmit={form.handleSubmit((values) => save.mutate(values))}>
        <fieldset disabled={save.isPending}>
          {!contributionOnly && (
            <fieldset disabled={existing?.kind === 'opening'}>
              <Field id="movement-kind" label={t('movementKind')}>
                <Select
                  id="movement-kind"
                  {...form.register('kind')}
                  options={kinds
                    .filter(
                      (value) => !existing || existing.kind === 'opening' || value !== 'opening',
                    )
                    .map((value) => ({ value, label: t(`movementKinds.${value}`) }))}
                />
              </Field>
            </fieldset>
          )}
          <Field
            id="movement-date"
            label={t(dateLabel)}
            error={form.formState.errors.date?.message}
          >
            <Input id="movement-date" type="date" max={today} {...form.register('date')} />
          </Field>
          {units && (
            <Field
              id="movement-quantity"
              label={t('movementUnits')}
              error={form.formState.errors.quantity?.message}
            >
              <Input
                id="movement-quantity"
                inputMode="decimal"
                maxLength={32}
                {...form.register('quantity')}
              />
            </Field>
          )}
          {units && watched.kind === 'opening' && (
            <label className="checkbox-field">
              <input type="checkbox" {...form.register('unknownCapital')} />
              {t('unknownOpeningCapital')}
            </label>
          )}
          {!(units && watched.kind === 'opening' && watched.unknownCapital) && (
            <Field
              id="movement-amount"
              label={t('amount')}
              error={form.formState.errors.amount?.message}
              hint={t('movementAmountHint')}
            >
              <Input
                id="movement-amount"
                inputMode="decimal"
                maxLength={32}
                {...form.register('amount')}
              />
            </Field>
          )}
          <Field id="movement-note" label={t('note')}>
            <textarea
              id="movement-note"
              className="form-input"
              rows={2}
              maxLength={500}
              {...form.register('note')}
            />
          </Field>
          {existing && (
            <Field
              id="movement-reason"
              label={t('correctionReason')}
              error={form.formState.errors.reason?.message}
            >
              <textarea
                id="movement-reason"
                className="form-input"
                maxLength={500}
                required
                {...form.register('reason')}
              />
            </Field>
          )}
          {save.isError && <FinanceError error={save.error} />}
          <div className="dialog-actions">
            <Button variant="outline" onClick={onClose}>
              {t('finance:cancel')}
            </Button>
            <Button type="submit">{t('finance:save')}</Button>
          </div>
        </fieldset>
      </form>
    </ResourceDialog>
  );
}

function VoidMovement({
  record,
  entry,
  userId,
  onClose,
}: {
  record: Investment;
  entry: Movement;
  userId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation(['assets', 'finance']);
  const [expectedVersion] = useState(record.version);
  const schema = z.object({
    reason: z.string().trim().min(1, 'required').max(500, 'invalidInput'),
  });
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { reason: '' },
  });
  const change = useMutation({
    mutationFn: async (values: z.output<typeof schema>) =>
      requireData(
        await api.POST('/api/v1/investments/{id}/entries/{entryId}/void', {
          params: { path: { id: record.id, entryId: entry.id }, header: csrfHeaders() },
          body: { expectedVersion, reason: values.reason },
        }),
      ),
    onSuccess: async () => {
      onClose();
      await refreshAssets(userId);
    },
  });
  return (
    <ResourceDialog title={t('voidMovement')} onClose={onClose} busy={change.isPending}>
      <p className="form-intro">{t('voidHint')}</p>
      <form noValidate onSubmit={form.handleSubmit((values) => change.mutate(values))}>
        <fieldset disabled={change.isPending}>
          <Field
            id="void-reason"
            label={t('correctionReason')}
            error={form.formState.errors.reason?.message}
          >
            <textarea
              id="void-reason"
              className="form-input"
              required
              maxLength={500}
              {...form.register('reason')}
            />
          </Field>
          {change.isError && <FinanceError error={change.error} />}
          <div className="dialog-actions">
            <Button variant="outline" onClick={onClose}>
              {t('finance:cancel')}
            </Button>
            <Button type="submit">{t('void')}</Button>
          </div>
        </fieldset>
      </form>
    </ResourceDialog>
  );
}

export function AmountReports({
  kind,
  id,
  userId,
}: {
  kind: AssetKind;
  id: string;
  userId: string;
}) {
  const { t, i18n } = useTranslation(['assets', 'finance']);
  const [page, setPage] = useState(1);
  const reports = useQuery({
    queryKey: ['asset-reports', userId, kind, id, page],
    queryFn: async ({ signal }) => {
      const options = { signal, params: { path: { id }, query: { page, pageSize: 20 } } };
      return kind === 'financing'
        ? requireData(await api.GET('/api/v1/financings/{id}/balances', options))
        : requireData(await api.GET('/api/v1/investments/{id}/valuations', options));
    },
  });
  return reports.isPending ? (
    <LoadingState />
  ) : reports.isError ? (
    <ConnectionError retry={() => void reports.refetch()} />
  ) : (
    <>
      <table className="asset-table">
        <thead>
          <tr>
            <th>{t(kind === 'financing' ? 'debtDate' : 'valuationAsOf')}</th>
            <th className="amount-column">
              {t(kind === 'financing' ? 'debtAmount' : 'valuationAmount')}
            </th>
          </tr>
        </thead>
        <tbody>
          {reports.data.items.map((item) => (
            <tr key={item.id}>
              <td>{formatCalendarDate(item.asOf, i18n.resolvedLanguage)}</td>
              <td className="amount-column">{formatMoney(item.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {reports.data.total === 0 && (
        <p className="field-hint">{t(kind === 'financing' ? 'noDebtReports' : 'noValuations')}</p>
      )}
      <Pagination
        page={page}
        pageSize={reports.data.pageSize}
        total={reports.data.total}
        onChange={setPage}
      />
    </>
  );
}

export function FinancingReportsPage() {
  const { month } = useWorkspaceMonth();
  const { t } = useTranslation('assets');
  const { id = '' } = useParams<{ id: string }>();
  const session = useOutletContext<Session>();
  const financing = useQuery({
    queryKey: ['financing', session.user.id, id],
    queryFn: async ({ signal }) => {
      if (!id) throw new ApiError('FINANCING_NOT_FOUND');
      return requireData(
        await api.GET('/api/v1/financings/{id}', { signal, params: { path: { id } } }),
      );
    },
  });
  return (
    <>
      <header className="private-page-heading">
        <p className="eyebrow">{t('reports')}</p>
        <h1>{financing.data?.name ?? t('financingTitle')}</h1>
        <p>{t('debtHint')}</p>
      </header>
      <Link className="back-link" to={withMonth('/financing', month)}>
        {t('backFinancing')}
      </Link>
      <section className="planning-panel">
        <AmountReports kind="financing" id={id} userId={session.user.id} />
      </section>
    </>
  );
}
