import { Module } from '@nestjs/common';
import { ReportingService } from './reporting.service';
import { DashboardService } from './dashboard.service';
import { ReportingController } from './reporting.controller';

@Module({
  controllers: [ReportingController],
  providers: [ReportingService, DashboardService],
  exports: [ReportingService],
})
export class ReportingModule {}
