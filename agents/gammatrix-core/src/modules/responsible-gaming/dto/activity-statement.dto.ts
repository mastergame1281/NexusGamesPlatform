import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsOptional, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class DateRangeDto {
  @ApiProperty({ example: '2024-01-01T00:00:00Z', description: 'Start date of the period' })
  @IsDateString()
  from: string;

  @ApiProperty({ example: '2024-01-31T23:59:59Z', description: 'End date of the period' })
  @IsDateString()
  to: string;
}

export class TransactionSummaryDto {
  @ApiProperty({ description: 'Transaction ID' })
  id: string;

  @ApiProperty({ description: 'Transaction type (DEPOSIT, WITHDRAWAL)' })
  type: string;

  @ApiProperty({ description: 'Transaction amount' })
  amount: number;

  @ApiProperty({ description: 'Currency code' })
  currency: string;

  @ApiProperty({ description: 'Transaction status' })
  status: string;

  @ApiProperty({ description: 'Payment method used', required: false })
  paymentMethod?: string;

  @ApiProperty({ description: 'Payment provider', required: false })
  paymentProvider?: string;

  @ApiProperty({ description: 'Transaction date' })
  createdAt: Date;
}

export class GameActivitySummaryDto {
  @ApiProperty({ description: 'Game round ID' })
  id: string;

  @ApiProperty({ description: 'Game code' })
  gameCode: string;

  @ApiProperty({ description: 'Game name' })
  gameName: string;

  @ApiProperty({ description: 'Game type (SLOT, LIVE_CASINO, etc.)' })
  gameType: string;

  @ApiProperty({ description: 'Game provider' })
  provider: string;

  @ApiProperty({ description: 'Total bet amount' })
  totalBetAmount: number;

  @ApiProperty({ description: 'Total win amount' })
  totalWinAmount: number;

  @ApiProperty({ description: 'Net result (win - bet)' })
  netResult: number;

  @ApiProperty({ description: 'Currency code' })
  currency: string;

  @ApiProperty({ description: 'Whether this was a free round' })
  isFreeRound: boolean;

  @ApiProperty({ description: 'Game round started date' })
  startedAt: Date;

  @ApiProperty({ description: 'Game round settled date', required: false })
  settledAt?: Date;
}

export class BonusSummaryDto {
  @ApiProperty({ description: 'Transaction ID of bonus award' })
  id: string;

  @ApiProperty({ description: 'Bonus description' })
  description: string;

  @ApiProperty({ description: 'Bonus amount' })
  amount: number;

  @ApiProperty({ description: 'Currency code' })
  currency: string;

  @ApiProperty({ description: 'Date bonus was awarded' })
  awardedAt: Date;
}

export class ActivityStatementSummaryDto {
  @ApiProperty({ description: 'Total deposits in the period' })
  totalDeposits: number;

  @ApiProperty({ description: 'Total withdrawals in the period' })
  totalWithdrawals: number;

  @ApiProperty({ description: 'Total amount wagered in the period' })
  totalWagered: number;

  @ApiProperty({ description: 'Total amount won in the period' })
  totalWon: number;

  @ApiProperty({ description: 'Net position (deposits - withdrawals + won - wagered)' })
  netPosition: number;

  @ApiProperty({ description: 'Total session time in minutes' })
  totalSessionTime: number;
}

export class ActivityStatementDto {
  @ApiProperty({ description: 'Player ID' })
  playerId: string;

  @ApiProperty({ description: 'Tenant ID' })
  tenantId: string;

  @ApiProperty({ description: 'Date range for the statement' })
  period: DateRangeDto;

  @ApiProperty({ description: 'Statement generation timestamp' })
  generatedAt: Date;

  @ApiProperty({ description: 'Summary of financial activity' })
  summary: ActivityStatementSummaryDto;

  @ApiProperty({ description: 'List of deposits', type: [TransactionSummaryDto] })
  deposits: TransactionSummaryDto[];

  @ApiProperty({ description: 'List of withdrawals', type: [TransactionSummaryDto] })
  withdrawals: TransactionSummaryDto[];

  @ApiProperty({ description: 'Gaming activity', type: [GameActivitySummaryDto] })
  gamingActivity: GameActivitySummaryDto[];

  @ApiProperty({ description: 'Bonuses received', type: [BonusSummaryDto] })
  bonuses: BonusSummaryDto[];
}

export class GetActivityStatementQueryDto {
  @ApiProperty({ example: '2024-01-01', description: 'Start date (YYYY-MM-DD)' })
  @IsDateString()
  from: string;

  @ApiProperty({ example: '2024-01-31', description: 'End date (YYYY-MM-DD)' })
  @IsDateString()
  to: string;
}
