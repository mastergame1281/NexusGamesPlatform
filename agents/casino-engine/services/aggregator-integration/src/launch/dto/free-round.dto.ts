import {
  IsString,
  IsNumber,
  IsOptional,
  IsEnum,
  IsUUID,
  IsDateString,
  IsArray,
  Min,
  Max,
  MaxLength,
  IsPositive,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type, Transform } from 'class-transformer';
import { FreeRoundStatus } from '../../entities/free-round.entity';

// ============ Request DTOs ============

export class ListFreeRoundsDto {
  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @Min(0)
  page?: number = 0;

  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional({ enum: FreeRoundStatus, isArray: true })
  @IsOptional()
  @Transform(({ value }) => (Array.isArray(value) ? value : [value]))
  @IsEnum(FreeRoundStatus, { each: true })
  status?: FreeRoundStatus[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  playerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  gameId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  providerCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dateFrom?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dateTo?: string;

  @ApiPropertyOptional({ enum: ['createdAt', 'validUntil', 'rounds'] })
  @IsOptional()
  @IsString()
  sortBy?: 'createdAt' | 'validUntil' | 'rounds' = 'createdAt';

  @ApiPropertyOptional({ enum: ['asc', 'desc'] })
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc' = 'desc';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Filter by tenant ID' })
  @IsOptional()
  @IsString()
  tenantId?: string;
}

export class CreateFreeRoundDto {
  @ApiProperty({ description: 'Player UUID' })
  @IsUUID()
  playerId: string;

  @ApiProperty({ description: 'Game ID' })
  @IsString()
  gameId: string;

  @ApiProperty({ description: 'Provider code (e.g., GSC, PRAGMATIC)' })
  @IsString()
  providerCode: string;

  @ApiProperty({ description: 'Number of free rounds', minimum: 1, maximum: 500 })
  @IsNumber()
  @Min(1)
  @Max(500)
  rounds: number;

  @ApiProperty({ description: 'Bet level', minimum: 1 })
  @IsNumber()
  @Min(1)
  betLevel: number;

  @ApiProperty({ description: 'Bet amount per round' })
  @IsNumber()
  @IsPositive()
  betAmount: number;

  @ApiProperty({ description: 'Currency code (ISO 4217)', example: 'USD' })
  @IsString()
  @MaxLength(3)
  currency: string;

  @ApiProperty({ description: 'Valid from date (ISO 8601)' })
  @IsDateString()
  validFrom: string;

  @ApiProperty({ description: 'Valid until date (ISO 8601)' })
  @IsDateString()
  validUntil: string;

  @ApiPropertyOptional({ description: 'Admin notes', maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @ApiPropertyOptional({ description: 'Tenant ID (auto-filled from token)' })
  @IsOptional()
  @IsUUID()
  tenantId?: string;
}

export class CancelFreeRoundDto {
  @ApiProperty({ description: 'Free round UUID' })
  @IsUUID()
  freeRoundId: string;

  @ApiPropertyOptional({ description: 'Cancellation reason', maxLength: 255 })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;
}

export class BulkCreateFreeRoundDto {
  @ApiProperty({ description: 'Player UUIDs', type: [String] })
  @IsArray()
  @IsUUID('4', { each: true })
  playerIds: string[];

  @ApiProperty({ description: 'Game ID' })
  @IsString()
  gameId: string;

  @ApiProperty({ description: 'Provider code' })
  @IsString()
  providerCode: string;

  @ApiProperty({ description: 'Number of free rounds', minimum: 1, maximum: 500 })
  @IsNumber()
  @Min(1)
  @Max(500)
  rounds: number;

  @ApiProperty({ description: 'Bet level', minimum: 1 })
  @IsNumber()
  @Min(1)
  betLevel: number;

  @ApiProperty({ description: 'Bet amount per round' })
  @IsNumber()
  @IsPositive()
  betAmount: number;

  @ApiProperty({ description: 'Currency code' })
  @IsString()
  @MaxLength(3)
  currency: string;

  @ApiProperty({ description: 'Valid from date' })
  @IsDateString()
  validFrom: string;

  @ApiProperty({ description: 'Valid until date' })
  @IsDateString()
  validUntil: string;

  @ApiPropertyOptional({ description: 'Admin notes' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

// ============ Response DTOs ============

export class FreeRoundResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  playerId: string;

  @ApiProperty()
  playerUsername: string;

  @ApiProperty()
  gameId: string;

  @ApiProperty()
  gameName: string;

  @ApiProperty()
  providerCode: string;

  @ApiProperty()
  rounds: number;

  @ApiProperty()
  usedRounds: number;

  @ApiProperty()
  remainingRounds: number;

  @ApiProperty()
  betLevel: number;

  @ApiProperty()
  betAmount: number;

  @ApiProperty()
  currency: string;

  @ApiProperty({ enum: FreeRoundStatus })
  status: FreeRoundStatus;

  @ApiProperty()
  validFrom: string;

  @ApiProperty()
  validUntil: string;

  @ApiPropertyOptional()
  createdBy?: string;

  @ApiProperty()
  createdAt: string;

  @ApiPropertyOptional()
  notes?: string;
}

export class PaginationDto {
  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;

  @ApiProperty()
  total: number;

  @ApiProperty()
  totalPages: number;
}

export class PaginatedFreeRoundsResponseDto {
  @ApiProperty({ type: [FreeRoundResponseDto] })
  data: FreeRoundResponseDto[];

  @ApiProperty({ type: PaginationDto })
  pagination: PaginationDto;
}

export class CreateFreeRoundResponseDto {
  @ApiProperty()
  success: boolean;

  @ApiProperty({ type: FreeRoundResponseDto })
  data: FreeRoundResponseDto;

  @ApiProperty()
  message: string;
}

export class CancelFreeRoundResponseDto {
  @ApiProperty()
  success: boolean;

  @ApiProperty()
  data: {
    id: string;
    status: FreeRoundStatus;
    cancelledAt: string;
  };

  @ApiProperty()
  message: string;
}

export class BulkCreateFreeRoundResponseDto {
  @ApiProperty()
  success: boolean;

  @ApiProperty()
  data: {
    created: number;
    failed: number;
    freeRounds: FreeRoundResponseDto[];
    errors: Array<{ playerId: string; error: string }>;
  };

  @ApiProperty()
  message: string;
}
