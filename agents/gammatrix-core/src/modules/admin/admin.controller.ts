import { Controller, Get, Post, Put, Query, Param, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { DashboardService, DashboardStats } from './dashboard.service';
import { AdminService } from './admin.service';
import { ServiceAuthGuard } from '../auth/guards/service-auth.guard';
import {
  WalletQueryDto,
  AdjustWalletDto,
  PlayerSearchDto,
  DailySettlementQueryDto,
} from './dto/admin.dto';

@ApiTags('Admin')
@Controller('admin')
export class AdminController {
  constructor(
    private readonly dashboardService: DashboardService,
    private readonly adminService: AdminService,
  ) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Get dashboard statistics' })
  async getDashboardStats(): Promise<DashboardStats> {
    return this.dashboardService.getDashboardStats();
  }

  // ============================================
  // Wallet Admin Endpoints
  // ============================================

  @Get('wallets')
  @UseGuards(ServiceAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all wallets with filters (admin)' })
  @ApiResponse({ status: 200, description: 'Paginated wallet list' })
  async getWallets(@Query() query: WalletQueryDto) {
    return this.adminService.getWallets(query);
  }

  @Post('wallets/:id/adjust')
  @UseGuards(ServiceAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Manually adjust wallet balance (admin)' })
  @ApiResponse({ status: 200, description: 'Wallet adjusted successfully' })
  async adjustWallet(
    @Param('id') id: string,
    @Body() dto: AdjustWalletDto,
  ) {
    return this.adminService.adjustWallet(id, dto);
  }

  // ============================================
  // Player Admin Endpoints
  // ============================================

  @Get('players/search')
  @UseGuards(ServiceAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Search players with filters (admin)' })
  @ApiResponse({ status: 200, description: 'Paginated player list' })
  async searchPlayers(@Query() query: PlayerSearchDto) {
    return this.adminService.searchPlayers(query);
  }

  // ============================================
  // Reporting Endpoints
  // ============================================

  @Get('reports/daily-settlement')
  @UseGuards(ServiceAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get daily settlement report' })
  @ApiResponse({ status: 200, description: 'Daily settlement report with deposits, withdrawals, GGR' })
  async getDailySettlement(@Query() query: DailySettlementQueryDto) {
    return this.adminService.getDailySettlement(query);
  }
}
