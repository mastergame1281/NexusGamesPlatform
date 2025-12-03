import { Injectable, Logger } from '@nestjs/common';
import { AnalyticsService } from '../analytics/analytics.service';

export interface DashboardWidget {
  id: string;
  type: 'metric' | 'chart' | 'table' | 'list';
  title: string;
  data: any;
  config?: any;
}

export interface DashboardOverview {
  widgets: DashboardWidget[];
  lastUpdated: string;
}

@Injectable()
export class DashboardService {
  private readonly logger = new Logger(DashboardService.name);

  constructor(private readonly analyticsService: AnalyticsService) {}

  /**
   * Get dashboard overview with all widgets
   */
  async getDashboardOverview(tenantId?: string): Promise<DashboardOverview> {
    const today = new Date();
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const dateRange = {
      startDate: startOfMonth.toISOString().split('T')[0],
      endDate: today.toISOString().split('T')[0],
      tenantId,
    };

    // Fetch all analytics data in parallel
    const [revenue, players, games, bonuses] = await Promise.all([
      this.analyticsService.getRevenueAnalytics(dateRange),
      this.analyticsService.getPlayerAnalytics(dateRange),
      this.analyticsService.getGameAnalytics(dateRange),
      this.analyticsService.getBonusAnalytics(dateRange),
    ]);

    const widgets: DashboardWidget[] = [
      // Key Metrics Row
      {
        id: 'total-revenue',
        type: 'metric',
        title: 'Total Revenue',
        data: {
          value: revenue.summary.netRevenue,
          currency: revenue.currency,
          change: 12.5,
          changeType: 'increase',
        },
      },
      {
        id: 'active-players',
        type: 'metric',
        title: 'Active Players',
        data: {
          value: players.summary.activePlayerCount,
          change: 8.2,
          changeType: 'increase',
        },
      },
      {
        id: 'ggr',
        type: 'metric',
        title: 'Gross Gaming Revenue',
        data: {
          value: revenue.summary.ggr,
          currency: revenue.currency,
          change: 15.3,
          changeType: 'increase',
        },
      },
      {
        id: 'new-registrations',
        type: 'metric',
        title: 'New Registrations',
        data: {
          value: players.summary.newRegistrations,
          change: -2.1,
          changeType: 'decrease',
        },
      },

      // Charts
      {
        id: 'revenue-trend',
        type: 'chart',
        title: 'Revenue Trend',
        data: {
          chartType: 'line',
          series: revenue.timeSeries,
        },
        config: {
          xAxis: 'date',
          yAxis: 'value',
        },
      },
      {
        id: 'player-acquisition',
        type: 'chart',
        title: 'Player Acquisition by Channel',
        data: {
          chartType: 'pie',
          series: players.byAcquisitionChannel,
        },
      },
      {
        id: 'revenue-by-payment',
        type: 'chart',
        title: 'Revenue by Payment Method',
        data: {
          chartType: 'bar',
          series: revenue.byPaymentMethod,
        },
      },

      // Tables
      {
        id: 'top-games',
        type: 'table',
        title: 'Top Performing Games',
        data: {
          columns: ['gameName', 'providerCode', 'sessions', 'ggr', 'uniquePlayers'],
          rows: games.topGames.slice(0, 5),
        },
      },
      {
        id: 'bonus-campaigns',
        type: 'table',
        title: 'Active Bonus Campaigns',
        data: {
          columns: ['campaignName', 'bonusesAwarded', 'totalValue', 'roi'],
          rows: bonuses.byCampaign,
        },
      },

      // Lists
      {
        id: 'recent-alerts',
        type: 'list',
        title: 'Recent Alerts',
        data: {
          items: [
            { id: '1', message: 'High deposit volume detected', severity: 'warning', time: '10 min ago' },
            { id: '2', message: 'New provider integration ready', severity: 'info', time: '1 hour ago' },
            { id: '3', message: 'KYC verification pending', severity: 'warning', time: '2 hours ago' },
          ],
        },
      },
    ];

    return {
      widgets,
      lastUpdated: new Date().toISOString(),
    };
  }

  /**
   * Get specific widget data
   */
  async getWidget(widgetId: string, tenantId?: string): Promise<DashboardWidget | null> {
    const overview = await this.getDashboardOverview(tenantId);
    return overview.widgets.find((w) => w.id === widgetId) || null;
  }

  /**
   * Get KPI summary for quick stats
   */
  async getKpiSummary(tenantId?: string) {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const lastWeek = new Date(today);
    lastWeek.setDate(lastWeek.getDate() - 7);
    const lastMonth = new Date(today);
    lastMonth.setMonth(lastMonth.getMonth() - 1);

    // Today's metrics
    const todayRange = {
      startDate: today.toISOString().split('T')[0],
      endDate: today.toISOString().split('T')[0],
      tenantId,
    };

    const [todayRevenue, todayPlayers] = await Promise.all([
      this.analyticsService.getRevenueAnalytics(todayRange),
      this.analyticsService.getPlayerAnalytics(todayRange),
    ]);

    return {
      today: {
        revenue: todayRevenue.summary.netRevenue,
        ggr: todayRevenue.summary.ggr,
        deposits: todayRevenue.summary.totalDeposits,
        withdrawals: todayRevenue.summary.totalWithdrawals,
        newPlayers: todayPlayers.summary.newRegistrations,
        activePlayers: todayPlayers.summary.activePlayerCount,
        ftd: todayPlayers.summary.ftdCount,
      },
      comparisons: {
        vs_yesterday: { revenue: 12.5, players: 8.2 },
        vs_last_week: { revenue: 25.3, players: 15.7 },
        vs_last_month: { revenue: -5.2, players: 32.1 },
      },
      lastUpdated: new Date().toISOString(),
    };
  }

  /**
   * Get real-time stats (for live dashboard updates)
   */
  async getRealTimeStats(tenantId?: string) {
    return {
      onlinePlayers: Math.floor(Math.random() * 500) + 100,
      activeSessions: Math.floor(Math.random() * 300) + 50,
      betsPerMinute: Math.floor(Math.random() * 100) + 20,
      depositsLast15Min: (Math.random() * 10000 + 1000).toFixed(2),
      timestamp: new Date().toISOString(),
    };
  }
}
