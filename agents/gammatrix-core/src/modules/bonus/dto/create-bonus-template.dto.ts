import { IsString, IsEnum, IsOptional, IsNumber, IsBoolean, IsObject, IsDateString } from 'class-validator';
import { BonusType, TriggerType } from '../entities/bonus-template.entity';

export class CreateBonusTemplateDto {
  @IsString()
  tenantId: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(BonusType)
  bonusType: BonusType;

  @IsOptional()
  @IsString()
  code?: string;

  @IsEnum(TriggerType)
  triggerType: TriggerType;

  @IsObject()
  valueConfig: {
    type: 'percentage' | 'fixed' | 'free_spins';
    amount?: number;
    percentage?: number;
    maxAmount?: number;
    minDeposit?: number;
    currency?: string;
  };

  @IsObject()
  wageringConfig: {
    multiplier: number;
    wagerOnBonus: boolean;
    wagerOnDeposit: boolean;
    validityDays: number;
    maxBetAmount?: number;
  };

  @IsOptional()
  @IsObject()
  gameRestrictions?: any;

  @IsOptional()
  @IsObject()
  eligibilityCriteria?: any;

  @IsOptional()
  @IsNumber()
  totalBudget?: number;

  @IsOptional()
  @IsNumber()
  maxClaims?: number;

  @IsOptional()
  @IsDateString()
  validFrom?: string;

  @IsOptional()
  @IsDateString()
  validUntil?: string;

  @IsOptional()
  @IsNumber()
  priority?: number;

  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;
}
