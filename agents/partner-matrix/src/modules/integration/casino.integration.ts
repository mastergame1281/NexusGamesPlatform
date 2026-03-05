import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommissionService } from '../commission/commission.service';

@Injectable()
export class CasinoIntegration {
  constructor(
    private config: ConfigService,
    private commissionService: CommissionService,
  ) {}

  async handlePlayerActivity(data: {
    tenantId: string;
    playerId: string;
    activity: any;
    period: string;
  }) {
    // Real-time commission calculation removed — commissions are now calculated daily via batch processing.
    // Activity accumulation handles the data collection; batch processor calculates commissions.
    return {
      success: false,
      reason: 'Real-time commission calculation has been removed. Commissions are now calculated daily via batch processing.',
    };
  }
}
