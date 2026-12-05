import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
export class DeletionVersionDto {
  @ApiProperty({
    type: String,
    description: 'Workspace version reviewed for deletion.',
    pattern: '^[0-9a-f]{64}$',
  })
  version!: string;
}
export class ImportPreviewDto {
  @ApiProperty({ type: Number }) formatVersion!: number;
  @ApiProperty({ type: String, format: 'date-time' }) exportedAt!: string;
  @ApiProperty({ type: String }) fingerprint!: string;
  @ApiProperty({ type: Object, additionalProperties: { type: 'integer' } }) counts!: Record<
    string,
    number
  >;
  @ApiProperty({ type: Number }) totalRecords!: number;
  @ApiProperty({
    type: Boolean,
    description: 'True if import is possible without replacing existing data.',
  })
  canImport!: boolean;
  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Confirmation token for replacing a nonempty workspace with this file. Null for an empty workspace.',
  })
  replacementToken!: string | null;
}
export class ImportRequestDto {
  @ApiPropertyOptional({
    type: String,
    pattern: '^[0-9a-f]{64}$',
    description:
      'Send only after explicit confirmation to replace the reviewed workspace. Omitting it only allows importing into an empty workspace.',
  })
  replacementToken?: string;
  @ApiProperty({ type: Object, additionalProperties: true }) document!: Record<string, unknown>;
  @ApiProperty({ type: String }) fingerprint!: string;
}
export class ImportResultDto {
  @ApiProperty({ type: Object, additionalProperties: { type: 'integer' } }) counts!: Record<
    string,
    number
  >;
  @ApiProperty({ type: Number }) totalRecords!: number;
}
