import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DefinitionDto,
  MoneyDto,
  MoneyInputDto,
  PageDto,
} from '../../../shared/http/financial.dto.js';
import { incomeKinds, type IncomeDefinition, type IncomeKind } from '../domain/income.js';
import { ThumbnailDto } from '../../../shared/http/thumbnail.dto.js';

export class IncomeDefinitionDto extends DefinitionDto implements IncomeDefinition {
  @ApiProperty({ type: String, enum: [...incomeKinds] }) kind!: IncomeKind;
  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: 12 }) annualReceiptMonth?:
    number | undefined;
  @ApiPropertyOptional({
    type: () => MoneyInputDto,
    description: 'Required only for other income. The full net amount is spendable.',
  })
  netAmount?: MoneyInputDto | undefined;
  @ApiProperty({ type: () => MoneyInputDto, nullable: true }) netSalary!: MoneyInputDto | null;
  @ApiPropertyOptional({
    type: () => MoneyInputDto,
    description: 'Fixed gross annual salary, for reference only.',
  })
  annualGrossSalary?: MoneyInputDto | undefined;
  @ApiPropertyOptional({
    type: String,
    description: 'Maximum annual bonus as a fraction of fixed gross salary (0 to 1).',
  })
  maximumBonusRate?: string | undefined;
  @ApiProperty({ type: () => MoneyInputDto, nullable: true }) base!: MoneyInputDto | null;
  @ApiProperty({ type: String, nullable: true }) hourlyRate!: string | null;
  @ApiProperty({ type: String, nullable: true }) hours!: string | null;
  @ApiProperty({ type: String }) vatRate!: string;
  @ApiProperty({ type: String }) withholdingRate!: string;
  @ApiProperty({ type: String }) commissionRate!: string;
}
export class IncomePreviewDto {
  @ApiProperty({ type: () => IncomeDefinitionDto }) input!: IncomeDefinitionDto;
}
export class SalaryTermsDto {
  @ApiProperty({ type: () => MoneyInputDto }) annualGrossSalary!: MoneyInputDto;
  @ApiPropertyOptional({ type: String, example: '0.10' }) maximumBonusRate?: string;
}
export class SalaryMaximumDto {
  @ApiProperty({ type: () => MoneyDto }) maximumBonus!: MoneyDto;
  @ApiProperty({ type: () => MoneyDto }) maximumAnnualGross!: MoneyDto;
}
export class IncomeWriteDto extends ThumbnailDto {
  @ApiProperty({ type: () => IncomeDefinitionDto }) input!: IncomeDefinitionDto;
}
export class IncomeRevisionWriteDto extends IncomeWriteDto {
  @ApiProperty({ type: Number }) expectedVersion!: number;
}
export class IncomeTotalsDto {
  @ApiProperty({ type: () => MoneyDto }) spendableIncome!: MoneyDto;
}
export class IncomeCalculationDto extends IncomeTotalsDto {
  @ApiProperty({ type: () => MoneyDto }) base!: MoneyDto;
  @ApiProperty({ type: () => MoneyDto }) vat!: MoneyDto;
  @ApiProperty({ type: () => MoneyDto }) withholding!: MoneyDto;
  @ApiProperty({ type: () => MoneyDto }) commission!: MoneyDto;
  @ApiProperty({ type: () => MoneyDto }) expectedCash!: MoneyDto;
  @ApiProperty({ type: () => MoneyDto }) taxReserve!: MoneyDto;
}
export class IncomeRevisionDto extends IncomePreviewDto {
  @ApiPropertyOptional({ type: () => SalaryMaximumDto }) salaryMaximum?: SalaryMaximumDto;
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
  @ApiProperty({ type: Number }) version!: number;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: string;
  @ApiProperty({ type: () => IncomeCalculationDto }) calculation!: IncomeCalculationDto;
}
export class IncomeRecordDto extends ThumbnailDto {
  @ApiProperty({ type: String }) latestEffectiveFromMonth!: string;
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
  @ApiProperty({ type: Number }) version!: number;
  @ApiProperty({ type: String, nullable: true }) archivedFromMonth!: string | null;
  @ApiProperty({ type: String, enum: ['monthly', 'annual', 'once'] }) recurrence!:
    'monthly' | 'annual' | 'once';
  @ApiProperty({ type: String, nullable: true }) oneOffMonth!: string | null;
  @ApiProperty({ type: () => IncomeRevisionDto }) revision!: IncomeRevisionDto;
  @ApiProperty({ type: Boolean }) active!: boolean;
  @ApiProperty({ type: () => IncomeCalculationDto }) calculation!: IncomeCalculationDto;
}
export class IncomePageDto extends PageDto {
  @ApiProperty({ type: IncomeTotalsDto }) totals!: IncomeTotalsDto;
  @ApiProperty({ type: IncomeRecordDto, isArray: true }) items!: IncomeRecordDto[];
}
export class IncomeDetailDto extends PageDto {
  @ApiProperty({ type: () => IncomeRecordDto }) current!: IncomeRecordDto;
  @ApiProperty({ type: IncomeRevisionDto, isArray: true }) history!: IncomeRevisionDto[];
}
