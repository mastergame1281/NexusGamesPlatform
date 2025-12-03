import { IsString, IsOptional, IsDateString, IsEnum, IsInt, Min, Max } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum AnalyticsPeriod {
  DAILY = 'DAILY',
  WEEKLY = 'WEEKLY',
  MONTHLY = 'MONTHLY',
  YEARLY = 'YEARLY',
}

export class DateRangeDto {
  @ApiProperty({ description: 'Start date (ISO 8601)' })
  @IsDateString()
  startDate: string;

  @ApiProperty({ description: 'End date (ISO 8601)' })
  @IsDateString()
  endDate: string;

  @ApiPropertyOptional({ description: 'Tenant ID for multi-tenant filtering' })
  @IsOptional()
  @IsString()
  tenantId?: string;

  @ApiPropertyOptional({ enum: AnalyticsPeriod })
  @IsOptional()
  @IsEnum(AnalyticsPeriod)
  groupBy?: AnalyticsPeriod;
}

export class RevenueAnalyticsDto extends DateRangeDto {
  @ApiPropertyOptional({ description: 'Currency filter' })
  @IsOptional()
  @IsString()
  currency?: string;
}

export class PlayerAnalyticsDto extends DateRangeDto {
  @ApiPropertyOptional({ description: 'Country filter' })
  @IsOptional()
  @IsString()
  country?: string;

  @ApiPropertyOptional({ description: 'Acquisition channel' })
  @IsOptional()
  @IsString()
  channel?: string;
}

export class GameAnalyticsDto extends DateRangeDto {
  @ApiPropertyOptional({ description: 'Provider code filter' })
  @IsOptional()
  @IsString()
  providerCode?: string;

  @ApiPropertyOptional({ description: 'Game type filter' })
  @IsOptional()
  @IsString()
  gameType?: string;
}

export class BonusAnalyticsDto extends DateRangeDto {
  @ApiPropertyOptional({ description: 'Bonus type filter' })
  @IsOptional()
  @IsString()
  bonusType?: string;

  @ApiPropertyOptional({ description: 'Campaign ID filter' })
  @IsOptional()
  @IsString()
  campaignId?: string;
}

// Response interfaces
export interface RevenueSummary {
  totalDeposits: string;
  totalWithdrawals: string;
  netRevenue: string;
  ggr: string; // Gross Gaming Revenue
  ngr: string; // Net Gaming Revenue
  transactionCount: number;
}

export interface PlayerSummary {
  totalPlayers: number;
  newRegistrations: number;
  activePlayerCount: number;
  ftdCount: number; // First Time Depositors
  ftdAmount: string;
  churnRate: number;
  retentionRate: number;
}

export interface GameSummary {
  totalSessions: number;
  totalBets: string;
  totalWins: string;
  totalGgr: string;
  uniquePlayers: number;
  avgSessionDuration: number;
  avgBetSize: string;
}

export interface BonusSummary {
  totalBonusesAwarded: number;
  totalBonusValue: string;
  totalBonusUsed: string;
  bonusConversionRate: number;
  wageringCompletion: number;
  bonusCost: string;
}

export interface TimeSeriesDataPoint {
  date: string;
  value: number | string;
  label?: string;
}

export interface CategoryBreakdown {
  category: string;
  value: string | number;
  percentage: number;
  count?: number;
}

export interface RevenueAnalyticsResponse {
  period: { startDate: string; endDate: string };
  currency: string;
  summary: RevenueSummary;
  timeSeries: TimeSeriesDataPoint[];
  byPaymentMethod: CategoryBreakdown[];
  byPlayerSegment: CategoryBreakdown[];
}

export interface PlayerAnalyticsResponse {
  period: { startDate: string; endDate: string };
  summary: PlayerSummary;
  timeSeries: TimeSeriesDataPoint[];
  byCountry: CategoryBreakdown[];
  byAcquisitionChannel: CategoryBreakdown[];
  retentionCohort: any[];
}

export interface GameAnalyticsResponse {
  period: { startDate: string; endDate: string };
  summary: GameSummary;
  topGames: Array<{
    gameId: string;
    gameName: string;
    providerCode: string;
    sessions: number;
    bets: string;
    ggr: string;
    uniquePlayers: number;
  }>;
  byProvider: CategoryBreakdown[];
  byCategory: CategoryBreakdown[];
}

export interface BonusAnalyticsResponse {
  period: { startDate: string; endDate: string };
  summary: BonusSummary;
  byCampaign: Array<{
    campaignId: string;
    campaignName: string;
    bonusesAwarded: number;
    totalValue: string;
    conversions: number;
    roi: number;
  }>;
  byType: CategoryBreakdown[];
}
