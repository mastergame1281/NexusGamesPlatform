import {
  IsString,
  IsEnum,
  IsOptional,
  IsDate,
  IsNumber,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum StuckFundsStatus {
  OPEN = 'open',
  RESOLVED = 'resolved',
  ALL = 'all',
}

export class StuckFundsQueryDto {
  @ApiPropertyOptional({ enum: StuckFundsStatus, default: StuckFundsStatus.OPEN })
  @IsOptional()
  @IsEnum(StuckFundsStatus)
  status?: StuckFundsStatus;

  @ApiPropertyOptional({ description: 'Page number (0-indexed)', default: 0 })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(0)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  fromDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  toDate?: Date;
}

export class StuckFundsActionDto {
  @ApiPropertyOptional({ description: 'Reason or notes for the manual action' })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({ description: 'Additional notes for audit trail' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class StuckFundsResponseDto {
  @ApiProperty()
  transactionId: string;

  @ApiProperty({ description: 'Alias for transactionId, used by frontend' })
  id: string;

  @ApiProperty()
  walletId: string;

  @ApiProperty()
  playerId: string;

  @ApiPropertyOptional({ description: 'Player username if available' })
  playerName?: string;

  @ApiProperty()
  amount: string;

  @ApiProperty()
  currency: string;

  @ApiProperty({ description: 'Transaction type (DEPOSIT, WITHDRAWAL, etc.)' })
  type: string;

  @ApiProperty({ description: 'Payment provider/method' })
  provider: string;

  @ApiProperty({ description: 'Mapped status: STUCK, RELEASED, COMMITTED, or raw status' })
  status: string;

  @ApiProperty()
  ourStatus: string;

  @ApiProperty()
  providerStatus: string;

  @ApiProperty({ description: 'Hours since transaction was created' })
  ageHours: number;

  @ApiProperty()
  stuckSince: Date;

  @ApiProperty()
  recommendedAction: string;

  @ApiPropertyOptional()
  resolvedAt?: Date;

  @ApiPropertyOptional()
  resolvedBy?: string;

  @ApiPropertyOptional()
  metadata?: Record<string, any>;
}

export class StuckFundsSummaryDto {
  @ApiProperty()
  totalStuck: number;

  @ApiProperty()
  totalOpen: number;

  @ApiProperty()
  totalResolved: number;

  @ApiProperty()
  totalAmountStuck: string;

  @ApiProperty()
  oldestStuckDate: Date | null;

  @ApiProperty()
  byCurrency: Record<string, { count: number; amount: string }>;
}
