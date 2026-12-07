import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useOutletContext } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { components } from '@personal-finance/api-client';
import { ActionMenu } from '../../components/ui/action-menu';
import { Button } from '../../components/ui/button';
import { ConnectionError, LoadingState } from '../../components/ui/feedback';
import { Input } from '../../components/ui/input';
import { Select } from '../../components/ui/select';
import { formatCalendarDate, lastDayOfMonth, monthLabel } from '../../i18n/dates';
import { api } from '../../lib/api';
import { requireData, requireSuccess } from '../../lib/api-error';
import { csrfHeaders } from '../../lib/csrf';
import type { Session } from '../auth/session';
import { MonthPicker } from '../finance/month-picker';
import { formatMoney, moneyInput, parseMoneyInput } from '../finance/presentation';
import { RecordHeading } from '../finance/record-image';
import { RecordViewSwitch } from '../finance/record-display';
import { SectionTotals } from '../finance/section-totals';
import { Field, FinanceError, Pagination, ResourceDialog } from '../finance/shared';
import { useFinancialContext } from '../finance/use-financial-context';
import { useRecordView } from '../finance/use-record-view';
import { useWorkspaceMonth } from '../finance/workspace-month';

type Expense = components['schemas']['ExpenseRecordDto'];
const categories = [
  'clothing',
  'school',
  'fuel',
  'gifts',
  'groceries',
  'health',
  'housing',
  'leisure',
  'other',
  'personalCare',
  'pets',
  'restaurants',
  'transport',
  'travel',
  'vehicleMaintenance',
] as const satisfies readonly Expense['category'][];
const expenseFormFields = z.object({
  name: z.string().trim().min(1, 'required').max(120),
  category: z.enum(categories),
  amount: z.string().transform((value, ctx) => {
    try {
      const amount = parseMoneyInput(value);
      if (amount.minorUnits !== '0') return amount;
    } catch {
      /* Report a localized field error for invalid money. */
    }
    ctx.addIssue({ code: 'custom', message: 'positiveMoney' });
    return z.NEVER;
  }),
});
type Dialog = { action: 'add' } | { action: 'edit' | 'delete'; row: Expense };

function ExpenseDialog({
  dialog,
  month,
  today,
  userId,
  close,
}: {
  dialog: Dialog;
  month: string;
  today: string;
  userId: string;
  close: () => void;
}) {
  const { t, i18n } = useTranslation(['expenses', 'finance', 'sources']);
  const client = useQueryClient();
  const row = 'row' in dialog ? dialog.row : null;
  const firstDay = `${month}-01`;
  const lastDay = month === today.slice(0, 7) ? today : lastDayOfMonth(month);
  const defaultDate = `${month}-${today.slice(8)}`;
  const allowUndated = row?.date === null;
  const schema = expenseFormFields
    .extend({
      date: z
        .string()
        .refine(
          (value) =>
            (allowUndated && value === '') ||
            (z.iso.date().safeParse(value).success && value >= firstDay && value <= lastDay),
          'invalidRecordDate',
        ),
    })
    .transform(({ date, ...fields }) => ({ ...fields, ...(date && { date }) }));
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: row?.name ?? '',
      amount: moneyInput(row?.amount ?? null),
      category: row?.category ?? 'other',
      date: row ? (row.date ?? '') : defaultDate > lastDay ? lastDay : defaultDate,
    },
  });
  const category = useWatch({ control: form.control, name: 'category' });
  const write = useMutation({
    mutationFn: async (fields: z.output<typeof schema> | null) => {
      const header = csrfHeaders();
      if (dialog.action === 'delete') {
        requireSuccess(
          await api.DELETE('/api/v1/expenses/{id}', {
            params: { path: { id: dialog.row.id }, header },
            body: { expectedVersion: dialog.row.version },
          }),
        );
      } else if (fields && dialog.action === 'edit') {
        requireSuccess(
          await api.PATCH('/api/v1/expenses/{id}', {
            params: { path: { id: dialog.row.id }, header },
            body: { ...fields, expectedVersion: dialog.row.version },
          }),
        );
      } else if (fields) {
        requireSuccess(
          await api.POST('/api/v1/expenses', { params: { header }, body: { ...fields, month } }),
        );
      }
    },
    onSuccess: close,
    onSettled: () =>
      client.invalidateQueries({ predicate: (query) => query.queryKey[1] === userId }),
  });
  const deleting = dialog.action === 'delete';
  const errors = form.formState.errors;
  const title =
    dialog.action === 'add' ? t('add') : `${t(`finance:${dialog.action}`)} · ${row?.name}`;
  return (
    <ResourceDialog
      title={`${title} · ${monthLabel(month, i18n.language)}`}
      onClose={close}
      busy={write.isPending}
    >
      <form
        noValidate
        onSubmit={
          deleting
            ? (event) => {
                event.preventDefault();
                write.mutate(null);
              }
            : form.handleSubmit((values) => write.mutate(values))
        }
      >
        {deleting ? (
          <p>{t('finance:deleteHint')}</p>
        ) : (
          <fieldset disabled={write.isPending}>
            <Field label={t('sources:name')} id="expense-name" error={errors.name?.message}>
              <Input id="expense-name" maxLength={120} {...form.register('name')} />
            </Field>
            <Field
              label={t('sources:category')}
              id="expense-category"
              error={errors.category?.message}
            >
              <Select
                id="expense-category"
                leadingIcon={category}
                {...form.register('category')}
                options={categories.map((value) => ({ value, label: t(`categories.${value}`) }))}
              />
            </Field>
            <Field label={t('spent')} id="expense-amount" error={errors.amount?.message}>
              <Input id="expense-amount" inputMode="decimal" {...form.register('amount')} />
            </Field>
            <Field label={t('assets:date')} id="expense-date" error={errors.date?.message}>
              <Input
                id="expense-date"
                type="date"
                min={firstDay}
                max={lastDay}
                required={!allowUndated}
                {...form.register('date')}
              />
            </Field>
          </fieldset>
        )}
        {write.isError && <FinanceError error={write.error} />}
        <div className="dialog-actions">
          <Button variant="outline" disabled={write.isPending} onClick={close}>
            {t('finance:cancel')}
          </Button>
          <Button type="submit" disabled={write.isPending}>
            {t(deleting ? 'finance:delete' : 'finance:save')}
          </Button>
        </div>
      </form>
    </ResourceDialog>
  );
}

