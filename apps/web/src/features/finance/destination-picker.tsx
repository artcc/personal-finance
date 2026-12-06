import { Select } from '../../components/ui/select';
import { LoadingState } from '../../components/ui/feedback';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '../../lib/api';
import { requireData } from '../../lib/api-error';
import { Input } from '../../components/ui/input';
import { Field } from './shared';
import { monthLabel } from '../../i18n/dates';
import { monthPattern } from './workspace-month';

export function DestinationPicker({
  userId,
  month,
  throughMonth = month,
  accountId,
  spaceId,
  onAccount,
  onSpace,
  error,
}: {
  userId: string;
  month: string;
  throughMonth?: string | null | undefined;
  accountId: string;
  spaceId: string;
  onAccount: (id: string) => void;
  onSpace: (id: string) => void;
  error?: string | undefined;
}) {
  const { t } = useTranslation('finance');
  const [search, setSearch] = useState('');
  const unavailable = (archive: string | null) =>
    archive !== null && (!throughMonth || archive <= month || archive <= throughMonth);
  const archiveLabel = (archive: string) =>
    t(archive <= month ? 'archivedFrom' : 'archiveScheduled', { month: monthLabel(archive) });
  const accounts = useQuery({
    queryKey: ['destinations', userId, search, month],
    enabled: monthPattern.test(month),
    queryFn: async ({ signal }) =>
      requireData(
        await api.GET('/api/v1/accounts', {
          signal,
          params: { query: { pageSize: 100, includeArchived: 'true', q: search, month } },
        }),
      ),
  });
  const spaces = useQuery({
    queryKey: ['spaces', userId, accountId, 'picker', month],
    enabled: accountId !== '' && monthPattern.test(month),
    queryFn: async ({ signal }) =>
      requireData(
        await api.GET('/api/v1/accounts/{id}/spaces', {
          signal,
          params: {
            path: { id: accountId },
            query: { pageSize: 100, includeArchived: 'true', month },
          },
        }),
      ),
  });
  return (
    <div className="destination-fields">
      {(accounts.isLoading || spaces.isLoading) && <LoadingState />}
      <Field id="destination-search" label={t('searchAccount')}>
        <Input
          id="destination-search"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </Field>
      <div className="field-grid">
        <Field id="destination-account" label={t('account')} error={error}>
          <Select
            id="destination-account"
            value={accountId}
            required
            onChange={(event) => {
              onAccount(event.target.value);
              onSpace('');
            }}
            placeholder={t('chooseAccount')}
            options={[
              ...(accountId && !accounts.data?.items.some((item) => item.id === accountId)
                ? [{ value: accountId, label: t('currentDestination') }]
                : []),
              ...(accounts.data?.items ?? []).map((item) => ({
                value: item.id,
                label: [
                  item.name,
                  item.institution,
                  item.archivedFromMonth && archiveLabel(item.archivedFromMonth),
                ]
                  .filter(Boolean)
                  .join(' · '),
                disabled: unavailable(item.archivedFromMonth),
              })),
            ]}
          />
        </Field>
        <Field id="destination-space" label={t('space')}>
          <Select
            id="destination-space"
            disabled={!accountId || spaces.isPending}
            value={spaceId}
            onChange={(event) => onSpace(event.target.value)}
            options={[
              { value: '', label: t('directAccount') },
              ...(spaces.data?.items ?? []).map((item) => ({
                value: item.id,
                label: [item.name, item.archivedFromMonth && archiveLabel(item.archivedFromMonth)]
                  .filter(Boolean)
                  .join(' · '),
                disabled: unavailable(item.archivedFromMonth),
              })),
            ]}
          />
        </Field>
      </div>
      {(accounts.isError || spaces.isError) && (
        <p className="field-error" role="alert">
          {t('destinationLoadError')}
        </p>
      )}
      {accounts.data && accounts.data.total > accounts.data.items.length && (
        <p className="field-hint">{t('refineSearch')}</p>
      )}
    </div>
  );
}
