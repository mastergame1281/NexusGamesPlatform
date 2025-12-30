import { IsString, IsOptional, IsDateString, IsNumber, IsEnum } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export enum GameType {
  ALL = 'all',
  SLOTS = 'slots',
  LIVE_CASINO = 'live_casino',
  SPORTS = 'sports',
  POKER = 'poker',
  TABLE_GAMES = 'table_games',
}

export enum BetOutcome {
  WIN = 'win',
  LOSS = 'loss',
  PUSH = 'push',
  PENDING = 'pending',
}

export class BettingHistoryQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  page?: number = 1;

  @ApiPropertyOptional({ default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  limit?: number = 10;

  @ApiPropertyOptional({ description: 'Start date filter (ISO 8601 format)' })
  @IsOptional()
  @IsDateString()
  dateFrom?: string;

  @ApiPropertyOptional({ description: 'End date filter (ISO 8601 format)' })
  @IsOptional()
  @IsDateString()
  dateTo?: string;

  @ApiPropertyOptional({ enum: GameType, default: GameType.ALL })
  @IsOptional()
  @IsEnum(GameType)
  gameType?: GameType = GameType.ALL;
}

export interface BettingHistoryItem {
  betId: string;
  game: string;
  gameType: string;
  amount: number;
  outcome: BetOutcome;
  winAmount: number | null;
  date: Date;
  currency: string;
}

export interface BettingHistoryResponse {
  data: BettingHistoryItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  summary: {
    totalBets: number;
    totalWagered: number;
    totalWon: number;
    netResult: number;
  };
}
