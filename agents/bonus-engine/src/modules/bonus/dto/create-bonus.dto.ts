import { IsEnum, IsString, IsNumber, IsOptional, IsBoolean, IsDateString, IsObject, Min, Max } from 'class-validator';
import { Transform } from 'class-transformer';
import { BonusType, BonusStatus, BonusReleaseType } from '../entities/bonus.entity';

export class CreateBonusDto {
  @IsString()
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @Transform(({ value }) => typeof value === 'string' ? value.toUpperCase() : value)
  @IsEnum(BonusType)
  type: BonusType;

  @Transform(({ value }) => typeof value === 'string' ? value.toUpperCase() : value)
  @IsEnum(BonusStatus)
  @IsOptional()
  status?: BonusStatus;

  @IsNumber()
  @IsOptional()
  amount?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  percentage?: number;

  @IsNumber()
  @IsOptional()
  minDeposit?: number;

  @IsNumber()
  @IsOptional()
  maxBonus?: number;

  @IsNumber()
  @Min(1)
  wageringMultiplier: number;

  @IsNumber()
  @Min(1)
  validityDays: number;

  @IsNumber()
  @IsOptional()
  freeSpinsCount?: number;

  @IsString()
  @IsOptional()
  freeSpinsGame?: string;

  @IsNumber()
  @IsOptional()
  freeBetAmount?: number;

  @IsObject()
  @IsOptional()
  eligibilityCriteria?: Record<string, any>;

  @IsObject()
  @IsOptional()
  gameContributions?: Record<string, number>;

  @IsObject()
  @IsOptional()
  termsAndConditions?: Record<string, any>;

  @IsNumber()
  @IsOptional()
  priority?: number;

  @IsBoolean()
  @IsOptional()
  isAutoClaim?: boolean;

  @IsBoolean()
  @IsOptional()
  requiresCode?: boolean;

  @IsBoolean()
  @IsOptional()
  isSticky?: boolean;

  @IsEnum(BonusReleaseType)
  @IsOptional()
  releaseType?: BonusReleaseType;

  @IsString()
  @IsOptional()
  bonusCode?: string;

  @IsDateString()
  @IsOptional()
  startDate?: Date;

  @IsDateString()
  @IsOptional()
  endDate?: Date;

  @IsString()
  @IsOptional()
  campaignId?: string;

  @IsNumber()
  @IsOptional()
  maxPlayersCount?: number;

  @IsBoolean()
  @IsOptional()
  stackable?: boolean;
}
