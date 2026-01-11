import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsNumber,
  IsOptional,
  IsDateString,
  IsEnum,
  IsBoolean,
  Min,
  Max,
  IsArray,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { LimitType } from '../entities/player-limit.entity';
import { ExclusionType } from '../entities/self-exclusion.entity';

// Limit DTOs
export class SetLimitDto {
  @ApiProperty()
  @IsString()
  playerId: string;

  @ApiProperty({ enum: LimitType })
  @IsEnum(LimitType)
  limitType: LimitType;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  value: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  currency?: string;
}

export class PlayerLimitsResponseDto {
  @ApiPropertyOptional()
  dailyDeposit?: any;

  @ApiPropertyOptional()
  weeklyDeposit?: any;

  @ApiPropertyOptional()
  monthlyDeposit?: any;

  @ApiPropertyOptional()
  dailyLoss?: any;

  @ApiPropertyOptional()
  weeklyLoss?: any;

  @ApiPropertyOptional()
  monthlyLoss?: any;

  @ApiPropertyOptional()
  sessionTime?: any;
}

export class CheckDepositDto {
  @ApiProperty()
  @IsString()
  playerId: string;

  @ApiProperty()
  @IsNumber()
  amount: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  currency?: string;
}

// Cooling Off DTOs
export class CoolingOffDto {
  @ApiProperty()
  @IsString()
  playerId: string;

  @ApiProperty({ description: 'Duration in hours' })
  @IsNumber()
  @Min(1)
  @Max(168) // 7 days max
  durationHours: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

// Self-Exclusion DTOs
export class SelfExclusionDto {
  @ApiProperty()
  @IsString()
  playerId: string;

  @ApiProperty({ description: 'Duration in days' })
  @IsNumber()
  @Min(1)
  durationDays: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({ description: 'Products to exclude from', default: ['all'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  excludedProducts?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  jurisdiction?: string;
}

export class AcknowledgeExclusionDto {
  @ApiProperty()
  @IsString()
  playerId: string;

  @ApiProperty()
  @IsString()
  exclusionId: string;

  @ApiProperty()
  @IsString()
  ipAddress: string;

  @ApiProperty()
  @IsString()
  userAgent: string;
}

// Gamstop DTOs
export class GamstopCheckDto {
  @ApiProperty()
  @IsString()
  playerId: string;

  @ApiProperty()
  @IsString()
  firstName: string;

  @ApiProperty()
  @IsString()
  lastName: string;

  @ApiProperty()
  @IsDateString()
  dateOfBirth: string;

  @ApiProperty()
  @IsString()
  postcode: string;

  @ApiProperty()
  @IsString()
  email: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  buildingNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mobileNumber?: string;
}

// RG Alert DTOs
export class RgAlertFiltersDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  playerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  type?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dateFrom?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dateTo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => parseInt(value, 10))
  page?: number = 0;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => parseInt(value, 10))
  limit?: number = 20;
}

// RG Status Response
export class RgStatusDto {
  @ApiProperty()
  playerId: string;

  @ApiProperty()
  isExcluded: boolean;

  @ApiProperty()
  isCoolingOff: boolean;

  @ApiProperty()
  isGamstopExcluded: boolean;

  @ApiPropertyOptional()
  exclusionEndDate?: Date;

  @ApiPropertyOptional()
  coolingOffEndDate?: Date;

  @ApiProperty()
  limits: PlayerLimitsResponseDto;

  @ApiProperty()
  canPlay: boolean;

  @ApiPropertyOptional()
  blockReason?: string;
}
