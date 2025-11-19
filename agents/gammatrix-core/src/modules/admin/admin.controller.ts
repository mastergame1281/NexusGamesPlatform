import { Controller, Get } from '@nestjs/common';
import { DashboardService, DashboardStats } from './dashboard.service';

@Controller('admin')
export class AdminController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('dashboard')
  async getDashboardStats(): Promise<DashboardStats> {
    return this.dashboardService.getDashboardStats();
  }
}
