import { IsOptional, IsString, IsBoolean, IsNumber, IsDateString, IsEnum, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

export enum PromoType {
  GENERAL = 'general',
  DEPOSIT = 'deposit',
  CASHBACK = 'cashback',
  TOURNAMENT = 'tournament',
  FREE_SPINS = 'free_spins',
}

export class CreatePromotionDto {
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsOptional()
  @IsString()
  terms?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @IsEnum(PromoType)
  promoType?: PromoType = PromoType.GENERAL;

  @IsOptional()
  @IsString()
  bonusId?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean = true;
}

export class UpdatePromotionDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsOptional()
  @IsString()
  terms?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @IsEnum(PromoType)
  promoType?: PromoType;

  @IsOptional()
  @IsString()
  bonusId?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class PromotionQueryDto {
  @IsOptional()
  @IsEnum(PromoType)
  promoType?: PromoType;

  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  isActive?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;
}
