import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  IsBoolean,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LimitType, LimitPeriod, LimitStatus } from '../entities/player-limit.entity';
import { RequestStatus, RequestType } from '../entities/limit-change-request.entity';

/**
 * DTO for setting or updating a player limit
 */
export class SetLimitDto {
  @ApiProperty({
    enum: LimitType,
    description: 'Type of limit to set',
    example: LimitType.DEPOSIT_DAILY,
  })
  @IsEnum(LimitType)
  limitType: LimitType;

  @ApiProperty({
    description: 'Limit amount in player currency',
    example: 100.0,
    minimum: 0,
  })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  amount: number;

  @ApiPropertyOptional({
    description: 'Optional metadata for the limit',
    example: { reason: 'Player requested', note: 'Setting initial limit' },
  })
  @IsOptional()
  metadata?: Record<string, any>;
}

/**
 * DTO for checking if a transaction is within limits
 */
export class CheckLimitDto {
  @ApiProperty({
    enum: LimitType,
    description: 'Type of limit to check',
    example: LimitType.DEPOSIT_DAILY,
  })
  @IsEnum(LimitType)
  limitType: LimitType;

  @ApiProperty({
    description: 'Amount to check against limit',
    example: 50.0,
    minimum: 0,
  })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  amount: number;

  @ApiProperty({
    description: 'Player ID',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  playerId: string;

  @ApiProperty({
    description: 'Tenant ID',
    example: 'tenant-001',
  })
  @IsString()
  tenantId: string;
}

/**
 * Response DTO for limit check
 */
export class CheckLimitResponseDto {
  @ApiProperty({
    description: 'Whether the transaction is allowed',
    example: true,
  })
  allowed: boolean;

  @ApiProperty({
    description: 'Remaining amount before hitting limit',
    example: 50.0,
  })
  remaining: number;

  @ApiProperty({
    description: 'Current limit amount',
    example: 100.0,
  })
  limitAmount: number;

  @ApiProperty({
    description: 'Amount already used in the period',
    example: 50.0,
  })
  usedAmount: number;

  @ApiProperty({
    enum: LimitType,
    description: 'Type of limit checked',
  })
  limitType: LimitType;

  @ApiPropertyOptional({
    description: 'Reason if not allowed',
    example: 'Daily deposit limit exceeded',
  })
  reason?: string;
}

/**
 * Response DTO for player limit
 */
export class PlayerLimitResponseDto {
  @ApiProperty({
    description: 'Limit ID',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({
    description: 'Player ID',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  playerId: string;

  @ApiProperty({
    enum: LimitType,
    description: 'Type of limit',
  })
  limitType: LimitType;

  @ApiProperty({
    enum: LimitPeriod,
    description: 'Limit period',
  })
  period: LimitPeriod;

  @ApiProperty({
    description: 'Limit amount',
    example: 100.0,
  })
  amount: number;

  @ApiProperty({
    enum: LimitStatus,
    description: 'Limit status',
  })
  status: LimitStatus;

  @ApiPropertyOptional({
    description: 'When the limit becomes effective',
    example: '2025-12-15T00:00:00.000Z',
  })
  effectiveAt?: Date;

  @ApiPropertyOptional({
    description: 'Previous limit amount',
    example: 50.0,
  })
  previousAmount?: number;

  @ApiProperty({
    description: 'Whether limit was set by player',
    example: true,
  })
  setByPlayer: boolean;

  @ApiProperty({
    description: 'When the limit was created',
  })
  createdAt: Date;

  @ApiProperty({
    description: 'When the limit was last updated',
  })
  updatedAt: Date;
}

/**
 * Response DTO for limit change request
 */
export class LimitChangeRequestResponseDto {
  @ApiProperty({
    description: 'Request ID',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({
    description: 'Player ID',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  playerId: string;

  @ApiProperty({
    enum: LimitType,
    description: 'Type of limit',
  })
  limitType: LimitType;

  @ApiProperty({
    enum: RequestType,
    description: 'Type of request',
  })
  requestType: RequestType;

  @ApiProperty({
    description: 'Current limit amount',
    example: 100.0,
  })
  currentAmount: number;

  @ApiProperty({
    description: 'Requested limit amount',
    example: 200.0,
  })
  requestedAmount: number;

  @ApiProperty({
    enum: RequestStatus,
    description: 'Request status',
  })
  status: RequestStatus;

  @ApiProperty({
    description: 'When the request was made',
  })
  requestedAt: Date;

  @ApiProperty({
    description: 'When the new limit becomes effective',
  })
  effectiveAt: Date;

  @ApiProperty({
    description: 'Cooling off period in hours',
    example: 24,
  })
  coolingOffHours: number;

  @ApiPropertyOptional({
    description: 'When the request was processed',
  })
  processedAt?: Date;
}

/**
 * DTO for cancelling a limit change request
 */
export class CancelLimitRequestDto {
  @ApiProperty({
    description: 'Request ID to cancel',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  requestId: string;

  @ApiPropertyOptional({
    description: 'Reason for cancellation',
    example: 'Changed my mind',
  })
  @IsOptional()
  @IsString()
  reason?: string;
}

/**
 * DTO for getting all player limits
 */
export class GetPlayerLimitsResponseDto {
  @ApiProperty({
    description: 'Active limits',
    type: [PlayerLimitResponseDto],
  })
  limits: PlayerLimitResponseDto[];

  @ApiProperty({
    description: 'Pending limit change requests',
    type: [LimitChangeRequestResponseDto],
  })
  pendingRequests: LimitChangeRequestResponseDto[];

  @ApiProperty({
    description: 'Current usage statistics',
    example: {
      dailyDeposits: 50.0,
      weeklyDeposits: 150.0,
      monthlyDeposits: 450.0,
      dailyLosses: 25.0,
      weeklyLosses: 75.0,
      monthlyLosses: 225.0,
      currentSessionDuration: 45,
    },
  })
  currentUsage: {
    dailyDeposits: number;
    weeklyDeposits: number;
    monthlyDeposits: number;
    dailyLosses: number;
    weeklyLosses: number;
    monthlyLosses: number;
    currentSessionDuration: number; // in minutes
  };
}

/**
 * DTO for admin to set limit (includes admin-specific fields)
 */
export class AdminSetLimitDto extends SetLimitDto {
  @ApiProperty({
    description: 'Player ID to set limit for',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  playerId: string;

  @ApiProperty({
    description: 'Tenant ID',
    example: 'tenant-001',
  })
  @IsString()
  tenantId: string;

  @ApiPropertyOptional({
    description: 'Skip cooling off period (admin override)',
    example: false,
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  skipCoolingOff?: boolean;
}

/**
 * DTO for processing a limit increase after cooling off
 */
export class ProcessLimitIncreaseDto {
  @ApiProperty({
    description: 'Request ID to process',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  requestId: string;
}
