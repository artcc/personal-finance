import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as preferences from '../src/i18n/preferences';
import { queryClient, sessionKey } from '../src/app/query-client';
import { readdirSync, readFileSync } from 'node:fs';
import {
  decimalInput,
  formatMoney,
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
  it('converts percentage inputs to exact API fractions', () => {
    expect(parseDecimalInput('21', true)).toBe('0.21');
    expect(parseDecimalInput('0,000001', true)).toBe('0.00000001');
    expect(() => parseDecimalInput('100,01', true)).toThrow('invalidDecimal');
    expect(() => parseDecimalInput('0,0000001', true)).toThrow('invalidDecimal');
    expect(decimalInput('0.215', true)).toBe('21,5');
    expect(parseDecimalInput(decimalInput('0.00000001', true), true)).toBe('0.00000001');
    expect(parseDecimalInput(decimalInput('1.00000000', true), true)).toBe('1.00');
  });
});

describe('English numbers and independent language preferences', () => {
  afterEach(() => vi.restoreAllMocks());
  it('ships matching namespaces, messages and interpolation variables in both languages', () => {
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
    expect(namespaces('en-GB')).toEqual(namespaces('es-ES'));
    for (const file of namespaces('es-ES')) {
      const read = (locale: string) =>
        signature(JSON.parse(readFileSync(new URL(`${locale}/${file}`, root), 'utf8')));
      expect(read('en-GB'), file).toEqual(read('es-ES'));
    }
  });
  it('uses the first supported language, defaulting to English', () => {
    expect(preferences.detectLanguage(['fr-CA', 'es-MX', 'en-US'])).toBe('es-ES');
    expect(preferences.detectLanguage(['en-US', 'es-ES'])).toBe('en-GB');
    expect(preferences.detectLanguage(['fr'])).toBe('en-GB');
    expect(preferences.detectLanguage([])).toBe('en-GB');
    expect(preferences.cookiePreference('pf_language=es-ES; pf_numbers=en-GB', 'numbers')).toBe(
      'en-GB',
    );
    expect(preferences.cookiePreference('pf_language=invalid', 'language')).toBe('auto');
  });
  it('resolves both sign-in screens from the registered application resources', async () => {
    const { default: i18n } = await import('../src/i18n');
    expect(i18n.getFixedT('en-GB', 'auth')('loginAction')).toBe('Sign in');
    expect(i18n.getFixedT('es-ES', 'auth')('loginAction')).toBe('Entrar');
    expect(i18n.getFixedT('fr', 'preferences')('title')).toBe('Language and format');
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
