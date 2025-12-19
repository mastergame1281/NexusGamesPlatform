import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsEnum,
  IsOptional,
  IsBoolean,
  IsDateString,
  MaxLength,
} from 'class-validator';
import {
  SelfExclusionDuration,
  SelfExclusionStatus,
  SelfExclusionScope,
} from '../entities/self-exclusion.entity';
import { ReversalRequestStatus } from '../entities/exclusion-reversal-request.entity';

/**
 * Self-Exclusion Request DTO
 * Player initiates self-exclusion
 */
export class CreateSelfExclusionDto {
  @ApiProperty({
    description: 'Self-exclusion duration',
    enum: SelfExclusionDuration,
    example: SelfExclusionDuration.DAYS_30,
  })
  @IsEnum(SelfExclusionDuration)
  duration: SelfExclusionDuration;

  @ApiPropertyOptional({
    description: 'Reason for self-exclusion (optional)',
    example: 'I need a break from gambling',
    maxLength: 1000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;

  @ApiPropertyOptional({
    description: 'Exclusion scope - applies to single tenant or all tenants',
    enum: SelfExclusionScope,
    example: SelfExclusionScope.MULTI_TENANT,
    default: SelfExclusionScope.MULTI_TENANT,
  })
  @IsOptional()
  @IsEnum(SelfExclusionScope)
  scope?: SelfExclusionScope;

  @ApiPropertyOptional({
    description: 'Additional notes (optional)',
    maxLength: 2000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

/**
 * Self-Exclusion Response DTO
 */
export class SelfExclusionResponseDto {
  @ApiProperty({
    description: 'Self-exclusion ID',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({
    description: 'Player ID',
    example: '123e4567-e89b-12d3-a456-426614174001',
  })
  playerId: string;

  @ApiProperty({
    description: 'Tenant ID',
    example: 'tenant-001',
  })
  tenantId: string;

  @ApiProperty({
    description: 'Exclusion duration',
    enum: SelfExclusionDuration,
  })
  duration: SelfExclusionDuration;

  @ApiProperty({
    description: 'Exclusion status',
    enum: SelfExclusionStatus,
  })
  status: SelfExclusionStatus;

  @ApiProperty({
    description: 'Exclusion scope',
    enum: SelfExclusionScope,
  })
  scope: SelfExclusionScope;

  @ApiProperty({
    description: 'Exclusion start timestamp',
    example: '2024-12-14T10:30:00Z',
  })
  startedAt: Date;

  @ApiPropertyOptional({
    description: 'Exclusion expiry timestamp (null for permanent)',
    example: '2025-01-14T10:30:00Z',
  })
  expiresAt: Date | null;

  @ApiPropertyOptional({
    description: 'Reason for exclusion',
  })
  reason: string | null;

  @ApiProperty({
    description: 'Created timestamp',
  })
  createdAt: Date;

  @ApiProperty({
    description: 'Updated timestamp',
  })
  updatedAt: Date;
}

/**
 * Check Exclusion Status DTO
 */
export class CheckExclusionStatusDto {
  @ApiProperty({
    description: 'Whether player is currently excluded',
    example: true,
  })
  isExcluded: boolean;

  @ApiPropertyOptional({
    description: 'Active exclusion details (if excluded)',
    type: SelfExclusionResponseDto,
  })
  activeExclusion?: SelfExclusionResponseDto;

  @ApiPropertyOptional({
    description: 'Days remaining until exclusion expires',
    example: 15,
  })
  daysRemaining?: number;

  @ApiPropertyOptional({
    description: 'GAMSTOP exclusion status (if applicable)',
    example: false,
  })
  gamstopExcluded?: boolean;
}

/**
 * Request Exclusion Reversal DTO
 */
export class RequestExclusionReversalDto {
  @ApiProperty({
    description: 'Self-exclusion ID to reverse',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsString()
  exclusionId: string;

  @ApiPropertyOptional({
    description: 'Reason for reversal request',
    maxLength: 1000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

/**
 * Exclusion Reversal Request Response DTO
 */
export class ExclusionReversalResponseDto {
  @ApiProperty({
    description: 'Reversal request ID',
    example: '123e4567-e89b-12d3-a456-426614174002',
  })
  id: string;

  @ApiProperty({
    description: 'Self-exclusion ID',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  exclusionId: string;

  @ApiProperty({
    description: 'Player ID',
    example: '123e4567-e89b-12d3-a456-426614174001',
  })
  playerId: string;

  @ApiProperty({
    description: 'Reversal request status',
    enum: ReversalRequestStatus,
  })
  status: ReversalRequestStatus;

  @ApiPropertyOptional({
    description: 'Reason for reversal request',
  })
  reason: string | null;

  @ApiPropertyOptional({
    description: 'Cooling-off period end date',
    example: '2024-12-21T10:30:00Z',
  })
  coolingOffEndsAt: Date | null;

  @ApiProperty({
    description: 'Whether KYC has been re-verified',
    example: false,
  })
  kycReverified: boolean;

  @ApiProperty({
    description: 'Created timestamp',
  })
  createdAt: Date;

  @ApiProperty({
    description: 'Updated timestamp',
  })
  updatedAt: Date;
}

/**
 * Admin Process Reversal DTO
 */
export class ProcessReversalDto {
  @ApiProperty({
    description: 'Approval decision',
    example: true,
  })
  @IsBoolean()
  approve: boolean;

  @ApiPropertyOptional({
    description: 'Notes/reason for decision',
    maxLength: 2000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

/**
 * Self-Exclusion History Response DTO
 */
export class SelfExclusionHistoryDto {
  @ApiProperty({
    description: 'List of all self-exclusions for player',
    type: [SelfExclusionResponseDto],
  })
  exclusions: SelfExclusionResponseDto[];

  @ApiProperty({
    description: 'Total count',
    example: 5,
  })
  total: number;

  @ApiPropertyOptional({
    description: 'Currently active exclusion (if any)',
    type: SelfExclusionResponseDto,
  })
  activeExclusion?: SelfExclusionResponseDto;
}
