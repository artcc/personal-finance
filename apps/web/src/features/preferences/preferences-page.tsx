import { sortByLabel } from '../../i18n/options';
import { Select } from '../../components/ui/select';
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
  const languageNames = new Intl.DisplayNames(localeName, {
    type: 'language',
    languageDisplay: 'standard',
  });
  const languageOptions = locales.map((locale) => {
    const name = languageNames.of(locale) ?? locale;
    return { value: locale, label: name.charAt(0).toLocaleUpperCase(localeName) + name.slice(1) };
  });
  const currencyOptions = [
    { value: 'EUR', label: t('eur') },
    { value: 'USD', label: t('usd') },
    { value: 'GBP', label: t('gbp') },
    { value: 'PLN', label: t('pln') },
    { value: 'SEK', label: t('sek') },
  ];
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
  const sections = [
    {
      id: 'appearance',
      label: t('appearance'),
      content: (
        <>
          <p className="form-intro">{t('browserHint')}</p>
          <div className="form-field">
            <label htmlFor="theme">{t('theme')}</label>
            <Select
              id="theme"
              value={theme}
              onChange={(event) => {
                const value = event.target.value as ThemePreference;
                saveTheme(value);
                setTheme(value);
              }}
              options={[
                { value: 'auto', label: t('systemTheme') },
                { value: 'light', label: t('lightTheme') },
                { value: 'dark', label: t('darkTheme') },
              ]}
            />
          </div>
        </>
      ),
    },
    {
      id: 'languageAndFormat',
      label: t('languageAndFormat'),
      content: (
        <>
          <div className="form-field">
            <label htmlFor="language">{t('language')}</label>
            <Select
              id="language"
              value={language}
              onChange={(event) => {
                const value = event.target.value as LocalePreference;
                savePreference('language', value);
                setLanguage(value);
                void i18n.changeLanguage(activeLanguage());
              }}
              options={[{ value: 'auto', label: t('browser') }, ...languageOptions]}
            />
          </div>
          <div className="form-field">
            <label htmlFor="numbers">{t('numbers')}</label>
            <Select
              id="numbers"
              aria-describedby="number-example"
              value={numbers}
              onChange={(event) => {
                const value = event.target.value as LocalePreference;
                savePreference('numbers', value);
                setNumbers(value);
              }}
              options={[
                { value: 'auto', label: t('followLanguage') },
                { value: 'en-GB', label: t('point') },
                { value: 'es-ES', label: t('comma') },
                { value: 'fr-FR', label: t('spaceGrouping') },
              ]}
            />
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
            <Select
              id="dates"
              aria-describedby="date-example"
              value={dates}
              onChange={(event) => {
                const value = event.target.value as DateOrder;
                saveDatePreference(value);
                setDates(value);
              }}
              options={[
                { value: 'auto', label: t('followLanguage') },
                ...dateOrders.map((value) => ({
                  value,
                  label: formatCalendarDate('2026-12-31', localeName, value),
                })),
              ]}
            />
            <p id="date-example" className="field-hint" aria-live="polite">
              {t('example', { value: formatCalendarDate('2026-12-31') })}
            </p>
          </div>
        </>
      ),
    },
    {
      id: 'workspaceSettings',
      label: t('workspaceSettings'),
      content: (
        <>
          {currency.isPending ? (
            <LoadingState />
          ) : currency.isError ? (
            <ConnectionError retry={() => void currency.refetch()} />
          ) : (
            <div className="form-field">
              <label htmlFor="currency">{t('currency')}</label>
              <Select
                id="currency"
                value={currency.data.currency}
                disabled={!currency.data.editable || change.isPending}
                aria-describedby="currency-hint"
                onChange={(event) =>
                  change.mutate(event.target.value as Session['user']['currency'])
                }
                options={currencyOptions}
              />
              <p className="field-hint" id="currency-hint">
                {t(currency.data.editable ? 'currencyHint' : 'currencyLocked')}
              </p>
            </div>
          )}
          {change.isError && <FinanceError error={change.error} />}
        </>
      ),
    },
  ];
  return (
    <>
      <header className="private-page-heading">
        <h1>{t('title')}</h1>
      </header>
      {sortByLabel(sections, localeName).map(({ id, label, content }) => (
        <section key={id} className="planning-panel settings-panel">
          <h2>{label}</h2>
          {content}
        </section>
      ))}
    </>
  );
}