export function ExpensesPage() {
  const session = useOutletContext<Session>();
  const userId = session.user.id;
  const { t } = useTranslation(['expenses', 'finance', 'shell']);
  const { month, setMonth } = useWorkspaceMonth();
  const context = useFinancialContext(userId);
  const activeMonth = month || context.data?.month || '';
  const view = useRecordView();
  const [location, setLocation] = useState({ month: '', page: 1 });
  const page = location.month === activeMonth ? location.page : 1;
  const [dialog, setDialog] = useState<(Dialog & { month: string }) | null>(null);
  const rows = useQuery({
    queryKey: ['expenses', userId, activeMonth, page],
    enabled: Boolean(activeMonth),
    queryFn: async ({ signal }) =>
      requireData(
        await api.GET('/api/v1/expenses', {
          signal,
          params: { query: { month: activeMonth, page } },
        }),
      ),
  });
  const future = !!context.data && activeMonth > context.data.month;
  const add = (
    <Button
      disabled={!context.data || future}
      onClick={() => setDialog({ action: 'add', month: activeMonth })}
    >
      {t('add')}
    </Button>
  );
  return (
    <>
      <header className="financial-page-heading">
        <div>
          <h1>{t('shell:expenses')}</h1>
          <p>{t('description')}</p>
        </div>
        {add}
      </header>
      <div className="data-toolbar">
        <MonthPicker
          month={activeMonth}
          disabled={!activeMonth}
          onChange={setMonth}
          allowCurrentMonth
        />
      </div>
      <div className="record-display">
        <RecordViewSwitch {...view} />
      </div>
      {context.isError && <ConnectionError retry={() => void context.refetch()} />}
      {rows.isError ? (
        <ConnectionError retry={() => void rows.refetch()} />
      ) : rows.data ? (
        <>
          <SectionTotals metrics={[{ label: t('spent'), value: rows.data.totalSpent }]} />
          {rows.data.total === 0 ? (
            <section className="data-empty">
              <h2>{t('empty')}</h2>
              <p>{t(future ? 'future' : 'emptyHint')}</p>
              {!future && add}
            </section>
          ) : (
            <div className={`source-list records--${view.view}`}>
              {rows.data.items.map((row) => (
                <article key={row.id} className="source-card">
                  <RecordHeading
                    icon={row.category}
                    title={row.name}
                    description={[
                      t(`categories.${row.category}`),
                      row.date && formatCalendarDate(row.date),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  />
                  <div className="source-card-value">
                    <strong>{formatMoney(row.amount)}</strong>
                  </div>
                  <div className="record-actions">
                    <ActionMenu
                      name={row.name}
                      actions={[
                        {
                          id: 'edit',
                          label: t('finance:edit'),
                          run: context.data
                            ? () => setDialog({ action: 'edit', row, month: activeMonth })
                            : undefined,
                        },
                        {
                          id: 'delete',
                          label: t('finance:delete'),
                          run: context.data
                            ? () => setDialog({ action: 'delete', row, month: activeMonth })
                            : undefined,
                        },
                      ]}
                    />
                  </div>
                </article>
              ))}
            </div>
          )}
          <Pagination
            page={page}
            pageSize={rows.data.pageSize}
            total={rows.data.total}
            onChange={(next) => setLocation({ month: activeMonth, page: next })}
          />
        </>
      ) : (
        (!context.isError || activeMonth) && <LoadingState />
      )}
      {dialog && context.data && dialog.month === activeMonth && (
        <ExpenseDialog
          dialog={dialog}
          month={activeMonth}
          today={context.data.today}
          userId={userId}
          close={() => setDialog(null)}
        />
      )}
    </>
  );
}
