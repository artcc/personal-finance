import { Select } from '../../components/ui/select';
import { useMemo, useState } from 'react';
import { useForm, useFieldArray, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { skipToken, useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  formatCalendarDate,
  formatTimestamp,
  installmentCalendarDate,
  monthLabel,
  monthOptions,
} from '../../i18n/dates';
import { monthPattern } from './workspace-month';
import { MonthPicker } from './month-picker';
import type { components } from '@personal-finance/api-client';
import { api } from '../../lib/api';
import { ApiError, requireData } from '../../lib/api-error';
import { csrfHeaders } from '../../lib/csrf';
import { queryClient } from '../../app/query-client';
import { Input } from '../../components/ui/input';
import { Button } from '../../components/ui/button';
import { ConnectionError, LoadingState } from '../../components/ui/feedback';
import { Field, FinanceError, Pagination, ResourceDialog } from './shared';
import { DestinationPicker } from './destination-picker';
import { RecordImageField } from './record-image';
import { incomeKinds, incomeKindLabels } from './income-kinds';
import { refreshAssets } from '../assets/asset-api';
import {
  decimalInput,
  formatMoney,
  moneyInput,
  parseDecimalInput,
  parseMoneyInput,
} from './presentation';

import {
  paymentCategories,
  type PaymentCategory,
  type PaymentFrequency,
} from './payment-categories';

export type IncomeRecord = components['schemas']['IncomeRecordDto'];
export type CommitmentRecord = components['schemas']['CommitmentRecordDto'];
type IncomeDefinition = components['schemas']['IncomeDefinitionDto'];
type CommitmentDefinition = components['schemas']['CommitmentDefinitionDto'];
export type SourceKind = 'income' | 'commitments';
type PaymentDefaults = { frequency: PaymentFrequency; category: PaymentCategory };
const baseSchema = z.object({
  name: z.string().trim().min(1, 'required').max(120, 'invalidInput'),
  effectiveFromMonth: z.string().regex(monthPattern, 'invalidMonth'),
  startsOn: z.iso.date({ error: 'invalidDate' }),
  endsOn: z.string(),
  accountId: z.uuid({ error: 'accountRequired' }),
  spaceId: z.string(),
  recurrence: z.enum(['monthly', 'annual', 'once']),
  receiptMonth: z.string().regex(/^(?:[1-9]|1[0-2])$/),
  incomeKind: z.enum(incomeKinds),
  incomeMethod: z.enum(['fixed', 'hourly']),
  netAmount: z.string(),
  netSalary: z.string(),
  annualGrossSalary: z.string(),
  maximumBonusRate: z.string(),
  base: z.string(),
  hourlyRate: z.string(),
  hours: z.string(),
  vatRate: z.string(),
  withholdingRate: z.string(),
  commissionRate: z.string(),
  commitmentKind: z.enum([
    'fixed',
    'subscription',
    'professional',
    'shared',
    'financing',
    'investment',
  ]),
  frequency: z.enum(['monthly', 'annual']),
  category: z.enum(paymentCategories),
  amount: z.string(),
  dueDay: z.string(),
  installments: z.array(z.object({ month: z.string(), day: z.string(), amount: z.string() })),
});
type Values = z.output<typeof baseSchema>;
type SourceRequest =
  | { kind: 'income'; input: IncomeDefinition; recurrence: 'monthly' | 'once' }
  | { kind: 'commitments'; input: CommitmentDefinition };

function requestFrom(values: Values, kind: SourceKind): SourceRequest {
  const shared = {
    name: values.name,
    effectiveFromMonth: values.effectiveFromMonth,
    startsOn: values.startsOn,
    endsOn: values.endsOn || null,
    destination: { accountId: values.accountId, spaceId: values.spaceId || null },
  };
  if (kind === 'income') {
    const salary = values.incomeKind === 'salary';
    const professional = values.incomeKind === 'professional';
    const hourly = professional && values.incomeMethod === 'hourly';
    return {
      kind,
      recurrence: values.recurrence === 'once' ? 'once' : 'monthly',
      input: {
        ...shared,
        kind: values.incomeKind,
        ...(values.recurrence === 'annual' && { annualReceiptMonth: Number(values.receiptMonth) }),
        ...(values.incomeKind === 'other' && { netAmount: parseMoneyInput(values.netAmount) }),
        netSalary: salary ? parseMoneyInput(values.netSalary) : null,
        ...(salary &&
          values.annualGrossSalary && {
            annualGrossSalary: parseMoneyInput(values.annualGrossSalary),
          }),
        ...(salary &&
          values.maximumBonusRate && {
            maximumBonusRate: parseDecimalInput(values.maximumBonusRate, true),
          }),
        base: professional && !hourly ? parseMoneyInput(values.base) : null,
        hourlyRate: hourly ? parseDecimalInput(values.hourlyRate) : null,
        hours: hourly ? parseDecimalInput(values.hours) : null,
        vatRate: professional ? parseDecimalInput(values.vatRate, true) : '0',
        withholdingRate: professional ? parseDecimalInput(values.withholdingRate, true) : '0',
        commissionRate: professional ? parseDecimalInput(values.commissionRate, true) : '0',
      },
    };
  }
  return {
    kind,
    input: {
      ...shared,
      kind: values.commitmentKind,
      category: values.category,
      frequency: values.frequency,
      amount: parseMoneyInput(values.amount),
      dueDay: values.frequency === 'monthly' && values.dueDay ? Number(values.dueDay) : null,
      installments:
        values.frequency === 'annual'
          ? values.installments.map((item) => ({
              month: Number(item.month),
              day: Number(item.day),
              amount: parseMoneyInput(item.amount),
            }))
          : [],
    },
  };
}

function defaults(
  context: { month: string; today: string },
  existing: IncomeRecord | CommitmentRecord | null,
  recurrence: 'monthly' | 'once',
  paymentDefaults?: PaymentDefaults,
): Values {
  const result: Values = {
    name: '',
    effectiveFromMonth: context.month,
    startsOn: context.today.startsWith(context.month) ? context.today : `${context.month}-01`,
    endsOn: '',
    accountId: '',
    spaceId: '',
    recurrence,
    receiptMonth: String(Number(context.month.slice(5))),
    incomeKind: 'salary',
    incomeMethod: 'fixed',
    netAmount: '',
    netSalary: '0',
    annualGrossSalary: '',
    maximumBonusRate: '',
    base: '0',
    hourlyRate: '',
    hours: '',
    vatRate: '0',
    withholdingRate: '0',
    commissionRate: '0',
    commitmentKind: 'fixed',
    frequency: paymentDefaults?.frequency ?? 'monthly',
    category: paymentDefaults?.category ?? 'other',
    amount: '0',
    dueDay: '',
    installments: [],
  };
  if (!existing) return result;
  const input = existing.revision.input;
  Object.assign(result, {
    name: input.name,
    effectiveFromMonth:
      existing.archivedFromMonth !== null &&
      (context.month >= existing.archivedFromMonth ||
        input.effectiveFromMonth >= existing.archivedFromMonth)
        ? input.effectiveFromMonth
        : input.effectiveFromMonth > context.month
          ? input.effectiveFromMonth
          : context.month,
    startsOn: input.startsOn,
    endsOn: input.endsOn ?? '',
    accountId: input.destination.accountId,
    spaceId: input.destination.spaceId ?? '',
  });
  if ('calculation' in existing) {
    const income = existing.revision.input;
    Object.assign(result, {
      recurrence: existing.recurrence,
      receiptMonth: String(income.annualReceiptMonth ?? Number(context.month.slice(5))),
      incomeKind: income.kind,
      incomeMethod: income.hourlyRate === null ? 'fixed' : 'hourly',
      netAmount: moneyInput(income.netAmount ?? null),
      netSalary: moneyInput(income.netSalary),
      annualGrossSalary: moneyInput(income.annualGrossSalary ?? null),
      maximumBonusRate: decimalInput(income.maximumBonusRate ?? null, true),
      base: moneyInput(income.base),
      hourlyRate: decimalInput(income.hourlyRate),
      hours: decimalInput(income.hours),
      vatRate: decimalInput(income.vatRate, true),
      withholdingRate: decimalInput(income.withholdingRate, true),
      commissionRate: decimalInput(income.commissionRate, true),
    });
    if (existing.oneOffMonth) result.effectiveFromMonth = existing.oneOffMonth;
  } else {
    const commitment = existing.revision.input;
    Object.assign(result, {
      commitmentKind: commitment.kind,
      category: commitment.category ?? 'other',
      frequency: commitment.frequency,
      amount: moneyInput(commitment.amount),
      dueDay: commitment.dueDay === null ? '' : String(commitment.dueDay),
      installments: commitment.installments.map((item) => ({
        month: String(item.month),
        day: String(item.day),
        amount: moneyInput(item.amount),
      })),
    });
  }
  return result;
}

function SalaryMaximum({ gross, rate, userId }: { gross: string; rate: string; userId: string }) {
  const { t } = useTranslation('sources');
  let terms: components['schemas']['SalaryTermsDto'] | null;
  try {
    terms = {
      annualGrossSalary: parseMoneyInput(gross),
      ...(rate && { maximumBonusRate: parseDecimalInput(rate, true) }),
    };
  } catch {
    // Incomplete or invalid input is handled by the corresponding form field.
    terms = null;
  }
  const preview = useQuery({
    queryKey: ['salary-maximum', userId, terms],
    queryFn: terms
      ? async ({ signal }) =>
          requireData(
            await api.POST('/api/v1/income/salary-terms/preview', {
              signal,
              params: { header: csrfHeaders() },
              body: terms,
            }),
          )
      : skipToken,
  });
  if (!terms) return null;
  if (preview.isError) return <FinanceError error={preview.error} />;
  return (
    <div className="field-grid" aria-busy={preview.isPending}>
      {rate && (
        <Field id="maximum-bonus" label={t('maximumBonus')}>
          <Input
            id="maximum-bonus"
            readOnly
            value={preview.data ? formatMoney(preview.data.maximumBonus) : ''}
          />
        </Field>
      )}
      <Field id="maximum-annual-gross" label={t('maximumAnnualGross')} hint={t('salaryTermsHint')}>
        <Input
          id="maximum-annual-gross"
          readOnly
          value={preview.data ? formatMoney(preview.data.maximumAnnualGross) : ''}
        />
      </Field>
    </div>
  );
}

export function SourceEditor({
  kind,
  id,
  userId,
  context,
  recurrence = 'monthly',
  paymentDefaults,
  onIncomeCreated,
  onPaymentSaved,
  onClose,
}: {
  kind: SourceKind;
  id: string | null;
  userId: string;
  context: { month: string; today: string };
  recurrence?: 'monthly' | 'once';
  paymentDefaults?: PaymentDefaults;
  onIncomeCreated?: (recurrence: 'monthly' | 'once') => void;
  onPaymentSaved?: (frequency: PaymentFrequency) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation('finance');
  const detail = useQuery({
    queryKey: [`${kind}-detail`, userId, id, context.month],
    enabled: id !== null,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async ({ signal }) => {
      if (!id) throw new ApiError('INVALID_FINANCIAL_INPUT');
      return kind === 'income'
        ? requireData(
            await api.GET('/api/v1/income-sources/{id}', {
              signal,
              params: { path: { id }, query: { month: context.month } },
            }),
          )
        : requireData(
            await api.GET('/api/v1/commitments/{id}', {
              signal,
              params: { path: { id }, query: { month: context.month } },
            }),
          );
    },
  });
  if (id && (detail.isPending || detail.isFetching))
    return (
      <ResourceDialog title={t('edit')} onClose={onClose}>
        <LoadingState />
      </ResourceDialog>
    );
  if (id && detail.isError)
    return (
      <ResourceDialog title={t('edit')} onClose={onClose}>
        <ConnectionError retry={() => void detail.refetch()} />
      </ResourceDialog>
    );
  return (
    <SourceForm
      kind={kind}
      userId={userId}
      context={context}
      existing={detail.data?.current ?? null}
      recurrence={recurrence}
      paymentDefaults={paymentDefaults}
      onIncomeCreated={onIncomeCreated}
      onPaymentSaved={onPaymentSaved}
      onClose={onClose}
    />
  );
}

function SourceForm({
  kind,
  userId,
  context,
  existing,
  recurrence,
  paymentDefaults,
  onIncomeCreated,
  onPaymentSaved,
  onClose,
}: {
  kind: SourceKind;
  userId: string;
  context: { month: string; today: string };
  existing: IncomeRecord | CommitmentRecord | null;
  recurrence: 'monthly' | 'once';
  paymentDefaults: PaymentDefaults | undefined;
  onIncomeCreated: ((recurrence: 'monthly' | 'once') => void) | undefined;
  onPaymentSaved: ((frequency: PaymentFrequency) => void) | undefined;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation(['finance', 'sources']);
  const months = monthOptions(i18n.resolvedLanguage);
  const [image, setImage] = useState(
    existing && 'image' in existing ? (existing.image ?? null) : null,
  );
  const [imageBusy, setImageBusy] = useState(false);
  const schema = useMemo(
    () =>
      baseSchema.superRefine((value, issue) => {
        const fail = (path: Array<string | number>, message: string) =>
          issue.addIssue({ code: 'custom', path, message });
        const parse = (field: keyof Values, money: boolean, percent = false) => {
          try {
            if (money) parseMoneyInput(String(value[field]));
            else parseDecimalInput(String(value[field]), percent);
          } catch {
            fail([field], money ? 'invalidMoney' : 'invalidDecimal');
          }
        };
        if (
          value.endsOn &&
          (!z.iso.date().safeParse(value.endsOn).success ||
            value.endsOn < value.startsOn ||
            value.endsOn.slice(0, 7) < value.effectiveFromMonth)
        )
          fail(['endsOn'], 'invalidDate');
        if (value.spaceId && !z.uuid().safeParse(value.spaceId).success)
          fail(['spaceId'], 'invalidInput');
        if (kind === 'income') {
          if (value.recurrence === 'once' && value.startsOn.slice(0, 7) > value.effectiveFromMonth)
            fail(['startsOn'], 'invalidDate');
          if (value.incomeKind === 'other') {
            parse('netAmount', true);
          } else if (value.incomeKind === 'salary') {
            parse('netSalary', true);
            if (value.annualGrossSalary) parse('annualGrossSalary', true);
            if (value.maximumBonusRate) {
              parse('maximumBonusRate', false, true);
              if (!value.annualGrossSalary) fail(['annualGrossSalary'], 'required');
            }
          } else {
            if (value.incomeMethod === 'fixed') parse('base', true);
            else {
              parse('hourlyRate', false);
              parse('hours', false);
            }
            parse('vatRate', false, true);
            parse('withholdingRate', false, true);
            parse('commissionRate', false, true);
          }
        } else {
          parse('amount', true);
          if (
            value.frequency === 'monthly' &&
            value.dueDay &&
            (!/^\d+$/.test(value.dueDay) || Number(value.dueDay) < 1 || Number(value.dueDay) > 31)
          )
            fail(['dueDay'], 'invalidDay');
          if (value.frequency === 'annual')
            value.installments.forEach((item, index) => {
              if (!/^\d+$/.test(item.month) || Number(item.month) < 1 || Number(item.month) > 12)
                fail(['installments', index, 'month'], 'invalidMonth');
              if (!/^\d+$/.test(item.day) || Number(item.day) < 1 || Number(item.day) > 31)
                fail(['installments', index, 'day'], 'invalidDay');
              try {
                parseMoneyInput(item.amount);
              } catch {
                fail(['installments', index, 'amount'], 'invalidMoney');
              }
            });
        }
      }),
    [kind],
  );
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: defaults(context, existing, recurrence, paymentDefaults),
  });
  const values = useWatch({ control: form.control });
  const installments = useFieldArray({ control: form.control, name: 'installments' });
  const save = useMutation({
    mutationFn: async (input: SourceRequest) => {
      if (input.kind === 'income') {
        const body = { input: input.input, image };
        if (!existing)
          return input.recurrence === 'once'
            ? requireData(
                await api.POST('/api/v1/income-entries', {
                  params: { header: csrfHeaders() },
                  body,
                }),
              )
            : requireData(
                await api.POST('/api/v1/income-sources', {
                  params: { header: csrfHeaders() },
                  body,
                }),
              );
        const options = {
          params: { path: { id: existing.id }, header: csrfHeaders() },
          body: { ...body, expectedVersion: existing.version },
        };
        return input.recurrence === 'once'
          ? requireData(await api.PATCH('/api/v1/income-entries/{id}', options))
          : requireData(await api.POST('/api/v1/income-sources/{id}/revisions', options));
      }
      return existing
        ? requireData(
            await api.POST('/api/v1/commitments/{id}/revisions', {
              params: { path: { id: existing.id }, header: csrfHeaders() },
              body: { input: input.input, expectedVersion: existing.version },
            }),
          )
        : requireData(
            await api.POST('/api/v1/commitments', {
              params: { header: csrfHeaders() },
              body: { input: input.input },
            }),
          );
    },
    onSuccess: async (_, request) => {
      onClose();
      if (!existing && request.kind === 'income') onIncomeCreated?.(request.recurrence);
      if (request.kind === 'commitments') onPaymentSaved?.(request.input.frequency);
      if (kind === 'commitments') await refreshAssets(userId);
      else await queryClient.invalidateQueries({ queryKey: [kind, userId] });
    },
  });
  const numeric = (
    name:
      | 'netAmount'
      | 'netSalary'
      | 'annualGrossSalary'
      | 'maximumBonusRate'
      | 'base'
      | 'hourlyRate'
      | 'hours'
      | 'vatRate'
      | 'withholdingRate'
      | 'commissionRate'
      | 'amount',
    label = t(`sources:${name}`),
  ) => (
    <Field id={name} label={label} error={form.formState.errors[name]?.message}>
      <Input id={name} inputMode="decimal" maxLength={32} {...form.register(name)} />
    </Field>
  );
  const managedKind = existing && 'managedKind' in existing ? existing.managedKind : null;
  const readOnly =
    existing !== null &&
    existing.archivedFromMonth !== null &&
    (context.month >= existing.archivedFromMonth ||
      existing.revision.input.effectiveFromMonth >= existing.archivedFromMonth);
  let title = t(kind === 'income' ? 'sources:createIncome' : 'sources:createCommitment');
  if (existing) {
    title =
      !readOnly && existing.latestEffectiveFromMonth > context.month
        ? t('sources:editScheduled', { month: monthLabel(existing.latestEffectiveFromMonth) })
        : existing.revision.input.name;
  } else if (
    kind === 'income' &&
    values.recurrence === 'once' &&
    values.effectiveFromMonth &&
    monthPattern.test(values.effectiveFromMonth)
  ) {
    title = t('sources:createOneOff', { month: monthLabel(values.effectiveFromMonth) });
  }
  return (
    <ResourceDialog title={title} onClose={onClose} busy={save.isPending || imageBusy} wide>
      <form
        noValidate
        onSubmit={form.handleSubmit((input) => save.mutate(requestFrom(input, kind)))}
      >
        <fieldset disabled={save.isPending || imageBusy || readOnly}>
          <div className="source-fields">
            {existing && <p className="form-intro">{t('sources:revisionHint')}</p>}
            <Field
              id="source-name"
              label={t('sources:name')}
              error={form.formState.errors.name?.message}
            >
              <Input id="source-name" required maxLength={120} {...form.register('name')} />
            </Field>
            {kind === 'income' ? (
              <>
                <RecordImageField
                  label={t('sources:incomeImage')}
                  icon="income"
                  image={image}
                  onChange={setImage}
                  onBusy={setImageBusy}
                />
                <div className="field-grid">
                  <Field id="income-kind" label={t('sources:kind')}>
                    <Select
                      id="income-kind"
                      {...form.register('incomeKind')}
                      options={incomeKinds.map((value) => ({
                        value,
                        label: t(`sources:${incomeKindLabels[value]}`),
                      }))}
                    />
                  </Field>
                  <fieldset disabled={existing !== null}>
                    <Field id="recurrence" label={t('sources:recurrence')}>
                      <Select
                        id="recurrence"
                        {...form.register('recurrence')}
                        options={[
                          { value: 'monthly', label: t('sources:monthly') },
                          { value: 'annual', label: t('sources:annual') },
                          { value: 'once', label: t('sources:once') },
                        ]}
                      />
                    </Field>
                  </fieldset>
                </div>
                {values.recurrence === 'annual' && (
                  <Field id="receipt-month" label={t('sources:receiptMonth')}>
                    <Select
                      id="receipt-month"
                      {...form.register('receiptMonth')}
                      preserveOrder
                      options={months}
                    />
                  </Field>
                )}
                {values.incomeKind === 'other' ? (
                  numeric('netAmount')
                ) : values.incomeKind === 'salary' ? (
                  <>
                    {numeric('netSalary')}
                    <div className="field-grid">
                      {numeric('annualGrossSalary')}
                      {numeric('maximumBonusRate')}
                    </div>
                    {values.annualGrossSalary && (
                      <SalaryMaximum
                        gross={values.annualGrossSalary}
                        rate={values.maximumBonusRate ?? ''}
                        userId={userId}
                      />
                    )}
                  </>
                ) : (
                  <>
                    <Field id="income-method" label={t('sources:incomeMethod')}>
                      <Select
                        id="income-method"
                        {...form.register('incomeMethod')}
                        options={[
                          { value: 'fixed', label: t('sources:fixedBase') },
                          { value: 'hourly', label: t('sources:hourlyBase') },
                        ]}
                      />
                    </Field>
                    {values.incomeMethod === 'fixed' ? (
                      numeric('base')
                    ) : (
                      <div className="field-grid">
                        {numeric('hourlyRate')}
                        {numeric('hours')}
                      </div>
                    )}
                    <div className="field-grid">
                      {numeric('vatRate')}
                      {numeric('withholdingRate')}
                      {numeric('commissionRate')}
                    </div>
                    <p className="field-hint">{t('sources:taxHint')}</p>
                  </>
                )}
              </>
            ) : (
              <>
                <div className="field-grid">
                  <fieldset disabled={managedKind !== null}>
                    <Field id="commitment-kind" label={t('sources:kind')}>
                      <Select
                        id="commitment-kind"
                        {...form.register('commitmentKind')}
                        options={(
                          [
                            'fixed',
                            'subscription',
                            'professional',
                            'shared',
                            'financing',
                            'investment',
                          ] as const
                        ).map((value) => ({ value, label: t(`sources:kinds.${value}`) }))}
                      />
                    </Field>
                  </fieldset>
                  <fieldset disabled={managedKind === 'financing'}>
                    <Field id="frequency" label={t('sources:frequency')}>
                      <Select
                        id="frequency"
                        {...form.register('frequency')}
                        options={[
                          { value: 'monthly', label: t('sources:monthly') },
                          { value: 'annual', label: t('sources:annual') },
                        ]}
                      />
                    </Field>
                  </fieldset>
                </div>
                <Field id="payment-category" label={t('sources:category')}>
                  <Select
                    id="payment-category"
                    {...form.register('category')}
                    options={paymentCategories.map((value) => ({
                      value,
                      label: t(`sources:categories.${value}`),
                    }))}
                  />
                </Field>
                {numeric(
                  'amount',
                  t(
                    values.frequency === 'annual'
                      ? 'sources:annualAmount'
                      : 'sources:monthlyAmount',
                  ),
                )}
                {values.frequency === 'monthly' && (
                  <Field
                    id="due-day"
                    label={t('sources:dueDay')}
                    hint={t('sources:optionalDueDay')}
                    error={form.formState.errors.dueDay?.message}
                  >
                    <Input
                      id="due-day"
                      inputMode="numeric"
                      maxLength={2}
                      {...form.register('dueDay')}
                    />
                  </Field>
                )}
              </>
            )}
            <h3 className="form-section-heading">{t('sources:validity')}</h3>
            <MonthPicker
              id="effective-month"
              fieldLabel={t('effectiveMonth')}
              error={form.formState.errors.effectiveFromMonth?.message}
              disabled={existing !== null && kind === 'income' && values.recurrence === 'once'}
              month={values.effectiveFromMonth ?? ''}
              onChange={(next) =>
                form.setValue('effectiveFromMonth', next, {
                  shouldDirty: true,
                  shouldValidate: true,
                })
              }
            />
            <div className="field-grid">
              <Field
                id="starts-on"
                label={t('sources:startsOn')}
                error={form.formState.errors.startsOn?.message}
              >
                <Input id="starts-on" type="date" required {...form.register('startsOn')} />
              </Field>
              <Field
                id="ends-on"
                label={t('sources:endsOn')}
                error={form.formState.errors.endsOn?.message}
              >
                <Input id="ends-on" type="date" {...form.register('endsOn')} />
              </Field>
            </div>
            <h3 className="form-section-heading">{t('sources:destination')}</h3>
            <DestinationPicker
              userId={userId}
              month={values.effectiveFromMonth || context.month}
              throughMonth={
                kind === 'income' && values.recurrence === 'once'
                  ? values.effectiveFromMonth
                  : values.endsOn?.slice(0, 7) || null
              }
              accountId={values.accountId ?? ''}
              spaceId={values.spaceId ?? ''}
              error={form.formState.errors.accountId?.message}
              onAccount={(value) => form.setValue('accountId', value, { shouldValidate: true })}
              onSpace={(value) => form.setValue('spaceId', value)}
            />
            {kind === 'commitments' && values.frequency === 'annual' && (
              <section>
                <h3 className="form-section-heading">{t('sources:installments')}</h3>
                <p className="field-hint">{t('sources:installmentHint')}</p>
                {installments.fields.map((item, index) => {
                  const schedule = values.installments?.[index];
                  const date = installmentCalendarDate(
                    values.effectiveFromMonth?.slice(0, 4) ?? '',
                    schedule?.month,
                    schedule?.day,
                  );
                  return (
                    <div className="installment-row" key={item.id}>
                      <Field
                        id={`installment-month-${index}`}
                        label={t('planning:month')}
                        error={form.formState.errors.installments?.[index]?.month?.message}
                      >
                        <Select
                          id={`installment-month-${index}`}
                          {...form.register(`installments.${index}.month`)}
                          placeholder="—"
                          preserveOrder
                          options={months}
                        />
                      </Field>
                      <Field
                        id={`installment-day-${index}`}
                        label={t('sources:day')}
                        error={form.formState.errors.installments?.[index]?.day?.message}
                      >
                        <Input
                          id={`installment-day-${index}`}
                          inputMode="numeric"
                          maxLength={2}
                          aria-describedby={date ? `installment-date-${index}` : undefined}
                          {...form.register(`installments.${index}.day`)}
                        />
                      </Field>
                      <Field
                        id={`installment-amount-${index}`}
                        label={t('sources:installmentAmount')}
                        error={form.formState.errors.installments?.[index]?.amount?.message}
                      >
                        <Input
                          id={`installment-amount-${index}`}
                          inputMode="decimal"
                          maxLength={32}
                          {...form.register(`installments.${index}.amount`)}
                        />
                      </Field>
                      <Button
                        variant="outline"
                        onClick={() => installments.remove(index)}
                        aria-label={t('sources:removeInstallment', { index: index + 1 })}
                      >
                        ×
                      </Button>
                      {date && (
                        <time
                          className="field-hint installment-date"
                          id={`installment-date-${index}`}
                          dateTime={date}
                        >
                          {formatCalendarDate(date)}
                        </time>
                      )}
                    </div>
                  );
                })}
                <Button
                  variant="outline"
                  disabled={installments.fields.length >= 24}
                  onClick={() => installments.append({ month: '', day: '', amount: '0' })}
                >
                  {t('sources:addInstallment')}
                </Button>
              </section>
            )}
          </div>
          {save.isError && <FinanceError error={save.error} />}
        </fieldset>
        {readOnly && <p className="record-status">{t('sources:readOnly')}</p>}
        <div className="dialog-actions">
          <Button variant="outline" disabled={save.isPending} onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button type="submit" disabled={readOnly || save.isPending || imageBusy}>
            {t(save.isPending ? 'saving' : 'save')}
          </Button>
        </div>
      </form>
      {existing && <RevisionHistory kind={kind} id={existing.id} userId={userId} />}
    </ResourceDialog>
  );
}

function RevisionHistory({ kind, id, userId }: { kind: SourceKind; id: string; userId: string }) {
  const { t } = useTranslation('sources');
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const history = useQuery({
    queryKey: [`${kind}-history`, userId, id, page],
    enabled: open,
    queryFn: async ({ signal }) =>
      kind === 'income'
        ? requireData(
            await api.GET('/api/v1/income-sources/{id}', {
              signal,
              params: { path: { id }, query: { page, pageSize: 10 } },
            }),
          )
        : requireData(
            await api.GET('/api/v1/commitments/{id}', {
              signal,
              params: { path: { id }, query: { page, pageSize: 10 } },
            }),
          ),
  });
  return (
    <details className="revision-history" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{t('history')}</summary>
      {!open ? null : history.isPending ? (
        <LoadingState />
      ) : history.isError ? (
        <FinanceError error={history.error} />
      ) : (
        <>
          <ul>
            {history.data.history.map((revision) => (
              <li key={revision.id}>
                <strong>{t('revision', { version: revision.version })}</strong>
                <span>{revision.input.name}</span>
                <span>
                  {t('effectiveSince', { month: monthLabel(revision.input.effectiveFromMonth) })}
                </span>
                <time dateTime={revision.createdAt}>
                  {t('planning:createdOn', { date: formatTimestamp(revision.createdAt, true) })}
                </time>
              </li>
            ))}
          </ul>
          <Pagination
            page={page}
            pageSize={history.data.pageSize}
            total={history.data.total}
            onChange={setPage}
          />
        </>
      )}
    </details>
  );
}
