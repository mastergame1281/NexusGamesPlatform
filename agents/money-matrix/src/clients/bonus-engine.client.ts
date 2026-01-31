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
}
