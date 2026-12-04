import { Body, Controller, Delete, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { ApiBody, ApiNoContentResponse, ApiParam, ApiProperty, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentSession } from '../../modules/identity/http/access.js';
import type { SessionRecord } from '../../modules/identity/application/identity.ports.js';
import {
  parseFinancial,
  resourceId,
  sourceArchiveSchema,
  versionSchema,
} from '../application/financial-input.js';
import { RecordLifecycle, resourceKinds } from '../infrastructure/record-lifecycle.js';
import { FinancialApi, CsrfHeader } from './financial.dto.js';

class DeleteRecordDto {
  @ApiProperty({ type: Number, minimum: 1 }) expectedVersion!: number;
}
class ArchiveAssetDto extends DeleteRecordDto {
  @ApiProperty({ type: String, example: '2026-12' }) archivedFromMonth!: string;
  @ApiProperty({ type: Number, nullable: true }) planningVersion!: number | null;
}
@FinancialApi()
@ApiTags('record-lifecycle')
@Controller('records')
export class RecordLifecycleController {
  constructor(@Inject(RecordLifecycle) private readonly lifecycle: RecordLifecycle) {}
  @Delete(':kind/:id')
  @ApiParam({ name: 'kind', enum: [...resourceKinds] })
  @HttpCode(204)
  @CsrfHeader()
  @ApiNoContentResponse()
  @ApiBody({ type: DeleteRecordDto })
  remove(
    @CurrentSession() session: SessionRecord,
    @Param('kind') kind: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const { expectedVersion } = parseFinancial(
      z.object({ expectedVersion: versionSchema }).strict(),
      body,
    );
    return this.lifecycle.remove(
      session.user.id,
      parseFinancial(z.enum(resourceKinds), kind),
      resourceId(id),
      expectedVersion,
    );
  }
  @Post(':kind/:id/archive')
  @ApiParam({ name: 'kind', enum: ['financing', 'investment'] })
  @HttpCode(204)
  @CsrfHeader()
  @ApiNoContentResponse()
  @ApiBody({ type: ArchiveAssetDto })
  archive(
    @CurrentSession() session: SessionRecord,
    @Param('kind') kind: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const { expectedVersion, archivedFromMonth, planningVersion } = parseFinancial(
      sourceArchiveSchema.extend({ planningVersion: versionSchema.nullable() }),
      body,
    );
    return this.lifecycle.archiveAsset(
      session.user.id,
      parseFinancial(z.enum(['financing', 'investment']), kind),
      resourceId(id),
      expectedVersion,
      archivedFromMonth,
      planningVersion,
    );
  }
}
