import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

interface GraphQLResponse<T> {
  data?: T;
  errors?: Array<{ message: string }>;
}

export interface BonusEngineBonus {
  id: string;
  name: string;
  description?: string;
  type: string;
  status: string;
  amount?: number;
  percentage?: number;
  minDeposit?: number;
  maxBonus?: number;
  wageringMultiplier: number;
  validityDays: number;
  freeSpinsCount?: number;
  freeSpinsGame?: string;
  freeBetAmount?: number;
  eligibilityCriteria?: Record<string, any>;
  gameContributions?: Record<string, any>;
  termsAndConditions?: Record<string, any>;
  priority: number;
  isAutoClaim: boolean;
  requiresCode: boolean;
  bonusCode?: string;
  startDate?: string;
  endDate?: string;
  campaignId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BonusEnginePlayerBonus {
  id: string;
  playerId: string;
  bonusId: string;
  bonusAmount: number;
  wageringRequired: number;
  wageredAmount: number;
  bonusBalance: number;
  freeSpinsRemaining?: number;
  status: string;
  activatedAt: string;
  expiresAt: string;
  completedAt?: string;
  bonus?: BonusEngineBonus;
}

export interface CreateBonusInput {
  name: string;
  description?: string;
  type: string;
  amount?: number;
  percentage?: number;
  minDeposit?: number;
  maxBonus?: number;
  wageringMultiplier: number;
  validityDays: number;
  freeSpinsCount?: number;
  freeSpinsGame?: string;
  freeBetAmount?: number;
  eligibilityCriteria?: Record<string, any>;
  gameContributions?: Record<string, any>;
  termsAndConditions?: Record<string, any>;
  priority?: number;
  isAutoClaim?: boolean;
  requiresCode?: boolean;
  bonusCode?: string;
  startDate?: string;
  endDate?: string;
  campaignId?: string;
}

export interface ClaimBonusInput {
  playerId: string;
  bonusId: string;
  bonusCode?: string;
  depositAmount?: number;
}

@Injectable()
export class BonusEngineClient {
  private readonly logger = new Logger(BonusEngineClient.name);
  private readonly baseUrl: string;

  constructor(private configService: ConfigService) {
    this.baseUrl = this.configService.get('BONUS_ENGINE_URL', 'http://bonus-engine.applications:8004');
  }

