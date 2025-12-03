import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AnalyticsService } from '../analytics/analytics.service';

export enum ReportType {
  REVENUE = 'REVENUE',
  PLAYERS = 'PLAYERS',
  GAMES = 'GAMES',
  BONUSES = 'BONUSES',
  TRANSACTIONS = 'TRANSACTIONS',
  AFFILIATE = 'AFFILIATE',
  COMPREHENSIVE = 'COMPREHENSIVE',
}

export enum ReportFormat {
  JSON = 'JSON',
  CSV = 'CSV',
  PDF = 'PDF',
  EXCEL = 'EXCEL',
}

export enum ReportStatus {
  PENDING = 'PENDING',
  GENERATING = 'GENERATING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

export interface ReportRequest {
  type: ReportType;
  format: ReportFormat;
  startDate: string;
  endDate: string;
  tenantId?: string;
  filters?: Record<string, any>;
}

export interface ReportResponse {
  id: string;
  type: ReportType;
  format: ReportFormat;
  status: ReportStatus;
  period: { startDate: string; endDate: string };
  tenantId?: string;
  downloadUrl?: string;
  createdAt: string;
  completedAt?: string;
  error?: string;
}

@Injectable()
export class ReportsService {
  private readonly logger = new Logger(ReportsService.name);
  private reports: Map<string, ReportResponse> = new Map();

  constructor(private readonly analyticsService: AnalyticsService) {}

