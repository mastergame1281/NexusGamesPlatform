import { Injectable, Logger } from '@nestjs/common';
import {
  BonusEngineClient,
  BonusEngineBonus,
  BonusEnginePlayerBonus,
  CreateBonusInput,
  ClaimBonusInput,
} from '../clients/bonus-engine.client';

// Local type definitions for backwards compatibility
export enum PlayerBonusStatus {
  PENDING = 'PENDING',
  ACTIVE = 'ACTIVE',
  WAGERING = 'WAGERING',
  COMPLETED = 'COMPLETED',
  EXPIRED = 'EXPIRED',
  CANCELLED = 'CANCELLED',
  FORFEITED = 'FORFEITED',
}

/**
 * BonusService - Delegates all operations to bonus-engine microservice
 *
 * This service acts as a facade/proxy to the bonus-engine microservice.
 * All bonus data is managed by bonus-engine, this service just provides
 * the API contract expected by the admin-portal.
 */
@Injectable()
export class BonusService {
  private readonly logger = new Logger(BonusService.name);

  constructor(
    private bonusEngineClient: BonusEngineClient,
  ) {}

  // ============================================
  // Bonus Template Operations
  // ============================================

  async createBonusTemplate(data: any): Promise<BonusEngineBonus> {
    this.logger.log('Creating bonus template via bonus-engine');

    const input: CreateBonusInput = {
      name: data.name || 'Untitled Bonus',
      description: data.description,
      type: this.mapBonusType(data.bonusType || data.type),
      amount: data.valueConfig?.amount || data.amount,
      percentage: data.valueConfig?.percentage || data.percentage,
      minDeposit: data.valueConfig?.minDeposit || data.minDeposit,
      maxBonus: data.valueConfig?.maxAmount || data.maxBonus,
      wageringMultiplier: data.wageringConfig?.multiplier || data.wageringMultiplier || 1,
      validityDays: data.wageringConfig?.validityDays || data.validityDays || 30,
      freeSpinsCount: data.valueConfig?.freeSpinsCount || data.freeSpinsCount,
      freeSpinsGame: data.valueConfig?.freeSpinsGame || data.freeSpinsGame,
      priority: data.priority || 0,
      isAutoClaim: data.isAutoClaim || false,
      requiresCode: data.requiresCode || false,
      bonusCode: data.code || data.bonusCode,
      startDate: data.validFrom?.toISOString?.() || data.startDate,
      endDate: data.validUntil?.toISOString?.() || data.endDate,
      eligibilityCriteria: data.eligibilityCriteria,
      gameContributions: data.gameRestrictions || data.gameContributions,
    };

    return this.bonusEngineClient.createBonus(input);
  }

  async updateBonusTemplate(id: string, data: any): Promise<BonusEngineBonus> {
    this.logger.log(`Updating bonus template ${id} via bonus-engine`);

    const input: Partial<CreateBonusInput> = {};

    if (data.name) input.name = data.name;
    if (data.description) input.description = data.description;
    if (data.bonusType || data.type) input.type = this.mapBonusType(data.bonusType || data.type);
    if (data.valueConfig?.amount || data.amount) input.amount = data.valueConfig?.amount || data.amount;
    if (data.valueConfig?.percentage || data.percentage) input.percentage = data.valueConfig?.percentage || data.percentage;
    if (data.valueConfig?.minDeposit || data.minDeposit) input.minDeposit = data.valueConfig?.minDeposit || data.minDeposit;
    if (data.valueConfig?.maxAmount || data.maxBonus) input.maxBonus = data.valueConfig?.maxAmount || data.maxBonus;
    if (data.wageringConfig?.multiplier || data.wageringMultiplier) input.wageringMultiplier = data.wageringConfig?.multiplier || data.wageringMultiplier;
    if (data.wageringConfig?.validityDays || data.validityDays) input.validityDays = data.wageringConfig?.validityDays || data.validityDays;
    if (data.priority !== undefined) input.priority = data.priority;
    if (data.code || data.bonusCode) input.bonusCode = data.code || data.bonusCode;
    if (data.validFrom || data.startDate) input.startDate = data.validFrom?.toISOString?.() || data.startDate;
    if (data.validUntil || data.endDate) input.endDate = data.validUntil?.toISOString?.() || data.endDate;

    return this.bonusEngineClient.updateBonus(id, input);
  }

