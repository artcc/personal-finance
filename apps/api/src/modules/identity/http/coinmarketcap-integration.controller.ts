import { Controller, Get, Inject } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ENVIRONMENT } from '../../../shared/environment.js';
import type { Environment } from '../../../shared/environment.js';
import { HttpErrorDto } from '../../../shared/http-error.dto.js';

class CoinMarketCapIntegrationStatusDto {
  @ApiProperty({
    type: Boolean,
    description: 'Whether the API server has a CoinMarketCap API key configured.',
  })
  configured!: boolean;
}

@ApiTags('integrations')
@ApiCookieAuth('session')
@ApiUnauthorizedResponse({ type: HttpErrorDto })
@Controller('integrations/coinmarketcap')
export class CoinMarketCapIntegrationController {
  constructor(@Inject(ENVIRONMENT) private readonly environment: Environment) {}

  @Get()
  @ApiOperation({ operationId: 'getCoinMarketCapIntegrationStatus' })
  @ApiOkResponse({ type: CoinMarketCapIntegrationStatusDto })
  status(): CoinMarketCapIntegrationStatusDto {
    return { configured: this.environment.COINMARKETCAP_API_KEY.length > 0 };
  }
}
