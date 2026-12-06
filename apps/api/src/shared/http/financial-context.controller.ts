import { Body, Controller, Get, HttpCode, Inject, Put } from '@nestjs/common';
import {
  ApiBody,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentSession } from '../../modules/identity/http/access.js';
import type { SessionRecord } from '../../modules/identity/application/identity.ports.js';
import { currencies, workspaceCurrency, type Currency } from '../domain/currency.js';
import { parseFinancial } from '../application/financial-input.js';
import { WorkspaceSettings } from '../infrastructure/workspace-settings.js';
import { FinancialClock } from '../application/financial-clock.js';
import { CsrfHeader, FinancialApi } from './financial.dto.js';

class FinancialContextDto {
  @ApiProperty({ type: String }) month!: string;
  @ApiProperty({ type: String, format: 'date' }) today!: string;
  @ApiProperty({ type: String, enum: [...currencies] }) currency!: Currency;
}
@FinancialApi()
@ApiTags('financial-context')
@Controller('financial-context')
export class FinancialContextController {
  constructor(
    @Inject(FinancialClock) private readonly clock: FinancialClock,
    @Inject(WorkspaceSettings) private readonly settings: WorkspaceSettings,
  ) {}
  @Get()
  @ApiOkResponse({ type: FinancialContextDto })
  context(): FinancialContextDto {
    return { ...this.clock.context(), currency: workspaceCurrency() };
  }
  @Put('currency')
  @HttpCode(204)
  @CsrfHeader()
  @ApiNoContentResponse()
  @ApiBody({
    schema: {
      type: 'object',
      additionalProperties: false,
      required: ['currency', 'expectedCurrency'],
      properties: {
        currency: { type: 'string', enum: [...currencies] },
        expectedCurrency: { type: 'string', enum: [...currencies] },
      },
    },
  })
  changeCurrency(@CurrentSession() session: SessionRecord, @Body() body: unknown) {
    const input = parseFinancial(
      z.object({ currency: z.enum(currencies), expectedCurrency: z.enum(currencies) }).strict(),
      body,
    );
    return this.settings.changeCurrency(session.user.id, input.expectedCurrency, input.currency);
  }

  @Get('currency')
  @ApiOkResponse({
    schema: {
      type: 'object',
      required: ['currency', 'editable'],
      properties: {
        currency: { type: 'string', enum: [...currencies] },
        editable: { type: 'boolean' },
      },
    },
  })
  async currency(@CurrentSession() session: SessionRecord) {
    return {
      currency: workspaceCurrency(),
      editable: await this.settings.editable(session.user.id),
    };
  }
}
