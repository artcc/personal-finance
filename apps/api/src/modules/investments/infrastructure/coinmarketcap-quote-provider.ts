import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { ENVIRONMENT } from '../../../shared/environment.js';
import type { Environment } from '../../../shared/environment.js';
import type { Currency } from '../../../shared/domain/currency.js';
import {
  CryptoQuotesUnavailable,
  type CoinMarketCapQuote,
  type CryptoQuotesProvider,
} from '../application/investments.port.js';

const responseSchema = z.object({
  data: z.array(
    z.object({
      id: z.number().int().positive(),
      name: z.string().min(1),
      symbol: z.string().min(1),
      slug: z.string().min(1),
      quotes: z.array(
        z.object({
          symbol: z.string().min(1),
          price: z.number().finite().nonnegative(),
          last_updated: z.string().optional(),
        }),
      ),
    }),
  ),
  status: z
    .object({
      error_code: z.union([z.number(), z.string()]).optional(),
    })
    .optional(),
});

type QuoteMap = Map<string, CoinMarketCapQuote>;

const quoteCacheTtlMs = 15_000;
const quoteCacheLimit = 128;
const symbolPattern = /^[0-9A-Za-z$@-]+$/;

function decimalString(value: number): string {
  const [coefficient = '', exponentText] = value.toString().toLowerCase().split('e');
  if (exponentText === undefined) return coefficient;

  const exponent = Number(exponentText);
  const [integer = '', fraction = ''] = coefficient.split('.');
  const digits = integer + fraction;
  const decimalPosition = integer.length + exponent;
  if (decimalPosition <= 0) return `0.${'0'.repeat(-decimalPosition)}${digits}`;
  if (decimalPosition >= digits.length)
    return `${digits}${'0'.repeat(decimalPosition - digits.length)}`;
  return `${digits.slice(0, decimalPosition)}.${digits.slice(decimalPosition)}`;
}

@Injectable()
export class CoinMarketCapQuoteProvider implements CryptoQuotesProvider {
  private readonly cache = new Map<string, { expiresAt: number; quotes: QuoteMap }>();
  private readonly inFlight = new Map<string, Promise<QuoteMap>>();

  constructor(@Inject(ENVIRONMENT) private readonly environment: Environment) {}

  isConfigured(): boolean {
    return this.environment.COINMARKETCAP_API_KEY.length > 0;
  }

  async latest(symbols: string[], currency: Currency): Promise<QuoteMap> {
    if (!this.isConfigured()) return new Map();

    const distinctSymbols = [
      ...new Set(
        symbols
          .map((symbol) => symbol.trim().toUpperCase())
          .filter((symbol) => symbolPattern.test(symbol)),
      ),
    ].sort();
    if (!distinctSymbols.length) return new Map();

    const cacheKey = `${currency}:${distinctSymbols.join(',')}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return new Map(cached.quotes);
    if (cached) this.cache.delete(cacheKey);

    let request = this.inFlight.get(cacheKey);
    if (!request) {
      request = this.fetchQuotes(distinctSymbols, currency, cacheKey);
      this.inFlight.set(cacheKey, request);
    }

    try {
      return new Map(await request);
    } finally {
      if (this.inFlight.get(cacheKey) === request) this.inFlight.delete(cacheKey);
    }
  }

  private async fetchQuotes(
    symbols: string[],
    currency: Currency,
    cacheKey: string,
  ): Promise<QuoteMap> {
    try {
      const url = new URL('/v2/simple/price', 'https://pro-api.coinmarketcap.com');
      url.searchParams.set('symbol', symbols.join(','));
      url.searchParams.set('convert', currency);
      url.searchParams.set('include_last_updated', 'true');
      url.searchParams.set('skip_invalid', 'true');

      const response = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'X-CMC_PRO_API_KEY': this.environment.COINMARKETCAP_API_KEY,
        },
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) throw new CryptoQuotesUnavailable();

      const parsed = responseSchema.safeParse(await response.json());
      if (
        !parsed.success ||
        (parsed.data.status?.error_code !== undefined &&
          String(parsed.data.status.error_code) !== '0')
      ) {
        throw new CryptoQuotesUnavailable();
      }

      const quotes: QuoteMap = new Map();
      for (const asset of parsed.data.data) {
        const quote = asset.quotes.find(
          (item) => item.symbol.toUpperCase() === currency && item.last_updated,
        );
        if (!quote?.last_updated || !Number.isFinite(Date.parse(quote.last_updated))) continue;
        quotes.set(asset.symbol.toUpperCase(), {
          coinMarketCapId: asset.id,
          assetName: asset.name,
          symbol: asset.symbol,
          currency,
          unitPrice: decimalString(quote.price),
          asOf: quote.last_updated,
        });
      }

      if (this.cache.size >= quoteCacheLimit && !this.cache.has(cacheKey)) {
        const oldest = this.cache.keys().next().value;
        if (oldest) this.cache.delete(oldest);
      }
      this.cache.set(cacheKey, {
        expiresAt: Date.now() + quoteCacheTtlMs,
        quotes,
      });
      return quotes;
    } catch (error) {
      if (error instanceof CryptoQuotesUnavailable) throw error;
      throw new CryptoQuotesUnavailable();
    }
  }
}
