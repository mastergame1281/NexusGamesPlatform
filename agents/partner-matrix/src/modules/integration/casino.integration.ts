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
    // Calculate commissions for player activity
    return this.commissionService.calculateForPlayer(
      data.tenantId,
      data.playerId,
      data.activity,
      data.period,
    );
  }
}
