import { afterEach, describe, expect, it, vi } from 'vitest';
import { readEnvironment } from '../src/shared/environment.js';
import { CryptoQuotesUnavailable } from '../src/modules/investments/application/investments.port.js';
import { CoinMarketCapQuoteProvider } from '../src/modules/investments/infrastructure/coinmarketcap-quote-provider.js';
import { cryptoPositionValue } from '../src/modules/investments/domain/crypto-position-value.js';

const response = {
  data: [
    {
      id: 2010,
      name: 'Cardano',
      symbol: 'ADA',
      slug: 'cardano',
      quotes: [
        {
          symbol: 'EUR',
          price: 0.0000000123,
          last_updated: '2026-12-10T12:00:00.000Z',
        },
      ],
    },
    {
      id: 1,
      name: 'Bitcoin',
      symbol: 'BTC',
      slug: 'bitcoin',
      quotes: [{ symbol: 'EUR', price: 50000.25, last_updated: '2026-12-10T12:00:00.000Z' }],
    },
  ],
  status: { error_code: 0 },
};

function environment(apiKey = 'test-api-key') {
  return readEnvironment({
    NODE_ENV: 'test',
    DATABASE_URL: 'postgresql://localhost/test',
    COINMARKETCAP_API_KEY: apiKey,
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('CoinMarketCap quote provider', () => {
  it('batches distinct valid symbols, converts to workspace currency, and maps quote timestamps', async () => {
    const fetchMock = vi.fn(
      async (..._args: Parameters<typeof fetch>) =>
        new Response(JSON.stringify(response), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const provider = new CoinMarketCapQuoteProvider(environment());

    const quotes = await provider.latest(['ada', 'ADA', 'BTC', 'invalid symbol'], 'EUR');

    expect(fetchMock).toHaveBeenCalledOnce();
    const [input, init] = fetchMock.mock.calls[0] ?? [];
    const url = new URL(String(input));
    expect(url.pathname).toBe('/v2/simple/price');
    expect(url.searchParams.get('symbol')).toBe('ADA,BTC');
    expect(url.searchParams.get('convert')).toBe('EUR');
    expect(url.searchParams.get('include_last_updated')).toBe('true');
    expect(url.searchParams.get('skip_invalid')).toBe('true');
    expect(new Headers(init?.headers).get('X-CMC_PRO_API_KEY')).toBe('test-api-key');
    expect(quotes.get('ADA')).toEqual({
      coinMarketCapId: 2010,
      assetName: 'Cardano',
      symbol: 'ADA',
      currency: 'EUR',
      unitPrice: '0.0000000123',
      asOf: '2026-12-10T12:00:00.000Z',
    });
  });

  it('reuses a recent quote batch for the same symbols and currency', async () => {
    const fetchMock = vi.fn(
      async (..._args: Parameters<typeof fetch>) =>
        new Response(JSON.stringify(response), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const provider = new CoinMarketCapQuoteProvider(environment());

    await provider.latest(['ADA', 'BTC'], 'EUR');
    await provider.latest(['btc', 'ada'], 'EUR');

    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('does not make a provider request without an API key', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const provider = new CoinMarketCapQuoteProvider(environment(''));

    expect(provider.isConfigured()).toBe(false);
    expect(await provider.latest(['ADA'], 'EUR')).toEqual(new Map());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns a generic provider error for upstream failures', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('private provider response', { status: 429 })),
    );
    const provider = new CoinMarketCapQuoteProvider(environment());

    await expect(provider.latest(['ADA'], 'EUR')).rejects.toBeInstanceOf(CryptoQuotesUnavailable);
  });
});

describe('crypto position market value', () => {
  it('uses exact decimal multiplication and rounds to workspace minor units', () => {
    expect(cryptoPositionValue('2.5', '0.42', 'EUR')).toEqual({
      currency: 'EUR',
      minorUnits: '105',
    });
    expect(cryptoPositionValue('500000000', '0.0000000123', 'EUR')).toEqual({
      currency: 'EUR',
      minorUnits: '615',
    });
    expect(cryptoPositionValue('1', '0.005', 'EUR')).toEqual({
      currency: 'EUR',
      minorUnits: '1',
    });
  });
});