  /**
   * Generate a new report
   */
  async generateReport(request: ReportRequest): Promise<ReportResponse> {
    const reportId = `rpt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    const report: ReportResponse = {
      id: reportId,
      type: request.type,
      format: request.format,
      status: ReportStatus.PENDING,
      period: { startDate: request.startDate, endDate: request.endDate },
      tenantId: request.tenantId,
      createdAt: new Date().toISOString(),
    };

    this.reports.set(reportId, report);

    // Start async generation
    this.generateReportAsync(reportId, request);

    return report;
  }

  /**
   * Get report status/details
   */
  async getReport(reportId: string): Promise<ReportResponse> {
    const report = this.reports.get(reportId);
    if (!report) {
      throw new NotFoundException(`Report ${reportId} not found`);
    }
    return report;
  }

  /**
   * List all reports
   */
  async listReports(tenantId?: string, limit: number = 20): Promise<ReportResponse[]> {
    let reports = Array.from(this.reports.values());

    if (tenantId) {
      reports = reports.filter((r) => r.tenantId === tenantId);
    }

    return reports
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, limit);
  }

  /**
   * Get available report templates
   */
  getReportTemplates() {
    return [
      {
        type: ReportType.REVENUE,
        name: 'Revenue Report',
        description: 'Detailed revenue breakdown including deposits, withdrawals, GGR, and NGR',
        formats: [ReportFormat.JSON, ReportFormat.CSV, ReportFormat.PDF, ReportFormat.EXCEL],
        filters: ['currency', 'paymentMethod', 'playerSegment'],
      },
      {
        type: ReportType.PLAYERS,
        name: 'Player Report',
        description: 'Player statistics including registrations, activity, retention, and churn',
        formats: [ReportFormat.JSON, ReportFormat.CSV, ReportFormat.PDF, ReportFormat.EXCEL],
        filters: ['country', 'acquisitionChannel', 'status'],
      },
      {
        type: ReportType.GAMES,
        name: 'Game Performance Report',
        description: 'Game analytics including sessions, bets, wins, and GGR by game',
        formats: [ReportFormat.JSON, ReportFormat.CSV, ReportFormat.PDF, ReportFormat.EXCEL],
        filters: ['provider', 'gameType', 'category'],
      },
      {
        type: ReportType.BONUSES,
        name: 'Bonus Report',
        description: 'Bonus campaign performance including awards, conversions, and ROI',
        formats: [ReportFormat.JSON, ReportFormat.CSV, ReportFormat.PDF, ReportFormat.EXCEL],
        filters: ['campaignId', 'bonusType'],
      },
      {
        type: ReportType.TRANSACTIONS,
        name: 'Transaction Report',
        description: 'Detailed transaction log with all deposits and withdrawals',
        formats: [ReportFormat.JSON, ReportFormat.CSV, ReportFormat.EXCEL],
        filters: ['transactionType', 'status', 'paymentMethod'],
      },
      {
        type: ReportType.AFFILIATE,
        name: 'Affiliate Report',
        description: 'Affiliate performance including clicks, conversions, and commissions',
        formats: [ReportFormat.JSON, ReportFormat.CSV, ReportFormat.PDF, ReportFormat.EXCEL],
        filters: ['affiliateId', 'campaignId'],
      },
      {
        type: ReportType.COMPREHENSIVE,
        name: 'Comprehensive Report',
        description: 'Full platform overview combining all metrics',
        formats: [ReportFormat.PDF, ReportFormat.EXCEL],
        filters: [],
      },
    ];
  }

  /**
   * Generate report asynchronously
   */
  private async generateReportAsync(reportId: string, request: ReportRequest) {
    const report = this.reports.get(reportId);
    if (!report) return;

    try {
      report.status = ReportStatus.GENERATING;

      // Simulate report generation time
      await new Promise((resolve) => setTimeout(resolve, 2000));

      // Get data based on report type
      const data = await this.getReportData(request);

      // Generate download URL (in production, this would upload to S3/blob storage)
      const downloadUrl = `/api/v1/reports/${reportId}/download`;

      report.status = ReportStatus.COMPLETED;
      report.completedAt = new Date().toISOString();
      report.downloadUrl = downloadUrl;
    } catch (error) {
      report.status = ReportStatus.FAILED;
      report.error = error.message;
      this.logger.error(`Failed to generate report ${reportId}`, error);
    }
  }

  /**
   * Get report data based on type
   */
  private async getReportData(request: ReportRequest) {
    const dateRange = {
      startDate: request.startDate,
      endDate: request.endDate,
      tenantId: request.tenantId,
    };

    switch (request.type) {
      case ReportType.REVENUE:
        return this.analyticsService.getRevenueAnalytics(dateRange);
      case ReportType.PLAYERS:
        return this.analyticsService.getPlayerAnalytics(dateRange);
      case ReportType.GAMES:
        return this.analyticsService.getGameAnalytics(dateRange);
      case ReportType.BONUSES:
        return this.analyticsService.getBonusAnalytics(dateRange);
      case ReportType.COMPREHENSIVE:
        return {
          revenue: await this.analyticsService.getRevenueAnalytics(dateRange),
          players: await this.analyticsService.getPlayerAnalytics(dateRange),
          games: await this.analyticsService.getGameAnalytics(dateRange),
          bonuses: await this.analyticsService.getBonusAnalytics(dateRange),
        };
      default:
        return {};
    }
  }

  /**
   * Get report download data
   */
  async getReportDownload(reportId: string, format: ReportFormat) {
    const report = this.reports.get(reportId);
    if (!report) {
      throw new NotFoundException(`Report ${reportId} not found`);
    }

    if (report.status !== ReportStatus.COMPLETED) {
      throw new Error(`Report ${reportId} is not ready for download (status: ${report.status})`);
    }

    // Get the data
    const request: ReportRequest = {
      type: report.type,
      format: format || report.format,
      startDate: report.period.startDate,
      endDate: report.period.endDate,
      tenantId: report.tenantId,
    };

    const data = await this.getReportData(request);

    // Return data in requested format
    switch (format || report.format) {
      case ReportFormat.JSON:
        return { data, contentType: 'application/json' };
      case ReportFormat.CSV:
        return { data: this.convertToCSV(data), contentType: 'text/csv' };
      default:
        return { data, contentType: 'application/json' };
    }
  }

  private convertToCSV(data: any): string {
    // Simple CSV conversion - in production, use a proper CSV library
    if (Array.isArray(data)) {
      const headers = Object.keys(data[0] || {});
      const rows = data.map((row) => headers.map((h) => row[h]).join(','));
      return [headers.join(','), ...rows].join('\n');
    }
    return JSON.stringify(data);
  }
}
