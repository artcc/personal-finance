import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ListQueryDto,
  MoneyDto,
  MoneyInputDto,
  PageDto,
} from '../../../shared/http/financial.dto.js';
import { currencies, type Currency } from '../../../shared/domain/currency.js';
import { investmentMetadataSchema } from '../../../shared/application/asset-input.js';
import {
  DatedAmountDto,
  LinkedPlanDto,
  PlanningLinkInputDto,
} from '../../../shared/http/asset.dto.js';

export class InvestmentMetadataDto {
  @ApiProperty({ type: String, maxLength: 120 }) name!: string;
  @ApiProperty({ type: String, nullable: true }) platform!: string | null;
  @ApiProperty({ type: String, nullable: true }) ticker!: string | null;
  @ApiProperty({ type: String, enum: investmentMetadataSchema.shape.kind.options }) kind!:
    'fund' | 'pension' | 'crypto' | 'other';
}
export class InvestmentCreateDto extends InvestmentMetadataDto {
  @ApiPropertyOptional({
    type: () => MoneyInputDto,
    description:
      'Confirmed capital at creation, recorded as an opening position dated today in contributions mode.',
  })
  openingAmount?: MoneyInputDto;
  @ApiProperty({ type: String, enum: ['contributions', 'units'] }) mode!: 'contributions' | 'units';
  @ApiProperty({ type: () => PlanningLinkInputDto, nullable: true })
  planning!: PlanningLinkInputDto | null;
}
export class InvestmentUpdateDto extends InvestmentMetadataDto {
  @ApiProperty({ type: Number }) expectedVersion!: number;
  @ApiProperty({ type: () => PlanningLinkInputDto, nullable: true })
  planning!: PlanningLinkInputDto | null;
}
export class CoinMarketCapQuoteDto {
  @ApiProperty({ type: Number, minimum: 1 }) coinMarketCapId!: number;
  @ApiProperty({ type: String }) assetName!: string;
  @ApiProperty({ type: String }) symbol!: string;
  @ApiProperty({ type: String, enum: [...currencies] }) currency!: Currency;
  @ApiProperty({ type: String, example: '0.42' }) unitPrice!: string;
  @ApiProperty({ type: String, format: 'date-time' }) asOf!: string;
  @ApiProperty({ type: () => MoneyDto, nullable: true })
  estimatedValue!: MoneyDto | null;
}
export class CryptoQuoteItemDto {
  @ApiProperty({ type: String, format: 'uuid' }) investmentId!: string;
  @ApiProperty({ type: String, nullable: true }) ticker!: string | null;
  @ApiProperty({ type: () => CoinMarketCapQuoteDto, nullable: true })
  quote!: CoinMarketCapQuoteDto | null;
}
export class CryptoQuotesDto {
  @ApiProperty({ type: Boolean }) configured!: boolean;
  @ApiProperty({ type: CryptoQuoteItemDto, isArray: true }) items!: CryptoQuoteItemDto[];
}
export class MovementSummaryDto {
  @ApiProperty({ type: String, nullable: true }) units!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Weighted mean price per unit in major workspace currency units for active purchases only. Null without purchases.',
    example: '50000.125',
  })
  averagePurchasePrice!: string | null;
  @ApiProperty({ type: () => MoneyDto }) moneyIn!: MoneyDto;
  @ApiProperty({ type: () => MoneyDto }) moneyOut!: MoneyDto;
  @ApiProperty({ type: () => MoneyDto }) netCashFlow!: MoneyDto;
  @ApiProperty({ type: Boolean }) openingCapitalUnknown!: boolean;
  @ApiProperty({ type: String, nullable: true }) lastMovementDate!: string | null;
}
export class InvestmentDto extends InvestmentMetadataDto {
  @ApiProperty({
    type: () => MoneyDto,
    nullable: true,
    description:
      'Scheduled contributions through the selected month end. Null without a plan or outside the supported monetary range.',
  })
  plannedThroughMonth!: MoneyDto | null;
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
  @ApiProperty({ type: String, nullable: true }) archivedFromMonth!: string | null;
  @ApiProperty({ type: Number }) version!: number;
  @ApiProperty({ type: String, enum: ['contributions', 'units'] }) mode!: 'contributions' | 'units';
  @ApiProperty({ type: () => LinkedPlanDto, nullable: true }) planning!: LinkedPlanDto | null;
  @ApiProperty({ type: () => MovementSummaryDto }) summary!: MovementSummaryDto;
  @ApiProperty({ type: () => DatedAmountDto, nullable: true })
  latestValuation!: DatedAmountDto | null;
  @ApiProperty({ type: Boolean }) valuationStale!: boolean;
}
export class OpeningEstimateDto {
  @ApiProperty({ type: () => MoneyInputDto }) amount!: MoneyInputDto;
  @ApiProperty({ type: String, format: 'date' }) startsOn!: string;
  @ApiProperty({ type: String, format: 'date', nullable: true }) endsOn!: string | null;
  @ApiProperty({ type: Number, minimum: 1, maximum: 31, nullable: true }) dueDay!: number | null;
}
export class InvestmentListQueryDto extends ListQueryDto {
  @ApiPropertyOptional({ type: String, enum: investmentMetadataSchema.shape.kind.options })
  kind?: InvestmentMetadataDto['kind'];
}
export class InvestmentTotalsDto {
  @ApiProperty({ type: MoneyDto }) monthlyCharge!: MoneyDto;
  @ApiProperty({ type: MoneyDto }) moneyIn!: MoneyDto;
  @ApiProperty({ type: MoneyDto }) moneyOut!: MoneyDto;
  @ApiProperty({ type: MoneyDto }) netCashFlow!: MoneyDto;
  @ApiProperty({ type: Boolean }) openingCapitalUnknown!: boolean;
}
export class InvestmentsPageDto extends PageDto {
  @ApiProperty({ type: InvestmentTotalsDto }) totals!: InvestmentTotalsDto;
  @ApiProperty({
    type: String,
    enum: investmentMetadataSchema.shape.kind.options,
    isArray: true,
    description:
      'Kinds present for this user, month and archive setting, before search, kind filtering and pagination.',
  })
  availableKinds!: InvestmentMetadataDto['kind'][];
  @ApiProperty({ type: InvestmentDto, isArray: true }) items!: InvestmentDto[];
}
export class MovementInputDto {
  @ApiProperty({ type: String, format: 'date' }) date!: string;
  @ApiProperty({ type: String, enum: ['opening', 'contribution', 'withdrawal', 'buy', 'sell'] })
  kind!: 'opening' | 'contribution' | 'withdrawal' | 'buy' | 'sell';
  @ApiProperty({ type: String, nullable: true }) quantity!: string | null;
  @ApiProperty({ type: () => MoneyInputDto, nullable: true }) amount!: MoneyInputDto | null;
  @ApiProperty({ type: String, nullable: true, maxLength: 500 }) note!: string | null;
}
export class MovementWriteDto {
  @ApiProperty({ type: Number }) expectedVersion!: number;
  @ApiProperty({ type: () => MovementInputDto }) input!: MovementInputDto;
}
export class MovementCorrectionDto extends MovementWriteDto {
  @ApiProperty({ type: String, minLength: 1, maxLength: 500 }) reason!: string;
}
export class MovementDto extends MovementInputDto {
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
  @ApiProperty({ type: Number }) sequence!: number;
  @ApiProperty({ type: Number }) orderSequence!: number;
  @ApiProperty({ type: String, nullable: true }) voidedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) voidReason!: string | null;
  @ApiProperty({ type: String, nullable: true }) replacesId!: string | null;
}
export class MovementsPageDto extends PageDto {
  @ApiProperty({ type: MovementDto, isArray: true }) items!: MovementDto[];
}
