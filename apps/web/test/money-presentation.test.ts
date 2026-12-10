import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BudgetChart } from '../src/features/planning/planning-charts';
import { RecurringExpenses } from '../src/features/planning/recurring-expenses';
import * as preferences from '../src/i18n/preferences';
import {
  formatCalendarDate,
  installmentCalendarDate,
  monthLabel,
  monthOptions,
} from '../src/i18n/dates';
import { sortByLabel } from '../src/i18n/options';
import { queryClient, sessionKey } from '../src/app/query-client';
import { readdirSync, readFileSync } from 'node:fs';
import {
  decimalInput,
  formatMoneyShare,
  formatMoney,
  formatUnitPrice,
  parseDecimalInput,
  parseMoneyInput,
} from '../src/features/finance/presentation';

describe('Exact Spanish financial input and presentation', () => {
  beforeEach(() => {
    queryClient.setQueryData(sessionKey, { user: { currency: 'EUR' } });
    vi.spyOn(preferences, 'numberLocale').mockReturnValue('es-ES');
  });
  afterEach(() => vi.restoreAllMocks());
  it('parses decimal commas and valid thousands groups exactly', () => {
    expect(parseMoneyInput('1.234,56')).toEqual({ currency: 'EUR', minorUnits: '123456' });
    expect(parseMoneyInput('0,01').minorUnits).toBe('1');
    expect(parseMoneyInput('000,00').minorUnits).toBe('0');
    expect(() => parseMoneyInput('1.23')).toThrow('invalidMoney');
    expect(() => parseMoneyInput('1,001')).toThrow('invalidMoney');
  });
  it('formats large amounts and negative sub-euro values without loss', () => {
    expect(formatMoney({ currency: 'EUR', minorUnits: '999999999999999' })).toContain(
      '9.999.999.999.999,99',
    );
    expect(formatMoney({ currency: 'EUR', minorUnits: '-1' })).toContain('-0,01');
  });
  it('displays fractional unit prices without rounding to cents or losing integer precision', () => {
    expect(formatUnitPrice('0.000000000001', 'EUR')).toContain('0,000000000001');
    expect(formatUnitPrice('9007199254740993.25', 'EUR')).toContain('9.007.199.254.740.993,25');
  });
  it('limits live crypto unit-price presentation to four fractional digits', () => {
    expect(formatUnitPrice('0.1191265025667746', 'EUR', 4)).toContain('0,1191');
  });
  it('rounds income shares to one decimal, including shortfalls, and omits undefined shares', () => {
    const eur = (minorUnits: string) => ({ currency: 'EUR' as const, minorUnits });
    expect(formatMoneyShare(eur('116000'), eur('200000'))).toMatch(/^58\s*%$/);
    expect(formatMoneyShare(eur('1'), eur('16'))).toMatch(/^6,3\s*%$/);
    expect(formatMoneyShare(eur('115'), eur('100'))).toMatch(/^115\s*%$/);
    expect(formatMoneyShare(eur('100'), eur('0'))).toBeNull();
    expect(formatMoneyShare(eur('100'), eur('-50'))).toBeNull();
  });
  it('converts percentage inputs to exact API fractions', () => {
    expect(parseDecimalInput('21', true)).toBe('0.21');
    expect(parseDecimalInput('0,000001', true)).toBe('0.00000001');
    expect(() => parseDecimalInput('100,01', true)).toThrow('invalidDecimal');
    expect(() => parseDecimalInput('0,0000001', true)).toThrow('invalidDecimal');
    expect(decimalInput('0.215', true)).toBe('21,5');
    expect(parseDecimalInput(decimalInput('0.00000001', true), true)).toBe('0.00000001');
    expect(parseDecimalInput(decimalInput('1.00000000', true), true)).toBe('1.00');
  });
  it('displays the exact recorded spending share even just below a rounding boundary', async () => {
    await import('../src/i18n');
    const eur = (minorUnits: string) => ({ currency: 'EUR' as const, minorUnits });
    const markup = renderToStaticMarkup(
      createElement(BudgetChart, {
        summary: {
          spendableIncome: eur('999999999999998'),
          plannedAvailability: eur('999999999999998'),
          monthlyCosts: eur('0'),
          annualProvisions: eur('0'),
          plannedInvestment: eur('0'),
        },
        recordedExpenses: eur('475499999999999'),
        availableAmount: eur('524499999999999'),
      }),
    );
    expect(markup).toMatch(/47,5\s*%/);
    expect(markup).not.toMatch(/47,6\s*%/);
  });
  it('distinguishes the Other category from additional recorded expense categories', async () => {
    const { default: i18n } = await import('../src/i18n');
    const previous = i18n.language;
    await i18n.changeLanguage('es-ES');
    try {
      const markup = renderToStaticMarkup(
        createElement(RecurringExpenses, {
          userId: 'owner',
          month: '2026-03',
          total: { currency: 'EUR', minorUnits: '300' },
          categories: ['travel', 'other', 'fuel'],
        }),
      );
      expect(markup).toContain('Gastos de combustible, otros y más categorías');
    } finally {
      await i18n.changeLanguage(previous);
    }
  });
});

