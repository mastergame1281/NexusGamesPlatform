import { Module } from '@nestjs/common';
import { ReportingService } from './reporting.service';
import { DashboardService } from './dashboard.service';
import { AnalyticsService } from './analytics.service';
import { ReportingController } from './reporting.controller';
import { AnalyticsController } from './analytics.controller';

@Module({
  controllers: [ReportingController, AnalyticsController],
  providers: [ReportingService, DashboardService, AnalyticsService],
  exports: [ReportingService, DashboardService, AnalyticsService],
})
export class ReportingModule {}
