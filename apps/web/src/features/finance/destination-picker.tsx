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
  onLabel,
}: {
  userId: string;
  month: string;
  throughMonth?: string | null | undefined;
  accountId: string;
  spaceId: string;
  onAccount: (id: string) => void;
  onSpace: (id: string) => void;
  error?: string | undefined;
  onLabel?: ((label: string) => void) | undefined;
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
          <select
            id="destination-account"
            className="form-input"
            value={accountId}
            required
            onChange={(event) => {
              onAccount(event.target.value);
              onSpace('');
              onLabel?.(
                accounts.data?.items.find((item) => item.id === event.target.value)?.name ??
                  t('currentDestination'),
              );
            }}
          >
            <option value="">{t(accounts.isPending ? 'loading' : 'chooseAccount')}</option>
            {accountId && !accounts.data?.items.some((item) => item.id === accountId) && (
              <option value={accountId}>{t('currentDestination')}</option>
            )}
            {accounts.data?.items.map((item) => (
              <option key={item.id} value={item.id} disabled={unavailable(item.archivedFromMonth)}>
                {item.name}
                {item.institution ? ` · ${item.institution}` : ''}
                {item.archivedFromMonth && ` · ${archiveLabel(item.archivedFromMonth)}`}
              </option>
            ))}
          </select>
        </Field>
        <Field id="destination-space" label={t('space')}>
          <select
            id="destination-space"
            className="form-input"
            disabled={!accountId || spaces.isPending}
            value={spaceId}
            onChange={(event) => {
              onSpace(event.target.value);
              const account =
                accounts.data?.items.find((item) => item.id === accountId)?.name ??
                t('currentDestination');
              const space = spaces.data?.items.find((item) => item.id === event.target.value)?.name;
              onLabel?.(space ? `${account} / ${space}` : account);
            }}
          >
            <option value="">{t('directAccount')}</option>
            {spaces.data?.items.map((item) => (
              <option key={item.id} value={item.id} disabled={unavailable(item.archivedFromMonth)}>
                {item.name}
                {item.archivedFromMonth && ` · ${archiveLabel(item.archivedFromMonth)}`}
              </option>
            ))}
          </select>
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