describe('English numbers and independent language preferences', () => {
  it('uses the interface collation for choices without changing identifiers or selection metadata', () => {
    const choices = [
      { value: 'first', label: 'Zebra', disabled: true },
      { value: 'second', label: 'Älg', disabled: false },
    ];
    expect(sortByLabel(choices, 'sv-SE')).toEqual(choices);
    expect(sortByLabel(choices, 'de-DE')).toEqual([choices[1], choices[0]]);
  });
  it('keeps localized month choices in calendar order', () => {
    for (const locale of preferences.locales) {
      expect(monthOptions(locale).map(({ value }) => value)).toEqual([
        1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
      ]);
    }
    expect(monthOptions('es-ES')[0]?.label).toBe('enero');
    expect(monthOptions('en-GB')[11]?.label).toBe('December');
  });
  afterEach(() => vi.restoreAllMocks());
  it('ships every namespace, message and interpolation variable in each full translation', () => {
    const root = new URL('../src/i18n/locales/', import.meta.url);
    const namespaces = (locale: string) => readdirSync(new URL(`${locale}/`, root)).sort();
    const signature = (value: unknown): unknown => {
      if (typeof value === 'string') {
        expect(value.trim()).not.toBe('');
        return value.match(/\{\{\w+\}\}/g)?.sort() ?? [];
      }
      if (!value || typeof value !== 'object') throw new Error('Invalid translation');
      return Object.fromEntries(
        Object.entries(value).map(([key, message]) => [key, signature(message)]),
      );
    };
    for (const locale of preferences.locales.filter((locale) => locale !== 'en-US')) {
      expect(namespaces(locale)).toEqual(namespaces('en-GB'));
      for (const file of namespaces(locale)) {
        const read = (language: string) =>
          signature(JSON.parse(readFileSync(new URL(`${language}/${file}`, root), 'utf8')));
        expect(read(locale), `${locale}/${file}`).toMatchObject(read('en-GB') as object);
      }
    }
  });
  it('reads payment and investment filters independently and ignores unsupported saved values', () => {
    const browser = { cookie: 'pf_payment_frequency=annual; pf_investment_kind=crypto' };
    vi.stubGlobal('document', browser);
    try {
      const frequency = () =>
        preferences.recordFilterPreference(
          'payment_frequency',
          ['monthly', 'annual', 'all'],
          'monthly',
        );
      const kind = () =>
        preferences.recordFilterPreference('investment_kind', ['all', 'crypto', 'fund'], 'all');
      expect(frequency()).toBe('annual');
      expect(kind()).toBe('crypto');
      browser.cookie = 'pf_payment_frequency=all; pf_investment_kind=unknown';
      expect(frequency()).toBe('all');
      expect(kind()).toBe('all');
      browser.cookie = '';
      expect(frequency()).toBe('monthly');
      expect(kind()).toBe('all');
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('uses the first supported language, defaulting to English', () => {
    expect(preferences.detectLanguage(['fr-CA', 'es-MX', 'en-US'])).toBe('fr-FR');
    expect(preferences.detectLanguage(['en-US', 'es-ES'])).toBe('en-US');
    expect(preferences.detectLanguage(['ja', 'pl'])).toBe('pl-PL');
    expect(preferences.detectLanguage([])).toBe('en-GB');
    expect(preferences.cookiePreference('pf_language=es-ES; pf_numbers=en-GB', 'numbers')).toBe(
      'en-GB',
    );
    expect(preferences.cookiePreference('pf_language=invalid', 'language')).toBe('auto');
  });
  it('resolves both sign-in screens from the registered application resources', async () => {
    const { default: i18n } = await import('../src/i18n');
    expect(i18n.getFixedT('en-GB', 'auth')('loginAction')).toBe('Sign in');
    expect(i18n.getFixedT('es-ES', 'auth')('loginAction')).toBe('Iniciar sesión');
    expect(i18n.getFixedT('fr-FR', 'preferences')('title')).toBe('Préférences');
    expect(i18n.getFixedT('en-US', 'sources')('addInstallment')).toBe('Add installment');
    expect(i18n.getFixedT('en-US', 'auth')('loginAction')).toBe('Sign in');
  });
  it('keeps the calendar day when its display order changes independently of language', () => {
    expect(formatCalendarDate('2024-02-29', 'es-ES', 'mdy')).toBe('02/29/2024');
    expect(formatCalendarDate('2024-02-29', 'en-US', 'dmy')).toBe('29/02/2024');
    expect(formatCalendarDate('2024-02-29', 'sv-SE', 'ymd')).toBe('2024-02-29');
  });
  it('displays the planning month independently from the calendar date format', () => {
    expect(monthLabel('2027-01', 'es-ES')).toBe('enero de 2027');
    expect(monthLabel('2027-01', 'en-GB')).toBe('January 2027');
  });
  it('previews valid instalment days and clamps them to the last day of the preview month', () => {
    expect(installmentCalendarDate('2027', '2', '31')).toBe('2027-02-28');
    expect(installmentCalendarDate('2028', '2', '31')).toBe('2028-02-29');
    expect(installmentCalendarDate('2028', '3', '3')).toBe('2028-03-03');
    expect(installmentCalendarDate('2028', '13', '15')).toBeNull();
    expect(installmentCalendarDate('', '2', '15')).toBeNull();
    expect(installmentCalendarDate('2028', '2', '0')).toBeNull();
  });
  it('accepts space-separated thousands without accepting misplaced groups', () => {
    vi.spyOn(preferences, 'numberLocale').mockReturnValue('pl-PL');
    expect(parseDecimalInput('12\u00a0345,67')).toBe('12345.67');
    expect(() => parseDecimalInput('12 34,67')).toThrow('invalidDecimal');
  });
  it.each([
    ['GBP', 'en-GB'],
    ['PLN', 'pl-PL'],
    ['SEK', 'sv-SE'],
  ] as const)('preserves one minor unit in a %s workspace', (currency, locale) => {
    vi.spyOn(preferences, 'numberLocale').mockReturnValue('es-ES');
    queryClient.setQueryData(sessionKey, { user: { currency } });
    const parsed = parseMoneyInput('0,01');
    expect(parsed).toEqual({ currency, minorUnits: '1' });
    expect(formatMoney(parsed, locale)).toBe(
      new Intl.NumberFormat(locale, { style: 'currency', currency }).format(0.01),
    );
  });
  it('parses the chosen punctuation exactly without accepting mixed conventions', () => {
    vi.spyOn(preferences, 'numberLocale').mockReturnValue('en-GB');
    queryClient.setQueryData(sessionKey, { user: { currency: 'USD' } });
    expect(parseMoneyInput('1,234.56')).toEqual({ currency: 'USD', minorUnits: '123456' });
    expect(() => parseMoneyInput('1.234,56')).toThrow('invalidMoney');
    expect(() => parseMoneyInput('1,23')).toThrow('invalidMoney');
    expect(parseDecimalInput('0.000001', true)).toBe('0.00000001');
    expect(decimalInput('0.215', true)).toBe('21.5');
    expect(formatMoney({ currency: 'USD', minorUnits: '-1' })).toMatch(/-USD\s*0\.01/);
  });
});
