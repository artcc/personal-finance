import { Module } from '@nestjs/common';
import { InvestmentsService } from './application/investments.service.js';
import { CRYPTO_QUOTES_PROVIDER, INVESTMENTS_STORE } from './application/investments.port.js';
import { PrismaInvestmentsStore } from './infrastructure/prisma-investments.store.js';
import { CoinMarketCapQuoteProvider } from './infrastructure/coinmarketcap-quote-provider.js';
import { InvestmentsController } from './http/investments.controller.js';
@Module({
  controllers: [InvestmentsController],
  providers: [
    InvestmentsService,
    { provide: INVESTMENTS_STORE, useClass: PrismaInvestmentsStore },
    { provide: CRYPTO_QUOTES_PROVIDER, useClass: CoinMarketCapQuoteProvider },
  ],
})
export class InvestmentsModule {}
