import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { CircuitBreakerService } from '../common/resilience/circuit-breaker.service';

export interface BonusEngineConfig {
  baseUrl: string;
  apiKey: string;
  timeout: number;
}

export interface WageringProgress {
  playerBonusId: string;
  bonusId: string;
  bonusName: string;
  wageringRequired: number;
  wageringCompleted: number;
  remaining: number;
  percentage: number;
  status: string;
}

export interface WageringCheckResult {
  hasIncompleteWagering: boolean;
  activeBonuses: WageringProgress[];
  totalRemaining: number;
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

export interface ClaimBonusRequest {
  playerId: string;
  bonusType: string;
  depositAmount: number;
  transactionId?: string;
}

export interface ClaimBonusResponse {
  success: boolean;
  playerBonusId?: string;
  bonusId?: string;
  bonusName?: string;
  bonusAmount?: number;
  error?: string;
}

@Injectable()
export class BonusEngineClient {
  private readonly logger = new Logger(BonusEngineClient.name);
  private readonly config: BonusEngineConfig;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly circuitBreaker: CircuitBreakerService,
  ) {
    this.config = {
      baseUrl:
        this.configService.get<string>('BONUS_ENGINE_URL') ||
        'http://bonus-engine-nexusgames-service.applications.svc.cluster.local:3000',
      apiKey:
        this.configService.get<string>('INTERNAL_API_KEY') ||
        this.configService.get<string>('AUTH_SERVICE_API_KEY') ||
        '',
      timeout: this.configService.get<number>('BONUS_ENGINE_TIMEOUT') || 5000,
    };

    this.logger.log(`Bonus Engine Client initialized: ${this.config.baseUrl}`);
  }

  /**
   * Get player wagering progress for all active bonuses
   */
  async getPlayerWageringProgress(
    playerId: string,
    tenantId: string,
  ): Promise<WageringProgress[]> {
    try {
      const response = await this.circuitBreaker.execute(
        'bonus-engine-wagering',
        async () => {
          const result = await firstValueFrom(
            this.httpService.get(
              `${this.config.baseUrl}/api/v1/wagering/players/${playerId}`,
              {
                headers: {
                  'X-Internal-Api-Key': this.config.apiKey,
                  'X-Tenant-Id': tenantId,
                  'Content-Type': 'application/json',
                },
                timeout: this.config.timeout,
              },
            ),
          );
          return result.data;
        },
      );

      return response.data || [];
    } catch (error) {
      this.logger.error(
        `Failed to get wagering progress for player ${playerId}: ${error.message}`,
        error.stack,
      );
      // FAIL-CLOSED: Throw error to block withdrawal when bonus-engine is unavailable
      // This ensures players with active bonuses cannot bypass wagering requirements
      throw new Error(
        `Unable to verify wagering requirements: ${error.message}`,
      );
    }
  }

  /**
   * Check if player has incomplete wagering requirements
   * Returns detailed result for approval decision
   */
  async checkWageringRequirements(
    playerId: string,
    tenantId: string,
  ): Promise<WageringCheckResult> {
    const activeBonuses = await this.getPlayerWageringProgress(playerId, tenantId);

    const incompleteBonuses = activeBonuses.filter(b => b.remaining > 0);
    const totalRemaining = incompleteBonuses.reduce((sum, b) => sum + b.remaining, 0);

    return {
      hasIncompleteWagering: incompleteBonuses.length > 0,
      activeBonuses: incompleteBonuses,
      totalRemaining,
    };
  }

  /**
   * Check withdrawal eligibility for a player
   * Calls bonus-engine to verify wagering requirements are met
   */
  async checkWithdrawalEligibility(
    playerId: string,
    tenantId: string,
  ): Promise<WithdrawalEligibilityResponse> {
    try {
      const response = await this.circuitBreaker.execute(
        'bonus-engine-withdrawal-eligibility',
        async () => {
          const result = await firstValueFrom(
            this.httpService.get<WithdrawalEligibilityResponse>(
              `${this.config.baseUrl}/api/v1/bonus/withdrawal-eligibility/${playerId}`,
              {
                headers: {
                  'X-Internal-Api-Key': this.config.apiKey,
                  'X-Tenant-Id': tenantId,
                  'Content-Type': 'application/json',
                },
                timeout: this.config.timeout,
              },
            ),
          );
          return result.data;
        },
      );

      return response;
    } catch (error) {
      this.logger.error(
        `Failed to check withdrawal eligibility for player ${playerId}: ${error.message}`,
        error.stack,
      );
      // Fail-open: allow withdrawal if bonus-engine is unreachable
      return { canWithdraw: true };
    }
  }

