# Cryptocurrency Market Quotes

## Status

When configured, the CoinMarketCap API key is shared by the installation. `GET /api/v1/investments/crypto-quotes` provides authenticated, batched quote data. The Investments list requests quotes for visible crypto records and shows a total estimate only when recorded units are available.

## CoinMarketCap contract

Use CoinMarketCap's **Simple Price v2** endpoint, available on the Basic plan:

- Method and URL: `GET https://pro-api.coinmarketcap.com/v2/simple/price`
- Authentication: `X-CMC_PRO_API_KEY: <COINMARKETCAP_API_KEY>`. Read the key from the API server environment; never put it in a browser request or URL.
- `symbol`: comma-separated, distinct symbols from the crypto investments being shown, such as `ADA,BTC`.
- `convert`: the authenticated user's workspace currency (`EUR`, `USD`, `GBP`, `PLN` or `SEK`).
- `include_last_updated=true`: request the quote's ISO 8601 update timestamp.
- `skip_invalid=true`: allow valid symbols to return when another requested symbol is unknown.
- Omit `precision` so CoinMarketCap does not intentionally round the source price.

The response contains a `data[]` item per resolved asset, including its CoinMarketCap `id`, `name`, `symbol` and `slug`. `quotes[]` contains the converted currency `symbol`, numeric `price` and, when requested, `last_updated`. Validate this envelope and the requested quote currency before returning data to the web client. Represent prices internally as decimal strings; do not use binary floating-point arithmetic for financial calculations.

**Symbol ambiguity:** CoinMarketCap documents that if a symbol matches multiple assets, Simple Price returns the highest-market-cap match. CoinMarketCap recommends its stable asset ID for unambiguous lookup. The investment editor currently stores a manually entered ticker, not a CoinMarketCap ID; symbol collisions therefore remain a known limitation. Retain the resolved ID and name with the quote so the application can show or diagnose what CoinMarketCap matched.

References: [Simple Price v2](https://coinmarketcap.com/api/documentation/pro-api-reference/cryptocurrency/#simple-price), [authentication](https://coinmarketcap.com/api/documentation/guides/authentication), [errors and rate limits](https://coinmarketcap.com/api/documentation/guides/errors-and-rate-limits), and [pricing](https://coinmarketcap.com/api/pricing/). Reviewed 2026-12-10.

## Intended application behavior

- After the Investments list loads, request quotes only for crypto investments visible on the current page that have a non-empty `ticker`. Deduplicate symbols and send one batch request, not one request per investment. Do not poll.
- Keep the provider call separate from `GET /api/v1/investments` so a slow or unavailable market-data service cannot block the financial list.
- The web client calls `GET /api/v1/investments/crypto-quotes?investmentIds=<comma-separated UUIDs>` with at most the 25 visible investment IDs. This read-only endpoint requires the user's session. The API verifies ownership and crypto kind, reads each ticker from the user's saved record, and derives the conversion currency from the authenticated workspace. Do not accept caller-supplied user IDs, symbols or currency.
- Return `{ "configured": boolean, "items": [...] }`. Each item corresponds to a requested investment and contains `investmentId`, the saved `ticker`, and `quote` (null if unavailable). A quote contains the resolved `coinMarketCapId`, `assetName`, `symbol`, workspace `currency`, `unitPrice` as a decimal string, `asOf` as an ISO 8601 timestamp, and `estimatedValue` as `Money | null`. The API calculates `estimatedValue` only when a recorded unit balance exists; it multiplies exact units by the quote and rounds once to workspace minor units. Contribution-mode investments have no inferred units and therefore return `estimatedValue: null`. If the key is absent, return `configured: false`, null quotes and make no provider request.
- If the key is not configured, there are no eligible symbols, or a quote is unavailable, return no quote for the affected investment; never substitute zero. A CoinMarketCap failure must not make saved investments unavailable, and raw provider error messages must not reach users.
- Send only crypto symbols and the workspace currency to CoinMarketCap. Do not send investment names, quantities, balances, account information or user identifiers.
- Cache identical symbol-and-currency batches briefly to avoid repeat page loads consuming credits; use the provider's `last_updated` value to communicate quote age.
- CoinMarketCap's `price` is a **unit price**, not a holding value or a manual valuation. `estimatedValue` is calculated by the API only from recorded units using exact decimal arithmetic. Do not write either value into valuation history or change `latestValuation` on page load. Contribution-mode investments have no inferred unit balance and return `estimatedValue: null`.
- In the Investments list, show a loading status only while a configured quote request is in flight. Before the first successful quote, keep the saved manual value visible; during refresh, keep the last successful quote visible. On a successful quote with `estimatedValue`, show that total as the estimated current value and include its CoinMarketCap timestamp. If the request fails or has no calculable total, fall back to the manual valuation; a unit price may be shown separately.
- Display the unit price rounded to four fractional digits. This is presentation only; calculate `estimatedValue` from the API's full decimal quote.
- With CoinMarketCap configured, replace the list's manual-valuation menu action with **Refresh current value** when a recorded unit balance allows a total estimate, or **Refresh crypto quote** when only the unit price is available. The detail page retains the manual valuation action and history.

## Provider limits and failures

At review time, CoinMarketCap's Basic plan lists 15,000 call credits per month and 50 requests per minute, with one currency conversion per call. Simple Price charges one credit per 250 assets returned (rounded up) and additional credits for conversions beyond the first; one page of up to 25 crypto investments with one workspace-currency conversion is one credit. Limits and pricing can change; consult the linked provider pages before increasing request frequency. The Basic license permits market data to be an integrated part of the application, not redistributed or resold as a standalone data service; each self-hosted operator supplies their own key and must follow CoinMarketCap's current terms.

Simple Price data is cached/updated every 5 seconds for the top 500 cryptocurrencies and every 15 seconds for the rest. Treat it as a timestamped market quote, not an instantaneous or executable exchange price.

Handle provider `400`, `401`, `402`, `403`, `429` and `500` responses without leaking their details. A provider failure returns the generic application error `CRYPTO_QUOTES_UNAVAILABLE` (`503`) from the quote endpoint; it does not fail the Investments list. Unknown or invalid symbols produce a null quote for that item. Do not retry `429` on every render. Invalid, foreign-user or non-crypto investment IDs return the same generic `INVESTMENT_NOT_FOUND` response.
