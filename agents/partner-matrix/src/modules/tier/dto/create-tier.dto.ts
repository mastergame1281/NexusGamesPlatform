import {
  IsString,
  IsInt,
  IsBoolean,
  IsOptional,
  IsObject,
  IsEnum,
  ValidateNested,
  IsNumber,
  Min,
  Max,
  MinLength,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export enum DealTypeEnum {
  REVENUE_SHARE = 'REVENUE_SHARE',
  CPA = 'CPA',
  HYBRID = 'HYBRID',
  TURNOVER = 'TURNOVER',
}

export enum CalculationPeriodEnum {
  DAILY = 'DAILY',
  WEEKLY = 'WEEKLY',
  BIWEEKLY = 'BIWEEKLY',
  MONTHLY = 'MONTHLY',
}

export class DeductionsDto {
  @ApiPropertyOptional({ description: 'Deduct actual bonus costs', default: false })
  @IsOptional()
  @IsBoolean()
  bonusDeduction?: boolean;

  @ApiPropertyOptional({ description: 'Fixed bonus deduction percentage (0-100)', example: 5 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  bonusDeductionPercentage?: number;

  @ApiPropertyOptional({ description: 'Deduct payment processing costs', default: false })
  @IsOptional()
  @IsBoolean()
  paymentProcessingFee?: boolean;

  @ApiPropertyOptional({ description: 'Payment processing percentage (0-100)', example: 3.5 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  paymentProcessingPercentage?: number;

  @ApiPropertyOptional({ description: 'Platform fee percentage (0-100)', example: 2 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  platformFeePercentage?: number;

  @ApiPropertyOptional({ description: 'Admin fee percentage (0-100)', example: 1 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  adminFeePercentage?: number;

  @ApiPropertyOptional({ description: 'Deduct chargeback losses', default: false })
  @IsOptional()
  @IsBoolean()
  chargebackDeduction?: boolean;

  @ApiPropertyOptional({ description: 'Deduct fraud losses', default: false })
  @IsOptional()
  @IsBoolean()
  fraudDeduction?: boolean;

  @ApiPropertyOptional({ description: 'Royalty/License fee percentage (0-100)', example: 1.5 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  royaltyFeePercentage?: number;

  @ApiPropertyOptional({ description: 'Tax withholding percentage (0-100)', example: 10 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  taxWithholdingPercentage?: number;

  @ApiPropertyOptional({ description: 'Progressive jackpot pool contribution percentage', example: 2.5 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  jackpotContribution?: number;

  @ApiPropertyOptional({ description: 'Game provider royalty/fee percentage', example: 3 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  gameProviderFee?: number;

  @ApiPropertyOptional({ description: 'Deduct voided/cancelled bets', default: false })
  @IsOptional()
  @IsBoolean()
  returnedStakes?: boolean;

  @ApiPropertyOptional({ description: 'Deduct player compensation/credits', default: false })
  @IsOptional()
  @IsBoolean()
  refundsCredits?: boolean;

  @ApiPropertyOptional({ description: 'Deduct VIP rebates and comp points value', default: false })
  @IsOptional()
  @IsBoolean()
  loyaltyProgramCosts?: boolean;

  @ApiPropertyOptional({ description: 'Foreign exchange conversion fee percentage', example: 1.5 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  fxFees?: number;
}

export class DealConfigDto {
  @ApiProperty({ enum: DealTypeEnum, description: 'Type of commission deal' })
  @IsEnum(DealTypeEnum)
  dealType: DealTypeEnum;

  @ApiPropertyOptional({ description: 'Revenue share percentage (0-100)', example: 25 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  revSharePercentage?: number;

  @ApiPropertyOptional({ description: 'CPA amount per conversion', example: 50 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  cpaAmount?: number;

  @ApiPropertyOptional({ description: 'Minimum deposit to qualify for CPA', example: 20 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  cpaQualifyingDeposit?: number;

  @ApiPropertyOptional({ description: 'Hybrid deal configuration', type: Object })
  @IsOptional()
  @IsObject()
  hybridConfig?: Record<string, any>;

  @ApiProperty({ description: 'Currency code', example: 'USD' })
  @IsString()
  @MinLength(3)
  @MaxLength(3)
  currency: string;

  @ApiProperty({ enum: CalculationPeriodEnum, description: 'Commission calculation period' })
  @IsEnum(CalculationPeriodEnum)
  calculationPeriod: CalculationPeriodEnum;

  @ApiProperty({ description: 'Whether negative balance carries over', default: true })
  @IsBoolean()
  negativeCarryover: boolean;

  @ApiPropertyOptional({ description: 'Exclude high rollers from calculations', default: false })
  @IsOptional()
  @IsBoolean()
  highRollerExclusion?: boolean;

  @ApiPropertyOptional({ description: 'Product-specific rates', type: Object })
  @IsOptional()
  @IsObject()
  productRates?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Commission deductions configuration', type: DeductionsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => DeductionsDto)
  deductions?: DeductionsDto;
}

export class PromotionCriteriaDto {
  @ApiPropertyOptional({ description: 'Minimum number of active players', example: 50 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  minActivePlayers?: number;

  @ApiPropertyOptional({ description: 'Minimum total deposits', example: 10000 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  minTotalDeposits?: number;

  @ApiPropertyOptional({ description: 'Minimum monthly revenue', example: 5000 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  minMonthlyRevenue?: number;

  @ApiPropertyOptional({ description: 'Minimum months active', example: 3 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  minMonthsActive?: number;
}

export class CreateTierDto {
  @ApiProperty({ description: 'Tier name (e.g., Bronze, Silver, Gold)', example: 'Silver' })
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  name: string;

  @ApiProperty({ description: 'Tier level for ordering (1 = lowest)', example: 2, minimum: 1 })
  @IsInt()
  @Min(1)
  level: number;

  @ApiPropertyOptional({ description: 'Whether this is the default tier for new affiliates', default: false })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @ApiProperty({ description: 'Deal configuration for this tier', type: DealConfigDto })
  @ValidateNested()
  @Type(() => DealConfigDto)
  dealConfig: DealConfigDto;

  @ApiPropertyOptional({ description: 'Auto-promotion criteria', type: PromotionCriteriaDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PromotionCriteriaDto)
  promotionCriteria?: PromotionCriteriaDto;

  @ApiPropertyOptional({ description: 'Whether the tier is active', default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