  /**
   * Health check for bonus-engine
   */
  async healthCheck(): Promise<boolean> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.config.baseUrl}/api/v1/health`, {
          timeout: 2000,
        }),
      );
      return response.status === 200;
    } catch (error) {
      this.logger.warn(`Bonus engine health check failed: ${error.message}`);
      return false;
    }
  }

  /**
   * Claim bonus for player after successful deposit
   * Fire-and-forget pattern: logs errors but doesn't throw
   * This ensures deposit success is not affected by bonus claim failures
   */
  async claimBonusForDeposit(
    request: ClaimBonusRequest,
    tenantId: string,
  ): Promise<ClaimBonusResponse> {
    try {
      this.logger.log(
        `[BONUS] Attempting to claim bonus type=${request.bonusType} for player=${request.playerId}, deposit=${request.depositAmount}`,
      );

      // First, find a bonus matching the requested type
      const bonusResponse = await this.circuitBreaker.execute(
        'bonus-engine-find-bonus',
        async () => {
          const result = await firstValueFrom(
            this.httpService.get(
              `${this.config.baseUrl}/api/v1/bonus`,
              {
                params: {
                  type: request.bonusType,
                  status: 'ACTIVE',
                },
                headers: {
                  'X-Internal-Api-Key': this.config.apiKey,
                  'X-Tenant-Id': tenantId,
                  'Content-Type': 'application/json',
                },
                timeout: this.config.timeout,
              },
            ),
          );
          return result.data;
        },
      );

      // Extract bonus from response (handle different response formats)
      const bonuses = Array.isArray(bonusResponse)
        ? bonusResponse
        : bonusResponse?.data || bonusResponse?.bonuses || [];

      const matchingBonus = bonuses.find(
        (b: any) => b.type === request.bonusType && b.status === 'ACTIVE',
      );

      if (!matchingBonus) {
        this.logger.warn(
          `[BONUS] No active bonus found for type=${request.bonusType}, tenant=${tenantId}`,
        );
        return { success: false, error: `No active bonus found for type ${request.bonusType}` };
      }

      // Check minimum deposit requirement
      if (matchingBonus.minDeposit && request.depositAmount < parseFloat(matchingBonus.minDeposit)) {
        this.logger.warn(
          `[BONUS] Deposit ${request.depositAmount} below minimum ${matchingBonus.minDeposit} for bonus ${matchingBonus.name}`,
        );
        return {
          success: false,
          error: `Deposit amount ${request.depositAmount} below minimum ${matchingBonus.minDeposit}`,
        };
      }

      // Claim the bonus
      const claimResponse = await this.circuitBreaker.execute(
        'bonus-engine-claim',
        async () => {
          const result = await firstValueFrom(
            this.httpService.post(
              `${this.config.baseUrl}/api/v1/bonus/claim`,
              {
                bonusId: matchingBonus.id,
                playerId: request.playerId,
                depositAmount: request.depositAmount,
                playerTenantId: tenantId,
              },
              {
                headers: {
                  'X-Internal-Api-Key': this.config.apiKey,
                  'X-Tenant-Id': tenantId,
                  'Content-Type': 'application/json',
                },
                timeout: this.config.timeout,
              },
            ),
          );
          return result.data;
        },
      );

      this.logger.log(
        `[BONUS] Successfully claimed bonus: ${matchingBonus.name} (ID: ${matchingBonus.id}) for player ${request.playerId}, amount: ${claimResponse.bonusAmount}`,
      );

      return {
        success: true,
        playerBonusId: claimResponse.id,
        bonusId: matchingBonus.id,
        bonusName: matchingBonus.name,
        bonusAmount: claimResponse.bonusAmount,
      };
    } catch (error: any) {
      // Log the error but don't throw - bonus claim failure shouldn't affect deposit
      const errorMessage = error.response?.data?.message || error.message;
      this.logger.error(
        `[BONUS] Failed to claim bonus for player ${request.playerId}: ${errorMessage}`,
        error.stack,
      );

      return {
        success: false,
        error: errorMessage,
      };
    }
  }
}
