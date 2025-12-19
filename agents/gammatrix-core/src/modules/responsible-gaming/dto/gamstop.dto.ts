import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsEnum, IsDateString, IsOptional, IsEmail } from 'class-validator';
import {
  GamstopCheckReason,
  GamstopExclusionStatus,
} from '../types/gamstop.types';

export class GamstopCheckRequestDto {
  @ApiProperty({
    description: 'Player ID',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsString()
  playerId: string;

  @ApiProperty({
    description: 'Reason for GAMSTOP check',
    enum: GamstopCheckReason,
    example: GamstopCheckReason.MANUAL_CHECK,
  })
  @IsEnum(GamstopCheckReason)
  reason: GamstopCheckReason;
}

export class GamstopCheckResponseDto {
  @ApiProperty({
    description: 'Whether player is excluded from GAMSTOP',
    example: false,
  })
  isExcluded: boolean;

  @ApiProperty({
    description: 'Unique check ID',
    example: 'gamstop-check-uuid',
  })
  checkId: string;

  @ApiProperty({
    description: 'Exclusion status',
    enum: GamstopExclusionStatus,
    example: GamstopExclusionStatus.NOT_EXCLUDED,
  })
  status: GamstopExclusionStatus;

  @ApiPropertyOptional({
    description: 'Exclusion end date (null if permanent)',
    example: '2025-12-31T23:59:59Z',
  })
  exclusionEndDate?: Date | null;

  @ApiProperty({
    description: 'Date and time of check',
    example: '2024-12-14T10:30:00Z',
  })
  checkedAt: Date;

  @ApiPropertyOptional({
    description: 'Match confidence score (0-100)',
    example: 95,
  })
  matchConfidence?: number;

  @ApiPropertyOptional({
    description: 'Error message if check failed',
    example: null,
  })
  errorMessage?: string;
}

export class GamstopCheckHistoryResponseDto {
  @ApiProperty({
    description: 'Check ID',
    example: 'check-uuid',
  })
  id: string;

  @ApiProperty({
    description: 'GAMSTOP check ID',
    example: 'gamstop-check-uuid',
  })
  checkId: string;

  @ApiProperty({
    description: 'Player ID',
    example: 'player-uuid',
  })
  playerId: string;

  @ApiProperty({
    description: 'Reason for check',
    enum: GamstopCheckReason,
  })
  reason: GamstopCheckReason;

  @ApiProperty({
    description: 'Exclusion status',
    enum: GamstopExclusionStatus,
  })
  status: GamstopExclusionStatus;

  @ApiProperty({
    description: 'Whether player is excluded',
    example: false,
  })
  isExcluded: boolean;

  @ApiPropertyOptional({
    description: 'Exclusion end date',
  })
  exclusionEndDate?: Date | null;

  @ApiProperty({
    description: 'Check timestamp',
  })
  createdAt: Date;
}

export class GamstopHealthCheckResponseDto {
  @ApiProperty({
    description: 'Whether GAMSTOP API is healthy',
    example: true,
  })
  healthy: boolean;

  @ApiProperty({
    description: 'GAMSTOP provider name',
    example: 'GAMSTOP',
  })
  provider: string;

  @ApiProperty({
    description: 'Health check timestamp',
  })
  checkedAt: Date;
}
