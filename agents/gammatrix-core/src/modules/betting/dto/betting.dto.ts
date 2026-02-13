import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsNumber,
  IsOptional,
  IsEnum,
  IsUUID,
  IsBoolean,
  IsObject,
  Min,
  MaxLength,
} from 'class-validator';
import { GameRoundStatus, GameType } from '../entities/game-round.entity';
import { BetAction } from '../entities/bet.entity';

// ============ Request DTOs ============

export class CreateGameRoundDto {
  @ApiProperty({ description: 'Player ID' })
  @IsUUID()
  playerId: string;

  @ApiProperty({ description: 'Provider code (e.g., GSC, EVOLUTION)' })
  @IsString()
  @MaxLength(50)
  provider: string;

  @ApiProperty({ description: 'Aggregator code (e.g., GSC, SOFTSWISS)' })
  @IsString()
  @MaxLength(50)
  aggregator: string;

  @ApiProperty({ description: 'External round ID from provider' })
  @IsString()
  @MaxLength(255)
  externalRoundId: string;

  @ApiPropertyOptional({ description: 'External wager code' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  externalWagerCode?: string;

  @ApiProperty({ description: 'Game code' })
  @IsString()
  @MaxLength(100)
  gameCode: string;

  @ApiPropertyOptional({ description: 'Game name' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  gameName?: string;

  @ApiProperty({ description: 'Game type', enum: GameType })
  @IsEnum(GameType)
  gameType: GameType;

  @ApiPropertyOptional({ description: 'Product code' })
  @IsOptional()
  @IsNumber()
  productCode?: number;

  @ApiProperty({ description: 'Currency code' })
  @IsString()
  @MaxLength(10)
  currency: string;

  @ApiPropertyOptional({ description: 'Is free round' })
  @IsOptional()
  @IsBoolean()
  isFreeRound?: boolean;

  @ApiPropertyOptional({ description: 'Bonus ID if free round' })
  @IsOptional()
  @IsString()
  bonusId?: string;

  @ApiPropertyOptional({ description: 'Channel code' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  channelCode?: string;

  @ApiPropertyOptional({ description: 'Device type' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  deviceType?: string;

  @ApiPropertyOptional({ description: 'IP address' })
  @IsOptional()
  @IsString()
  @MaxLength(45)
  ipAddress?: string;

  @ApiPropertyOptional({ description: 'Session ID' })
  @IsOptional()
  @IsString()
  sessionId?: string;

  @ApiPropertyOptional({ description: 'Provider-specific data' })
  @IsOptional()
  @IsObject()
  providerData?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Additional metadata' })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class PlaceBetDto {
  @ApiProperty({ description: 'Player ID' })
  @IsUUID()
  playerId: string;

  @ApiProperty({ description: 'Wallet ID' })
  @IsUUID()
  walletId: string;

  @ApiProperty({ description: 'Provider code' })
  @IsString()
  @MaxLength(50)
  provider: string;

  @ApiProperty({ description: 'Aggregator code' })
  @IsString()
  @MaxLength(50)
  aggregator: string;

  @ApiProperty({ description: 'External bet ID from provider' })
  @IsString()
  @MaxLength(255)
  externalBetId: string;

  @ApiProperty({ description: 'External round ID' })
  @IsString()
  @MaxLength(255)
  externalRoundId: string;

  @ApiPropertyOptional({ description: 'External wager code' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  externalWagerCode?: string;

  @ApiProperty({ description: 'Bet action', enum: BetAction })
  @IsEnum(BetAction)
  action: BetAction;

  @ApiProperty({ description: 'Bet amount (always positive)' })
  @IsNumber()
  @Min(0)
  amount: number;

  @ApiProperty({ description: 'Currency code' })
  @IsString()
  @MaxLength(10)
  currency: string;

  @ApiProperty({ description: 'Game code' })
  @IsString()
  @MaxLength(100)
  gameCode: string;

  @ApiPropertyOptional({ description: 'Game name' })
  @IsOptional()
  @IsString()
  gameName?: string;

  @ApiPropertyOptional({ description: 'Game type', enum: GameType })
  @IsOptional()
  @IsEnum(GameType)
  gameType?: GameType;

  @ApiPropertyOptional({ description: 'Product code' })
  @IsOptional()
  @IsNumber()
  productCode?: number;

  @ApiPropertyOptional({ description: 'Wager status from provider' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  wagerStatus?: string;

  @ApiPropertyOptional({ description: 'Wager type (NORMAL, FREEROUND)' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  wagerType?: string;

  @ApiPropertyOptional({ description: 'Channel code' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  channelCode?: string;

  @ApiPropertyOptional({ description: 'Is free round' })
  @IsOptional()
  @IsBoolean()
  isFreeRound?: boolean;

  @ApiPropertyOptional({ description: 'Bonus ID if free round' })
  @IsOptional()
  @IsString()
  bonusId?: string;

  @ApiPropertyOptional({ description: 'Device type' })
  @IsOptional()
  @IsString()
  deviceType?: string;

  @ApiPropertyOptional({ description: 'IP address' })
  @IsOptional()
  @IsString()
  ipAddress?: string;

  @ApiPropertyOptional({ description: 'Session ID' })
  @IsOptional()
  @IsString()
  sessionId?: string;

  @ApiPropertyOptional({ description: 'Provider-specific data' })
  @IsOptional()
  @IsObject()
  providerData?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Additional metadata' })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class SettleRoundDto {
  @ApiProperty({ description: 'Round ID or external round ID' })
  @IsString()
  roundId: string;

  @ApiProperty({ description: 'Provider code' })
  @IsString()
  provider: string;

  @ApiPropertyOptional({ description: 'Total win amount' })
  @IsOptional()
  @IsNumber()
  totalWinAmount?: number;

  @ApiPropertyOptional({ description: 'Valid bet amount for turnover' })
  @IsOptional()
  @IsNumber()
  validBetAmount?: number;

  @ApiPropertyOptional({ description: 'Tip amount' })
  @IsOptional()
  @IsNumber()
  tipAmount?: number;

  @ApiPropertyOptional({ description: 'Jackpot amount' })
  @IsOptional()
  @IsNumber()
  jackpotAmount?: number;

  @ApiProperty({ description: 'Final status', enum: GameRoundStatus })
  @IsEnum(GameRoundStatus)
  status: GameRoundStatus;

  @ApiPropertyOptional({ description: 'Provider-specific data' })
  @IsOptional()
  @IsObject()
  providerData?: Record<string, any>;
}

export class GetRoundsQueryDto {
  @ApiPropertyOptional({ description: 'Player ID' })
  @IsOptional()
  @IsUUID()
  playerId?: string;

  @ApiPropertyOptional({ description: 'Provider code' })
  @IsOptional()
  @IsString()
  provider?: string;

  @ApiPropertyOptional({ description: 'Game code' })
  @IsOptional()
  @IsString()
  gameCode?: string;

  @ApiPropertyOptional({ description: 'Status', enum: GameRoundStatus })
  @IsOptional()
  @IsEnum(GameRoundStatus)
  status?: GameRoundStatus;

  @ApiPropertyOptional({ description: 'Start date (ISO string)' })
  @IsOptional()
  @IsString()
  startDate?: string;

  @ApiPropertyOptional({ description: 'End date (ISO string)' })
  @IsOptional()
  @IsString()
  endDate?: string;

  @ApiPropertyOptional({ description: 'Page number (0-based)', default: 0 })
  @IsOptional()
  @IsNumber()
  page?: number;

  @ApiPropertyOptional({ description: 'Page size', default: 20 })
  @IsOptional()
  @IsNumber()
  pageSize?: number;

  @ApiPropertyOptional({ description: 'Page size (alias for pageSize)', default: 20 })
  @IsOptional()
  @IsNumber()
  limit?: number;
}

// ============ Response DTOs ============

export class BetResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  roundId: string;

  @ApiProperty()
  playerId: string;

  @ApiProperty()
  provider: string;

  @ApiProperty()
  externalBetId: string;

  @ApiProperty()
  action: BetAction;

  @ApiProperty()
  amount: number;

  @ApiProperty()
  balanceBefore: number;

  @ApiProperty()
  balanceAfter: number;

  @ApiProperty()
  currency: string;

  @ApiProperty()
  status: string;

  @ApiProperty()
  walletTransactionId: string;

  @ApiProperty()
  createdAt: Date;
}

export class GameRoundResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  playerId: string;

  @ApiProperty()
  provider: string;

  @ApiProperty()
  aggregator: string;

  @ApiProperty()
  externalRoundId: string;

  @ApiProperty()
  gameCode: string;

  @ApiProperty()
  gameName: string;

  @ApiProperty()
  gameType: GameType;

  @ApiProperty()
  totalBetAmount: number;

  @ApiProperty()
  validBetAmount: number;

  @ApiProperty()
  totalWinAmount: number;

  @ApiProperty()
  netResult: number;

  @ApiProperty()
  currency: string;

  @ApiProperty()
  status: GameRoundStatus;

  @ApiProperty()
  isFreeRound: boolean;

  @ApiProperty()
  startedAt: Date;

  @ApiProperty()
  settledAt: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiPropertyOptional({ type: [BetResponseDto] })
  bets?: BetResponseDto[];
}

export class PlaceBetResponseDto {
  @ApiProperty()
  success: boolean;

  @ApiProperty()
  bet: BetResponseDto;

  @ApiProperty()
  round: GameRoundResponseDto;

  @ApiProperty()
  balanceBefore: number;

  @ApiProperty()
  balanceAfter: number;
}

export class PaginatedRoundsResponseDto {
  @ApiProperty({ type: [GameRoundResponseDto] })
  data: GameRoundResponseDto[];

  @ApiProperty()
  total: number;

  @ApiProperty()
  page: number;

  @ApiProperty()
  pageSize: number;

  @ApiProperty()
  totalPages: number;
}
