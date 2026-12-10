import { Inject, Injectable } from '@nestjs/common';
import { CRYPTO_QUOTES_PROVIDER, INVESTMENTS_STORE } from './investments.port.js';
import type {
  CoinMarketCapQuote,
  CryptoQuotesProvider,
  InvestmentsStore,
  InvestmentCreate,
  InvestmentMetadata,
} from './investments.port.js';
import type { MovementInput } from '../domain/movements.js';
import { openingEstimate, type MonthlySchedule } from '../domain/contribution-schedule.js';
import type { PlanningLinkInput } from '../../../shared/application/planning-link.js';
import type { ListInput } from '../../../shared/application/financial-input.js';
import type { InvestmentListInput } from '../../../shared/application/asset-input.js';
import type { Money } from '../../../shared/domain/money.js';
import { cents } from '../../../shared/domain/money.js';
import { reportedDate, validMonth } from '../../../shared/domain/calendar.js';
import { FinancialClock } from '../../../shared/application/financial-clock.js';
import { cryptoPositionValue } from '../domain/crypto-position-value.js';

@Injectable()
export class InvestmentsService {
  constructor(
    @Inject(INVESTMENTS_STORE) private readonly store: InvestmentsStore,
    @Inject(CRYPTO_QUOTES_PROVIDER) private readonly cryptoQuotesProvider: CryptoQuotesProvider,
    @Inject(FinancialClock) private readonly clock: FinancialClock,
  ) {}
  async list(userId: string, query: InvestmentListInput) {
    const month = validMonth(query.month ?? this.clock.context().month);
    return {
      ...(await this.store.list(userId, query, month)),
      page: query.page,
      pageSize: query.pageSize,
      month,
    };
  }
  async cryptoQuotes(userId: string, investmentIds: string[], currency: Money['currency']) {
    const investments = await this.store.cryptoInvestments(userId, investmentIds);
    const configured = this.cryptoQuotesProvider.isConfigured();
    const symbols = [...new Set(investments.flatMap(({ ticker }) => (ticker ? [ticker] : [])))];
    const quotes: Map<string, CoinMarketCapQuote> =
      configured && symbols.length
        ? await this.cryptoQuotesProvider.latest(symbols, currency)
        : new Map();
    return {
      configured,
      items: investments.map((investment) => ({
        investmentId: investment.id,
        ticker: investment.ticker,
        quote: (() => {
          const quote = investment.ticker
            ? (quotes.get(investment.ticker.trim().toUpperCase()) ?? null)
            : null;
          if (!quote) return null;
          return {
            ...quote,
            estimatedValue:
              investment.units === null
                ? null
                : cryptoPositionValue(investment.units, quote.unitPrice, currency),
          };
        })(),
      })),
    };
  }
  detail(userId: string, id: string) {
    return this.store.detail(userId, id, this.clock.context().month);
  }
  estimate(input: MonthlySchedule) {
    return openingEstimate(input, this.clock.context().today);
  }
  create(userId: string, input: InvestmentCreate) {
    const { today, month } = this.clock.context();
    return this.store.create(userId, input, month, today);
  }
  update(
    userId: string,
    id: string,
    input: InvestmentMetadata & { planning: PlanningLinkInput | null },
    expectedVersion: number,
  ) {
    return this.store.update(userId, id, input, expectedVersion, this.clock.context().month);
  }
  async entries(userId: string, id: string, query: ListInput) {
    return {
      ...(await this.store.entries(userId, id, query)),
      page: query.page,
      pageSize: query.pageSize,
      month: this.clock.context().month,
    };
  }
  writeEntry(
    userId: string,
    id: string,
    version: number,
    input: MovementInput,
    previousId: string | null = null,
    reason: string | null = null,
  ) {
    const context = this.clock.context();
    return this.store.writeEntry(
      userId,
      id,
      version,
      input,
      previousId,
      reason,
      context.today,
      context.month,
    );
  }
  voidEntry(userId: string, id: string, entryId: string, version: number, reason: string) {
    return this.store.voidEntry(userId, id, entryId, version, reason, this.clock.context().month);
  }
  value(userId: string, id: string, version: number, input: { asOf: string; amount: Money }) {
    reportedDate(input.asOf, this.clock.context().today);
    cents(input.amount);
    return this.store.value(userId, id, version, input, this.clock.context().month);
  }
  async valuations(userId: string, id: string, query: ListInput) {
    return {
      ...(await this.store.valuations(userId, id, query)),
      page: query.page,
      pageSize: query.pageSize,
      month: this.clock.context().month,
    };
  }
}
