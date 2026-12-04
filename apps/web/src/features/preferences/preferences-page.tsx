import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useOutletContext } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  activeLanguage,
  dateOrders,
  datePreference,
  locales,
  numberLocale,
  preference,
  savePreference,
  saveDatePreference,
  saveTheme,
  themePreference,
  type LocalePreference,
  type DateOrder,
  type ThemePreference,
} from '../../i18n/preferences';
import { formatCalendarDate } from '../../i18n/dates';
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
  const [dates, setDates] = useState(datePreference);
  const [theme, setTheme] = useState(themePreference);
  const localeName = i18n.resolvedLanguage ?? activeLanguage();
  const collator = new Intl.Collator(localeName);
  const languageNames = new Intl.DisplayNames(localeName, {
    type: 'language',
    languageDisplay: 'standard',
  });
  const languageOptions = locales
    .map((locale) => {
      const name = languageNames.of(locale) ?? locale;
      return { locale, label: name.charAt(0).toLocaleUpperCase(localeName) + name.slice(1) };
    })
    .sort((a, b) => collator.compare(a.label, b.label));
  const currencyOptions = [
    { value: 'EUR', label: t('eur') },
    { value: 'USD', label: t('usd') },
  ].sort((a, b) => collator.compare(a.label, b.label));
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
            {languageOptions.map(({ locale, label }) => (
              <option key={locale} value={locale}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="numbers">{t('numbers')}</label>
          <select
            className="form-input"
            id="numbers"
            aria-describedby="number-example"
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
            <option value="fr-FR">{t('spaceGrouping')}</option>
          </select>
          <p id="number-example" className="field-hint" aria-live="polite">
            {t('example', {
              value: new Intl.NumberFormat(numberLocale(), { useGrouping: 'always' }).format(
                12345.67,
              ),
            })}
          </p>
        </div>
        <div className="form-field">
          <label htmlFor="dates">{t('dates')}</label>
          <select
            className="form-input"
            id="dates"
            aria-describedby="date-example"
            value={dates}
            onChange={(event) => {
              const value = event.target.value as DateOrder;
              saveDatePreference(value);
              setDates(value);
            }}
          >
            <option value="auto">{t('followLanguage')}</option>
            {dateOrders.map((order) => (
              <option key={order} value={order}>
                {formatCalendarDate('2026-12-31', localeName, order)}
              </option>
            ))}
          </select>
          <p id="date-example" className="field-hint" aria-live="polite">
            {t('example', { value: formatCalendarDate('2026-12-31') })}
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
              {currencyOptions.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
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
