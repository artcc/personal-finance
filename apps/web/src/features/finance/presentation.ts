import type { components } from '@personal-finance/api-client';
import { queryClient, sessionKey } from '../../app/query-client';
import { numberLocale } from '../../i18n/preferences';
export type Money = components['schemas']['MoneyDto'];

export function workspaceCurrency(): Money['currency'] {
  const currency = queryClient.getQueryData<components['schemas']['CurrentSessionDto'] | null>(
    sessionKey,
  )?.user.currency;
  if (!currency) throw new Error('Missing workspace currency');
  return currency;
}

// Validate grouping before removing separators. Never guess whether 1,234 means a fraction.
function numericParts(value: string, digits: number, error: string) {
  const locale = numberLocale();
  const [whole = '', fraction, ...extra] = value.trim().split(decimalMark());
  const group = new Intl.NumberFormat(locale)
    .formatToParts(12345)
    .find((part) => part.type === 'group')?.value;
  const groups = group ? whole.split(group.trim() ? group : /[ \u00a0\u202f]/) : [whole];
  const validWhole =
    groups.length === 1
      ? /^\d+$/.test(whole)
      : /^[1-9]\d{0,2}$/.test(groups[0] ?? '') &&
        groups.slice(1).every((part) => /^\d{3}$/.test(part));
  if (
    !validWhole ||
    extra.length ||
    (fraction !== undefined && (!/^\d+$/.test(fraction) || fraction.length > digits))
  )
    throw new Error(error);
  return { whole: groups.join(''), fraction: fraction ?? '' };
}
const decimalMark = () => (numberLocale().startsWith('en') ? '.' : ',');
export function parseMoneyInput(value: string): Money {
  const { whole, fraction } = numericParts(value, 2, 'invalidMoney');
  const minorUnits = (BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'))).toString();
  if (minorUnits.length > 15) throw new Error('invalidMoney');
  return { currency: workspaceCurrency(), minorUnits };
}

export function moneyInput(value: Money | null): string {
  if (value === null) return '';
  const cents = BigInt(value.minorUnits);
  const absolute = cents < 0n ? -cents : cents;
  return `${cents < 0n ? '-' : ''}${absolute / 100n}${decimalMark()}${(absolute % 100n).toString().padStart(2, '0')}`;
}

export function formatMoney(value: Money, locale = numberLocale()): string {
  const cents = BigInt(value.minorUnits);
  const absolute = cents < 0n ? -cents : cents;
  const whole = absolute / 100n;
  const signedWhole = cents < 0n ? (whole === 0n ? -0 : -whole) : whole;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: value.currency,
    currencyDisplay: value.currency === 'USD' ? 'code' : 'symbol',
    useGrouping: 'always',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
    .formatToParts(signedWhole)
    .map((part) =>
      part.type === 'fraction' ? (absolute % 100n).toString().padStart(2, '0') : part.value,
    )
    .join('');
}

export function formatMoneyShare(amount: Money, basis: Money): string | null {
  const total = BigInt(basis.minorUnits);
  if (total <= 0n) return null;
  // One thousandth of the total is one tenth of a percentage point.
  const thousandths = (BigInt(amount.minorUnits) * 1000n + total / 2n) / total;
  return new Intl.NumberFormat(numberLocale(), {
    style: 'percent',
    maximumFractionDigits: 1,
  }).format(`${thousandths}e-3` as `${number}`);
}

export function formatUnitPrice(
  price: string,
  currency: Money['currency'],
  maximumFractionDigits?: number,
): string {
  return new Intl.NumberFormat(numberLocale(), {
    style: 'currency',
    currency,
    currencyDisplay: currency === 'USD' ? 'code' : 'symbol',
    useGrouping: 'always',
    maximumFractionDigits:
      maximumFractionDigits ?? Math.max(2, price.split('.')[1]?.length ?? 0),
  }).format(price as `${number}`);
}

export function parseDecimalInput(value: string, percent = false): string {
  const { whole, fraction } = numericParts(value, 8, 'invalidDecimal');
  const scale = fraction.length + (percent ? 2 : 0);
  if (
    scale > 8 ||
    whole.length > 12 ||
    (percent && BigInt(whole + fraction) > 100n * 10n ** BigInt(fraction.length))
  )
    throw new Error('invalidDecimal');
  const digits = BigInt(whole + fraction)
    .toString()
    .padStart(scale + 1, '0');
  return scale === 0 ? digits : `${digits.slice(0, -scale)}.${digits.slice(-scale)}`;
}

export function decimalInput(value: string | null, percent = false): string {
  if (value === null) return '';
  const [whole = '0', fraction = ''] = value.split('.');
  if (!percent) return value.replace('.', decimalMark());
  const digits = (BigInt(whole + fraction) * 100n).toString().padStart(fraction.length + 1, '0');
  if (fraction.length === 0) return digits;
  const fractional = digits.slice(-fraction.length).replace(/0+$/, '');
  const integer = digits.slice(0, -fraction.length);
  return fractional ? `${integer}${decimalMark()}${fractional}` : integer;
}
