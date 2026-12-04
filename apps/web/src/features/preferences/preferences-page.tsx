import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useOutletContext } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  activeLanguage,
  numberLocale,
  preference,
  savePreference,
  saveTheme,
  themePreference,
  type LocalePreference,
  type ThemePreference,
} from '../../i18n/preferences';
import { api } from '../../lib/api';
import { requireData, requireSuccess } from '../../lib/api-error';
import { csrfHeaders } from '../../lib/csrf';
import { ConnectionError, LoadingState } from '../../components/ui/feedback';
import { FinanceError } from '../finance/shared';
import type { Session } from '../auth/session';
import { currentSessionId, notifySessionChanged, sessionKey } from '../../app/query-client';

export function PreferencesPage() {
  const { t, i18n } = useTranslation('preferences');
  const session = useOutletContext<Session>();
  const client = useQueryClient();
  const [language, setLanguage] = useState(() => preference('language'));
  const [numbers, setNumbers] = useState(() => preference('numbers'));
  const [theme, setTheme] = useState(themePreference);
  const currency = useQuery({
    queryKey: ['workspace-currency', session.user.id],
    staleTime: 0,
    queryFn: async ({ signal }) =>
      requireData(await api.GET('/api/v1/financial-context/currency', { signal })),
  });
  const change = useMutation({
    mutationFn: async (value: Session['user']['currency']) => {
      if (!currency.data) throw new Error('Missing workspace settings');
      requireSuccess(
        await api.PUT('/api/v1/financial-context/currency', {
          body: { currency: value, expectedCurrency: currency.data.currency },
          params: { header: csrfHeaders() },
        }),
      );
      if (currentSessionId() !== session.sessionId) return;
      await client.cancelQueries({ queryKey: sessionKey });
      client.setQueryData<Session | null>(sessionKey, (previous) =>
        previous?.sessionId === session.sessionId
          ? { ...previous, user: { ...previous.user, currency: value } }
          : previous,
      );
      notifySessionChanged();
      await client.invalidateQueries({ queryKey: ['financial-context', session.user.id] });
    },
    onSettled: () =>
      client.invalidateQueries({ queryKey: ['workspace-currency', session.user.id] }),
  });
  return (
    <>
      <header className="private-page-heading">
        <p className="eyebrow">{t('shell:account')}</p>
        <h1>{t('title')}</h1>
      </header>
      <section className="planning-panel settings-panel">
        <h2>{t('appearance')}</h2>
        <p className="form-intro">{t('browserHint')}</p>
        <div className="form-field">
          <label htmlFor="theme">{t('theme')}</label>
          <select
            className="form-input"
            id="theme"
            value={theme}
            onChange={(event) => {
              const value = event.target.value as ThemePreference;
              saveTheme(value);
              setTheme(value);
            }}
          >
            <option value="auto">{t('systemTheme')}</option>
            <option value="light">{t('lightTheme')}</option>
            <option value="dark">{t('darkTheme')}</option>
          </select>
        </div>
      </section>
      <section className="planning-panel settings-panel">
        <h2>{t('languageAndFormat')}</h2>
        <div className="form-field">
          <label htmlFor="language">{t('language')}</label>
          <select
            className="form-input"
            id="language"
            value={language}
            onChange={(event) => {
              const value = event.target.value as LocalePreference;
              savePreference('language', value);
              setLanguage(value);
              void i18n.changeLanguage(activeLanguage());
            }}
          >
            <option value="auto">{t('browser')}</option>
            <option value="en-GB" lang="en">
              {t('english')}
            </option>
            <option value="es-ES" lang="es">
              {t('spanish')}
            </option>
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="numbers">{t('numbers')}</label>
          <select
            className="form-input"
            id="numbers"
            value={numbers}
            onChange={(event) => {
              const value = event.target.value as LocalePreference;
              savePreference('numbers', value);
              setNumbers(value);
            }}
          >
            <option value="auto">{t('followLanguage')}</option>
            <option value="en-GB">{t('point')}</option>
            <option value="es-ES">{t('comma')}</option>
          </select>
          <p className="field-hint" aria-live="polite">
            {t('example', {
              value: new Intl.NumberFormat(numberLocale(), { useGrouping: 'always' }).format(
                12345.67,
              ),
            })}
          </p>
        </div>
      </section>
      <section className="planning-panel settings-panel">
        <h2>{t('workspaceSettings')}</h2>
        {currency.isPending ? (
          <LoadingState />
        ) : currency.isError ? (
          <ConnectionError retry={() => void currency.refetch()} />
        ) : (
          <div className="form-field">
            <label htmlFor="currency">{t('currency')}</label>
            <select
              className="form-input"
              id="currency"
              value={currency.data.currency}
              disabled={!currency.data.editable || change.isPending}
              aria-describedby="currency-hint"
              onChange={(event) => change.mutate(event.target.value as Session['user']['currency'])}
            >
              <option value="EUR">{t('eur')}</option>
              <option value="USD">{t('usd')}</option>
            </select>
            <p className="field-hint" id="currency-hint">
              {t(currency.data.editable ? 'currencyHint' : 'currencyLocked')}
            </p>
          </div>
        )}
        {change.isError && <FinanceError error={change.error} />}
      </section>
    </>
  );
}