  async getBonusTemplate(id: string): Promise<BonusEngineBonus> {
    return this.bonusEngineClient.getBonus(id);
  }

  async getActiveBonuses(tenantId?: string): Promise<BonusEngineBonus[]> {
    return this.bonusEngineClient.getActiveBonuses();
  }

  async getAllBonuses(filters?: { status?: string; type?: string }): Promise<BonusEngineBonus[]> {
    return this.bonusEngineClient.getBonuses(filters);
  }

  // ============================================
  // Player Bonus Operations
  // ============================================

  async awardBonus(
    playerId: string,
    bonusId: string,
    options: {
      depositAmount?: number;
      campaignId?: string;
      bonusCode?: string;
      metadata?: Record<string, any>;
    } = {},
  ): Promise<BonusEnginePlayerBonus> {
    this.logger.log(`Awarding bonus ${bonusId} to player ${playerId} via bonus-engine`);

    const input: ClaimBonusInput = {
      playerId,
      bonusId,
      bonusCode: options.bonusCode,
      depositAmount: options.depositAmount,
    };

    return this.bonusEngineClient.claimBonus(input);
  }

  async claimBonus(input: ClaimBonusInput): Promise<BonusEnginePlayerBonus> {
    return this.bonusEngineClient.claimBonus(input);
  }

  async getPlayerBonuses(
    playerId: string,
    status?: PlayerBonusStatus | string,
  ): Promise<BonusEnginePlayerBonus[]> {
    const mappedStatus = status ? this.mapPlayerBonusStatus(status) : undefined;
    return this.bonusEngineClient.getPlayerBonuses(playerId, mappedStatus);
  }

  async getPlayerActiveBonus(playerId: string): Promise<BonusEnginePlayerBonus | null> {
    return this.bonusEngineClient.getPlayerActiveBonus(playerId);
  }

  async forfeitBonus(playerId: string, playerBonusId: string): Promise<BonusEnginePlayerBonus> {
    this.logger.log(`Forfeiting bonus ${playerBonusId} for player ${playerId}`);
    return this.bonusEngineClient.forfeitBonus(playerBonusId, playerId);
  }

  // ============================================
  // Statistics
  // ============================================

  async getBonusStats(bonusId: string) {
    const bonus = await this.bonusEngineClient.getBonus(bonusId);

    return {
      bonusId,
      bonusName: bonus.name,
      bonusType: bonus.type,
      status: bonus.status,
      wageringMultiplier: bonus.wageringMultiplier,
      validityDays: bonus.validityDays,
    };
  }

  // ============================================
  // Health Check
  // ============================================

  async checkBonusEngineHealth(): Promise<{ status: string; service: string }> {
    return this.bonusEngineClient.healthCheck();
  }

  // ============================================
  // Helper Methods
  // ============================================

  private mapBonusType(type?: string): string {
    const typeMap: Record<string, string> = {
      WELCOME: 'WELCOME',
      DEPOSIT: 'DEPOSIT',
      NO_DEPOSIT: 'NO_DEPOSIT',
      FREE_SPINS: 'FREE_SPINS',
      CASHBACK: 'CASHBACK',
      RELOAD: 'RELOAD',
      VIP: 'VIP',
      REFERRAL: 'REFERRAL',
      LOYALTY: 'LOYALTY',
    };
    return typeMap[type || 'WELCOME'] || 'WELCOME';
  }

  private mapPlayerBonusStatus(status: PlayerBonusStatus | string): string {
    const statusMap: Record<string, string> = {
      PENDING: 'PENDING',
      ACTIVE: 'ACTIVE',
      WAGERING: 'WAGERING',
      COMPLETED: 'COMPLETED',
      EXPIRED: 'EXPIRED',
      CANCELLED: 'CANCELLED',
      FORFEITED: 'FORFEITED',
    };
    return statusMap[status] || 'ACTIVE';
  }
}
