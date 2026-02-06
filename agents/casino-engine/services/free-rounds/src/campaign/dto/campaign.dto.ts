import {
  IsString,
  IsNumber,
  IsOptional,
  IsBoolean,
  IsArray,
  IsDateString,
  Min,
  Max,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateCampaignDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsNumber()
  @Min(1)
  @Max(500)
  roundsCount: number;

  @IsOptional()
  @IsNumber()
  @Min(0.0001)
  coinValue?: number = 0.01;

  @IsOptional()
  @IsNumber()
  @Min(1)
  betLevel?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(0)
  wageringMultiplier?: number = 0;

  @IsOptional()
  @IsNumber()
  @Min(0)
  maxWinAmount?: number;

  @IsString()
  currency: string;

  @IsArray()
  @IsString({ each: true })
  @ArrayMinSize(1)
  gameIds: string[];

  @IsOptional()
  @IsString()
  providerCode?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(365)
  expiryDays?: number = 7;

  @IsDateString()
  startsAt: string;

  @IsOptional()
  @IsDateString()
  endsAt?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  maxAllocations?: number;

  @IsOptional()
  metadata?: Record<string, unknown>;
}

export class UpdateCampaignDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  wageringMultiplier?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  maxWinAmount?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMinSize(1)
  gameIds?: string[];

  @IsOptional()
  @IsString()
  providerCode?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(365)
  expiryDays?: number;

  @IsOptional()
  @IsDateString()
  endsAt?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(1)
  maxAllocations?: number;

  @IsOptional()
  metadata?: Record<string, unknown>;
}

export class CampaignQueryDto {
  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  isActive?: boolean;

  @IsOptional()
  @IsString()
  providerCode?: string;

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
  limit?: number = 50;
}
