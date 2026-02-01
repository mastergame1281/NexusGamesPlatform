import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

export interface ConsumeBonusRequest {
  playerId: string;
  tenantId: string;
  amount: number;
  gameCode: string;
  gameType?: string;
  betId: string;
  currency: string;
}

export interface ConsumeBonusResponse {
  bonusDeducted: number;
  realMoneyNeeded: number;
  bonusBalanceAfter: number;
  playerBonusId?: string;
  wageringContribution: number;
}

export interface ActiveBonusResponse {
  bonusBalance: number;
  playerBonusId?: string;
}

export interface WithdrawalEligibilityResponse {
  canWithdraw: boolean;
  reason?: string;
  activeBonus?: {
    id: string;
    wageringRequired: number;
    wageringCompleted: number;
    wageringRemaining: number;
  };
  depositWagering?: {
    required: number;
    completed: number;
    remaining: number;
  };
}

/**
 * Client for bonus-engine service API calls
 * Used for consuming bonus balance during gameplay and checking withdrawal eligibility
 */
@Injectable()
export class BonusEngineClient {
  private readonly logger = new Logger(BonusEngineClient.name);
  private readonly bonusEngineUrl: string;
  private readonly internalApiKey: string;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    this.bonusEngineUrl = this.configService.get(
      'BONUS_ENGINE_URL',
      'http://bonus-engine:3000',
    );
    this.internalApiKey = this.configService.get(
      'INTERNAL_API_KEY',
      'nexusgames-internal-service-key-2024-secure',
    );
  }

  private getHeaders(tenantId: string): Record<string, string> {
    return {
      'X-Internal-Api-Key': this.internalApiKey,
      'x-tenant-id': tenantId,
      'Content-Type': 'application/json',
    };
  }

  /**
   * Consume bonus balance for a bet
   * Returns how much was deducted from bonus vs real money needed
   */
  async consumeBonus(dto: ConsumeBonusRequest): Promise<ConsumeBonusResponse> {
    try {
      this.logger.debug(
        `Consuming bonus: ${dto.amount} ${dto.currency} for player ${dto.playerId}`,
      );

      const response = await firstValueFrom(
        this.httpService.post(
          `${this.bonusEngineUrl}/api/v1/bonus/consume`,
          dto,
          {
            headers: this.getHeaders(dto.tenantId),
            timeout: 5000,
          },
        ),
      );

      this.logger.debug(
        `Bonus consumed: ${response.data.bonusDeducted} bonus, ${response.data.realMoneyNeeded} real money`,
      );

      return response.data;
    } catch (error: any) {
      this.logger.error(`Failed to consume bonus: ${error.message}`, error.response?.data);
      // On failure, assume all from real money (fail-open for gameplay)
      return {
        bonusDeducted: 0,
        realMoneyNeeded: dto.amount,
        bonusBalanceAfter: 0,
        wageringContribution: dto.amount,
      };
    }
  }

  /**
   * Get active bonus balance for a player
   * Returns null if no active bonus
   */
  async getActiveBonusBalance(
    playerId: string,
    tenantId: string,
  ): Promise<ActiveBonusResponse | null> {
    try {
      this.logger.debug(`Getting active bonus balance for player ${playerId}`);

      const response = await firstValueFrom(
        this.httpService.get(
          `${this.bonusEngineUrl}/api/v1/bonus/active-balance/${playerId}`,
          {
            headers: this.getHeaders(tenantId),
            timeout: 5000,
          },
        ),
      );

      this.logger.debug(
        `Active bonus balance: ${response.data?.bonusBalance || 0}`,
      );

      return response.data;
    } catch (error: any) {
      if (error.response?.status === 404) {
        this.logger.debug(`No active bonus for player ${playerId}`);
        return null;
      }
      this.logger.error(`Failed to get active bonus: ${error.message}`, error.response?.data);
      return null;
    }
  }

  /**
   * Check if player is eligible for withdrawal
   * Returns eligibility status and any blocking bonus requirements
   */
  async checkWithdrawalEligibility(
    playerId: string,
    tenantId: string,
  ): Promise<WithdrawalEligibilityResponse> {
    try {
      this.logger.debug(`Checking withdrawal eligibility for player ${playerId}`);

      const response = await firstValueFrom(
        this.httpService.get(
          `${this.bonusEngineUrl}/api/v1/bonus/withdrawal-eligibility/${playerId}`,
          {
            headers: this.getHeaders(tenantId),
            timeout: 5000,
          },
        ),
      );

      this.logger.debug(
        `Withdrawal eligibility: ${response.data.canWithdraw ? 'allowed' : 'blocked'}`,
      );

      return response.data;
    } catch (error: any) {
      this.logger.error(
        `Failed to check withdrawal eligibility: ${error.message}`,
        error.response?.data,
      );
      // On failure, allow withdrawal (fail-open)
      return { canWithdraw: true };
    }
  }
}