  private async graphql<T>(query: string, variables?: Record<string, any>): Promise<T> {
    const url = `${this.baseUrl}/graphql`;

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query, variables }),
      });

      if (!response.ok) {
        throw new HttpException(
          `Bonus engine request failed: ${response.statusText}`,
          response.status,
        );
      }

      const result: GraphQLResponse<T> = await response.json();

      if (result.errors && result.errors.length > 0) {
        this.logger.error('GraphQL errors:', result.errors);
        throw new HttpException(
          result.errors[0].message,
          HttpStatus.BAD_REQUEST,
        );
      }

      return result.data as T;
    } catch (error) {
      if (error instanceof HttpException) throw error;

      this.logger.error(`Bonus engine request failed: ${error.message}`);
      throw new HttpException(
        'Failed to connect to bonus engine',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }

  // ============================================
  // Bonus CRUD Operations
  // ============================================

  async createBonus(input: CreateBonusInput): Promise<BonusEngineBonus> {
    const query = `
      mutation CreateBonus($input: CreateBonusDto!) {
        createBonus(input: $input) {
          id name description type status
          amount percentage minDeposit maxBonus
          wageringMultiplier validityDays
          freeSpinsCount freeSpinsGame freeBetAmount
          priority isAutoClaim requiresCode bonusCode
          startDate endDate campaignId
          createdAt updatedAt
        }
      }
    `;

    const result = await this.graphql<{ createBonus: BonusEngineBonus }>(query, { input });
    return result.createBonus;
  }

  async updateBonus(id: string, input: Partial<CreateBonusInput>): Promise<BonusEngineBonus> {
    const query = `
      mutation UpdateBonus($id: String!, $input: UpdateBonusDto!) {
        updateBonus(id: $id, input: $input) {
          id name description type status
          amount percentage minDeposit maxBonus
          wageringMultiplier validityDays
          freeSpinsCount freeSpinsGame freeBetAmount
          priority isAutoClaim requiresCode bonusCode
          startDate endDate campaignId
          createdAt updatedAt
        }
      }
    `;

    const result = await this.graphql<{ updateBonus: BonusEngineBonus }>(query, { id, input });
    return result.updateBonus;
  }

  async getBonus(id: string): Promise<BonusEngineBonus> {
    const query = `
      query GetBonus($id: String!) {
        bonus(id: $id) {
          id name description type status
          amount percentage minDeposit maxBonus
          wageringMultiplier validityDays
          freeSpinsCount freeSpinsGame freeBetAmount
          eligibilityCriteria gameContributions termsAndConditions
          priority isAutoClaim requiresCode bonusCode
          startDate endDate campaignId
          createdAt updatedAt
        }
      }
    `;

    const result = await this.graphql<{ bonus: BonusEngineBonus }>(query, { id });
    return result.bonus;
  }

  async getBonuses(filters?: { status?: string; type?: string }): Promise<BonusEngineBonus[]> {
    const query = `
      query GetBonuses($filters: BonusFiltersInput) {
        bonuses(filters: $filters) {
          id name description type status
          amount percentage minDeposit maxBonus
          wageringMultiplier validityDays
          freeSpinsCount freeSpinsGame
          priority isAutoClaim requiresCode
          startDate endDate campaignId
          createdAt updatedAt
        }
      }
    `;

    const result = await this.graphql<{ bonuses: BonusEngineBonus[] }>(query, { filters });
    return result.bonuses;
  }

  async getActiveBonuses(): Promise<BonusEngineBonus[]> {
    return this.getBonuses({ status: 'ACTIVE' });
  }

  // ============================================
  // Player Bonus Operations
  // ============================================

  async claimBonus(input: ClaimBonusInput): Promise<BonusEnginePlayerBonus> {
    const query = `
      mutation ClaimBonus($input: ClaimBonusDto!) {
        claimBonus(input: $input) {
          id playerId bonusId
          bonusAmount wageringRequired wageredAmount bonusBalance
          freeSpinsRemaining status
          activatedAt expiresAt completedAt
          bonus {
            id name type
          }
        }
      }
    `;

    const result = await this.graphql<{ claimBonus: BonusEnginePlayerBonus }>(query, { input });
    return result.claimBonus;
  }

  async getPlayerBonuses(
    playerId: string,
    status?: string,
  ): Promise<BonusEnginePlayerBonus[]> {
    const query = `
      query GetPlayerBonuses($filters: PlayerBonusFiltersInput!) {
        playerBonuses(filters: $filters) {
          id playerId bonusId
          bonusAmount wageringRequired wageredAmount bonusBalance
          freeSpinsRemaining status
          activatedAt expiresAt completedAt
          bonus {
            id name type wageringMultiplier
          }
        }
      }
    `;

    const filters: any = { playerId };
    if (status) filters.status = status;

    const result = await this.graphql<{ playerBonuses: BonusEnginePlayerBonus[] }>(query, { filters });
    return result.playerBonuses;
  }

  async getPlayerActiveBonus(playerId: string): Promise<BonusEnginePlayerBonus | null> {
    const bonuses = await this.getPlayerBonuses(playerId, 'ACTIVE');
    return bonuses.length > 0 ? bonuses[0] : null;
  }

  async forfeitBonus(playerBonusId: string, playerId: string): Promise<BonusEnginePlayerBonus> {
    const query = `
      mutation ForfeitBonus($playerBonusId: String!, $playerId: String!) {
        forfeitBonus(playerBonusId: $playerBonusId, playerId: $playerId) {
          id playerId bonusId status
          bonusAmount bonusBalance
        }
      }
    `;

    const result = await this.graphql<{ forfeitBonus: BonusEnginePlayerBonus }>(query, {
      playerBonusId,
      playerId,
    });
    return result.forfeitBonus;
  }

  // ============================================
  // Health Check
  // ============================================

  async healthCheck(): Promise<{ status: string; service: string }> {
    const url = `${this.baseUrl}/health`;

    try {
      const response = await fetch(url);
      return response.json();
    } catch (error) {
      this.logger.error(`Health check failed: ${error.message}`);
      return { status: 'error', service: 'bonus-engine' };
    }
  }
}
