import { Module } from '@nestjs/common';
import { ReportingService } from './reporting.service';
import { DashboardService } from './dashboard.service';
import { AnalyticsService } from './analytics.service';
import { ReportService } from './report.service';
import { ReportingController } from './reporting.controller';
import { AnalyticsController } from './analytics.controller';
import { IntegrationModule } from '../integration/integration.module';

@Module({
  imports: [IntegrationModule],
  controllers: [ReportingController, AnalyticsController],
  providers: [ReportingService, DashboardService, AnalyticsService, ReportService],
  exports: [ReportingService, DashboardService, AnalyticsService, ReportService],
})
export class ReportingModule {}
