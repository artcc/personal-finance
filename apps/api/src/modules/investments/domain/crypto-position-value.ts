import type { Currency } from '../../../shared/domain/currency.js';
import { FinancialError } from '../../../shared/domain/financial-error.js';
import type { Money } from '../../../shared/domain/money.js';
import { roundRatio } from '../../../shared/domain/money.js';
import { quantityAtoms } from './movements.js';

const quantityScale = 100_000_000n;
const maximumPriceLength = 400;

function priceRatio(value: string): { numerator: bigint; denominator: bigint } {
  if (value.length > maximumPriceLength || !/^(0|[1-9]\d*)(\.\d+)?$/.test(value))
    throw new FinancialError('INVALID_DECIMAL');
  const [whole = '0', fraction = ''] = value.split('.');
  return {
    numerator: BigInt(whole + fraction),
    denominator: 10n ** BigInt(fraction.length),
  };
}

export function cryptoPositionValue(units: string, unitPrice: string, currency: Currency): Money {
  const quantity = quantityAtoms(units);
  const price = priceRatio(unitPrice);
  const minorUnits = roundRatio(
    quantity * price.numerator * 100n,
    quantityScale * price.denominator,
  );
  return { currency, minorUnits: minorUnits.toString() };
}
