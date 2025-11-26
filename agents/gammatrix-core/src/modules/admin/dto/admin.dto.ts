import { IsString, IsNumber, IsOptional, IsEnum, IsDateString, Min, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TransactionType } from '../../transaction/entities/transaction.entity';

export class WalletQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  playerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ default: 100 })
  @IsOptional()
  @IsNumber()
  limit?: number = 100;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  offset?: number = 0;
}

export class AdjustWalletDto {
  @ApiProperty({ description: 'Adjustment amount (positive or negative)' })
  @IsNumber()
  amount: number;

  @ApiProperty({ enum: TransactionType })
  @IsEnum(TransactionType)
  type: TransactionType;

  @ApiProperty({ description: 'Reason for adjustment' })
  @IsString()
  reason: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  adminId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ticketId?: string;
}

export class PlayerSearchDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  username?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  firstName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lastName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  vipTier?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  registeredAfter?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  registeredBefore?: string;

  @ApiPropertyOptional({ default: 100 })
  @IsOptional()
  @IsNumber()
  limit?: number = 100;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  offset?: number = 0;
}

export class DailySettlementQueryDto {
  @ApiProperty({ description: 'Settlement date (YYYY-MM-DD)' })
  @IsDateString()
  date: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  currency?: string;
}

export interface DailySettlementReport {
  date: string;
  currency: string;
  summary: {
    totalDeposits: number;
    totalWithdrawals: number;
    totalBets: number;
    totalWins: number;
    netRevenue: number;
    transactionCount: number;
  };
  deposits: {
    count: number;
    total: number;
    average: number;
  };
  withdrawals: {
    count: number;
    total: number;
    average: number;
  };
  gaming: {
    betCount: number;
    betTotal: number;
    winCount: number;
    winTotal: number;
    ggr: number;
  };
  players: {
    activeCount: number;
    newRegistrations: number;
    firstTimeDepositors: number;
  };
}
