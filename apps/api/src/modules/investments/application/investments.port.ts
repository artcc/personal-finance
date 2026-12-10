import type { Money } from '../../../shared/domain/money.js';
import type { ListInput } from '../../../shared/application/financial-input.js';
import type { InvestmentListInput } from '../../../shared/application/asset-input.js';
import type { LinkedPlan, PlanningLinkInput } from '../../../shared/application/planning-link.js';
import type {
  InvestmentMode,
  Movement,
  MovementInput,
  MovementSummary,
  investmentTotals,
} from '../domain/movements.js';
import type { DatedAmount } from '../../../shared/application/reported-amount.js';

export const INVESTMENTS_STORE = Symbol('INVESTMENTS_STORE');
export const CRYPTO_QUOTES_PROVIDER = Symbol('CRYPTO_QUOTES_PROVIDER');
export interface CryptoInvestmentReference {
  id: string;
  ticker: string | null;
  units: string | null;
}
export interface CoinMarketCapQuote {
  coinMarketCapId: number;
  assetName: string;
  symbol: string;
  currency: Money['currency'];
  unitPrice: string;
  asOf: string;
}
export interface CryptoQuotesProvider {
  isConfigured(): boolean;
  latest(
    symbols: string[],
    currency: Money['currency'],
  ): Promise<Map<string, CoinMarketCapQuote>>;
}
export class CryptoQuotesUnavailable extends Error {
  constructor() {
    super('CRYPTO_QUOTES_UNAVAILABLE');
    this.name = 'CryptoQuotesUnavailable';
  }
}
export interface InvestmentMetadata {
  name: string;
  platform: string | null;
  ticker: string | null;
  kind: 'fund' | 'pension' | 'crypto' | 'other';
}
export interface InvestmentRecord extends InvestmentMetadata {
  plannedThroughMonth: Money | null;
  id: string;
  archivedFromMonth: string | null;
  version: number;
  mode: InvestmentMode;
  planning: LinkedPlan | null;
  summary: MovementSummary;
  latestValuation: DatedAmount | null;
  valuationStale: boolean;
}
export interface InvestmentsStore {
  list(
    userId: string,
    query: InvestmentListInput,
    month: string,
  ): Promise<{
    items: InvestmentRecord[];
    total: number;
    availableKinds: InvestmentMetadata['kind'][];
    totals: ReturnType<typeof investmentTotals>;
  }>;
  cryptoInvestments(userId: string, ids: string[]): Promise<CryptoInvestmentReference[]>;
  detail(userId: string, id: string, month: string): Promise<InvestmentRecord>;
  create(
    userId: string,
    input: InvestmentCreate,
    month: string,
    today: string,
  ): Promise<InvestmentRecord>;
  update(
    userId: string,
    id: string,
    input: InvestmentMetadata & { planning: PlanningLinkInput | null },
    expectedVersion: number,
    month: string,
  ): Promise<InvestmentRecord>;
  entries(
    userId: string,
    id: string,
    query: ListInput,
  ): Promise<{ items: Movement[]; total: number }>;
  writeEntry(
    userId: string,
    id: string,
    expectedVersion: number,
    input: MovementInput,
    previousId: string | null,
    reason: string | null,
    today: string,
    month: string,
  ): Promise<InvestmentRecord>;
  voidEntry(
    userId: string,
    id: string,
    entryId: string,
    expectedVersion: number,
    reason: string,
    month: string,
  ): Promise<InvestmentRecord>;
  value(
    userId: string,
    id: string,
    expectedVersion: number,
    input: { asOf: string; amount: Money },
    month: string,
  ): Promise<InvestmentRecord>;
  valuations(
    userId: string,
    id: string,
    query: ListInput,
  ): Promise<{ items: DatedAmount[]; total: number }>;
}
export interface InvestmentCreate extends InvestmentMetadata {
  mode: InvestmentMode;
  planning: PlanningLinkInput | null;
  openingAmount?: Money | undefined;
}
