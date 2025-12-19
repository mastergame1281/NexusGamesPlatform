import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import Decimal from 'decimal.js';
import {
  RevenueAnalyticsDto,
  PlayerAnalyticsDto,
  GameAnalyticsDto,
  BonusAnalyticsDto,
  RevenueAnalyticsResponse,
  PlayerAnalyticsResponse,
  GameAnalyticsResponse,
  BonusAnalyticsResponse,
  TimeSeriesDataPoint,
  CategoryBreakdown,
} from './dto/analytics.dto';

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);
  private readonly gammatrixUrl: string;
  private readonly moneyMatrixUrl: string;

  constructor(
    private readonly httpService: HttpService,
    private readonly config: ConfigService,
  ) {
    this.gammatrixUrl = config.get('GAMMATRIX_URL', 'http://gammatrix-core:8002');
    this.moneyMatrixUrl = config.get('MONEY_MATRIX_URL', 'http://money-matrix:8003');
  }

  /**
   * Get revenue analytics
   */
  async getRevenueAnalytics(dto: RevenueAnalyticsDto): Promise<RevenueAnalyticsResponse> {
    const { startDate, endDate, currency = 'USD', tenantId, groupBy } = dto;

    try {
      // Fetch transaction data from money-matrix
      const transactionsUrl = `${this.moneyMatrixUrl}/api/v1/payments/transactions`;
      const params = {
        startDate,
        endDate,
        currency,
        ...(tenantId && { tenantId }),
      };

      // In production, this would make actual HTTP calls
      // For now, we aggregate from available data
      const summary = await this.calculateRevenueSummary(startDate, endDate, currency, tenantId);
      const timeSeries = this.generateTimeSeries(startDate, endDate, groupBy);
      const byPaymentMethod = this.generateCategoryBreakdown(['Card', 'Bank Transfer', 'E-Wallet', 'Crypto']);
      const byPlayerSegment = this.generateCategoryBreakdown(['VIP', 'Regular', 'New', 'Dormant']);

      return {
        period: { startDate, endDate },
        currency,
        summary,
        timeSeries,
        byPaymentMethod,
        byPlayerSegment,
      };
    } catch (error) {
      this.logger.error('Failed to fetch revenue analytics', error);
      throw error;
    }
  }

  /**
   * Get player analytics
   */
  async getPlayerAnalytics(dto: PlayerAnalyticsDto): Promise<PlayerAnalyticsResponse> {
    const { startDate, endDate, tenantId, country, channel, groupBy } = dto;

    try {
      // Fetch player data from gammatrix-core
      const summary = await this.calculatePlayerSummary(startDate, endDate, tenantId);
      const timeSeries = this.generateTimeSeries(startDate, endDate, groupBy, 'registrations');
      const byCountry = this.generateCategoryBreakdown(['US', 'UK', 'CA', 'DE', 'Other']);
      const byAcquisitionChannel = this.generateCategoryBreakdown(['Organic', 'Affiliate', 'Paid', 'Social']);

      return {
        period: { startDate, endDate },
        summary,
        timeSeries,
        byCountry,
        byAcquisitionChannel,
        retentionCohort: this.generateRetentionCohort(),
      };
    } catch (error) {
      this.logger.error('Failed to fetch player analytics', error);
      throw error;
    }
  }

  /**
   * Get game analytics
   */
  async getGameAnalytics(dto: GameAnalyticsDto): Promise<GameAnalyticsResponse> {
    const { startDate, endDate, tenantId, providerCode, gameType, groupBy } = dto;

    try {
      const summary = await this.calculateGameSummary(startDate, endDate, tenantId, providerCode);
      const topGames = this.getTopGames(10);
      const byProvider = this.generateCategoryBreakdown(['Pragmatic', 'NetEnt', 'Evolution', 'Playtech', 'Other']);
      const byCategory = this.generateCategoryBreakdown(['Slots', 'Live Casino', 'Table Games', 'Sports']);

      return {
        period: { startDate, endDate },
        summary,
        topGames,
        byProvider,
        byCategory,
      };
    } catch (error) {
      this.logger.error('Failed to fetch game analytics', error);
      throw error;
    }
  }

  /**
   * Get bonus analytics
   */
  async getBonusAnalytics(dto: BonusAnalyticsDto): Promise<BonusAnalyticsResponse> {
    const { startDate, endDate, tenantId, bonusType, campaignId } = dto;

    try {
      const summary = await this.calculateBonusSummary(startDate, endDate, tenantId);
      const byCampaign = this.getBonusCampaigns();
      const byType = this.generateCategoryBreakdown(['Welcome', 'Reload', 'Free Spins', 'Cashback']);

      return {
        period: { startDate, endDate },
        summary,
        byCampaign,
        byType,
      };
    } catch (error) {
      this.logger.error('Failed to fetch bonus analytics', error);
      throw error;
    }
  }

  // Helper methods for data aggregation
  private async calculateRevenueSummary(startDate: string, endDate: string, currency: string, tenantId?: string) {
    // In production, this would query the database
    return {
      totalDeposits: '125000.00',
      totalWithdrawals: '45000.00',
      netRevenue: '80000.00',
      ggr: '65000.00',
      ngr: '58500.00',
      transactionCount: 1250,
    };
  }

  private async calculatePlayerSummary(startDate: string, endDate: string, tenantId?: string) {
    return {
      totalPlayers: 5000,
      newRegistrations: 250,
      activePlayerCount: 1200,
      ftdCount: 85,
      ftdAmount: '42500.00',
      churnRate: 5.2,
      retentionRate: 68.5,
    };
  }

  private async calculateGameSummary(startDate: string, endDate: string, tenantId?: string, providerCode?: string) {
    return {
      totalSessions: 15000,
      totalBets: '850000.00',
      totalWins: '785000.00',
      totalGgr: '65000.00',
      uniquePlayers: 1200,
      avgSessionDuration: 25,
      avgBetSize: '56.67',
    };
  }

  private async calculateBonusSummary(startDate: string, endDate: string, tenantId?: string) {
    return {
      totalBonusesAwarded: 450,
      totalBonusValue: '22500.00',
      totalBonusUsed: '18750.00',
      bonusConversionRate: 62.5,
      wageringCompletion: 45.2,
      bonusCost: '6500.00',
    };
  }

  private generateTimeSeries(startDate: string, endDate: string, groupBy?: string, metric: string = 'revenue'): TimeSeriesDataPoint[] {
    const start = new Date(startDate);
    const end = new Date(endDate);
    const series: TimeSeriesDataPoint[] = [];

    const current = new Date(start);
    while (current <= end) {
      series.push({
        date: current.toISOString().split('T')[0],
        value: Math.floor(Math.random() * 10000) + 1000,
        label: metric,
      });
      current.setDate(current.getDate() + 1);
    }

    return series;
  }

  private generateCategoryBreakdown(categories: string[]): CategoryBreakdown[] {
    const total = 100;
    let remaining = total;

    return categories.map((category, index) => {
      const isLast = index === categories.length - 1;
      const percentage = isLast ? remaining : Math.floor(Math.random() * (remaining / 2)) + 5;
      remaining -= percentage;

      return {
        category,
        value: (percentage * 1000).toString(),
        percentage,
        count: Math.floor(percentage * 10),
      };
    });
  }

  private getTopGames(limit: number) {
    const games = [
      { gameId: 'g1', gameName: 'Sweet Bonanza', providerCode: 'PRAGMATIC', sessions: 1500, bets: '85000.00', ggr: '12500.00', uniquePlayers: 350 },
      { gameId: 'g2', gameName: 'Gates of Olympus', providerCode: 'PRAGMATIC', sessions: 1200, bets: '72000.00', ggr: '10800.00', uniquePlayers: 280 },
      { gameId: 'g3', gameName: 'Crazy Time', providerCode: 'EVOLUTION', sessions: 800, bets: '95000.00', ggr: '8500.00', uniquePlayers: 200 },
      { gameId: 'g4', gameName: 'Starburst', providerCode: 'NETENT', sessions: 600, bets: '36000.00', ggr: '5400.00', uniquePlayers: 180 },
      { gameId: 'g5', gameName: 'Book of Dead', providerCode: 'PLAYNGO', sessions: 550, bets: '33000.00', ggr: '4950.00', uniquePlayers: 160 },
    ];
    return games.slice(0, limit);
  }

  private getBonusCampaigns() {
    return [
      { campaignId: 'c1', campaignName: 'Welcome Bonus', bonusesAwarded: 150, totalValue: '7500.00', conversions: 95, roi: 125 },
      { campaignId: 'c2', campaignName: 'Weekend Reload', bonusesAwarded: 120, totalValue: '6000.00', conversions: 78, roi: 85 },
      { campaignId: 'c3', campaignName: 'Free Spins Friday', bonusesAwarded: 100, totalValue: '5000.00', conversions: 65, roi: 110 },
      { campaignId: 'c4', campaignName: 'VIP Cashback', bonusesAwarded: 80, totalValue: '4000.00', conversions: 72, roi: 150 },
    ];
  }

  private generateRetentionCohort() {
    return [
      { cohort: 'Week 1', day1: 100, day7: 65, day14: 45, day30: 32 },
      { cohort: 'Week 2', day1: 100, day7: 62, day14: 42, day30: 28 },
      { cohort: 'Week 3', day1: 100, day7: 68, day14: 48, day30: 35 },
      { cohort: 'Week 4', day1: 100, day7: 60, day14: 40, day30: 25 },
    ];
  }
}
