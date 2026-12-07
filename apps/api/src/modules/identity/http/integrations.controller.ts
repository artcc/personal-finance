import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import {
  ApiBody,
  ApiCookieAuth,
  ApiTags,
  ApiConflictResponse,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
  ApiUnprocessableEntityResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiProperty,
} from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentSession } from './access.js';
import type { SessionRecord } from '../application/identity.ports.js';
import { McpAccess } from '../infrastructure/mcp-access.js';
import { CsrfHeader } from '../../../shared/http/financial.dto.js';
import { HttpErrorDto } from '../../../shared/http-error.dto.js';
import { parseFinancial, resourceId } from '../../../shared/application/financial-input.js';

class McpStatusDto {
  @ApiProperty({ type: String, nullable: true }) id!: string | null;
  @ApiProperty({ type: Boolean }) write!: boolean;
  @ApiProperty({ type: String, nullable: true }) createdAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) lastUsedAt!: string | null;
}
class McpActivationDto {
  @ApiProperty({ type: Boolean }) write!: boolean;
}
class McpSecretDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) token!: string;
}

@ApiTags('integrations')
@ApiCookieAuth('session')
@ApiUnauthorizedResponse({ type: HttpErrorDto })
@ApiForbiddenResponse({ type: HttpErrorDto })
@ApiConflictResponse({ type: HttpErrorDto })
@ApiUnprocessableEntityResponse({ type: HttpErrorDto })
@Controller('integrations/mcp')
export class IntegrationsController {
  constructor(@Inject(McpAccess) private readonly access: McpAccess) {}
  @Get()
  @ApiOkResponse({ type: McpStatusDto })
  status(@CurrentSession() session: SessionRecord) {
    return this.access.status(session);
  }

  @Post()
  @CsrfHeader()
  @ApiBody({ type: McpActivationDto })
  @ApiCreatedResponse({ type: McpSecretDto })
  activate(@CurrentSession() session: SessionRecord, @Body() body: unknown) {
    const input = parseFinancial(z.strictObject({ write: z.boolean() }), body);
    return this.access.activate(session, input.write);
  }
  @Delete(':id')
  @HttpCode(204)
  @CsrfHeader()
  @ApiNoContentResponse()
  deactivate(@CurrentSession() session: SessionRecord, @Param('id') id: string) {
    return this.access.deactivate(session, resourceId(id));
  }
}
