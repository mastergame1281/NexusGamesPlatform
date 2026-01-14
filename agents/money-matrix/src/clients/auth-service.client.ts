import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { CircuitBreakerService } from '../common/resilience/circuit-breaker.service';
import { GammatrixCoreClient } from './gammatrix-core.client';

export interface AuthServiceConfig {
  baseUrl: string;
  apiKey: string;
  timeout: number;
}

export interface TokenValidationResponse {
  valid: boolean;
  payload?: {
    sub: string;
    email: string;
    type: 'player' | 'admin' | 'affiliate' | 'service';
    tenantId: string;
    roles?: string[];
    permissions?: string[];
  };
  error?: string;
}

export interface PlayerProfile {
  id: string;
  email: string;
  username: string;
  type: string;
  status: string;
  emailVerified: boolean;
  mfaEnabled: boolean;
  lastLoginAt?: Date;
  createdAt: Date;
}

@Injectable()
export class AuthServiceClient {
  private readonly logger = new Logger(AuthServiceClient.name);
  private readonly config: AuthServiceConfig;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly circuitBreaker: CircuitBreakerService,
    @Inject(forwardRef(() => GammatrixCoreClient))
    private readonly gammatrixClient: GammatrixCoreClient,
  ) {
    this.config = {
      baseUrl:
        this.configService.get<string>('AUTH_SERVICE_URL') ||
        'http://auth-service-nexusgames-service.applications.svc.cluster.local:3000',
      apiKey:
        this.configService.get<string>('INTERNAL_API_KEY') ||
        this.configService.get<string>('AUTH_SERVICE_API_KEY') ||
        '',
      timeout: this.configService.get<number>('AUTH_SERVICE_TIMEOUT') || 5000,
    };

    if (!this.config.apiKey) {
      this.logger.warn('INTERNAL_API_KEY not configured - auth-service calls will fail');
    }

    this.logger.log(
      `Auth Service Client initialized: ${this.config.baseUrl}`,
    );
  }

  /**
   * Validate JWT token with auth-service
   */
  async validateToken(token: string): Promise<TokenValidationResponse> {
    try {
      const introspectionResult = await this.circuitBreaker.execute(
        'auth-service-validate-token',
        async () => {
          const result = await firstValueFrom(
            this.httpService.post(
              `${this.config.baseUrl}/api/v1/internal/tokens/introspect`,
              { token },
              {
                headers: {
                  'X-Internal-Api-Key': this.config.apiKey,
                  'Content-Type': 'application/json',
                },
                timeout: this.config.timeout,
              },
            ),
          );
          return result.data;
        },
      );

      // Transform IntrospectionResult to TokenValidationResponse
      if (!introspectionResult.active) {
        return {
          valid: false,
          error: 'Token is not active',
        };
      }

      this.logger.debug(`Token validated for user: ${introspectionResult.sub}`);

      return {
        valid: true,
        payload: {
          sub: introspectionResult.sub,
          email: introspectionResult.email,
          type: introspectionResult.type as 'player' | 'admin' | 'affiliate' | 'service',
          tenantId: introspectionResult.tenantId,
          roles: introspectionResult.roles,
          permissions: introspectionResult.permissions,
        },
      };
    } catch (error) {
      this.logger.error(
        `Token validation failed: ${error.message}`,
        error.stack,
      );
      return {
        valid: false,
        error: error.message,
      };
    }
  }

  /**
   * Get player profile from auth-service
   */
  async getPlayerProfile(userId: string): Promise<PlayerProfile | null> {
    try {
      const response = await this.circuitBreaker.execute(
        'auth-service-get-profile',
        async () => {
          const result = await firstValueFrom(
            this.httpService.get(
              `${this.config.baseUrl}/api/v1/internal/users/${userId}`,
              {
                headers: {
                  'X-Internal-Api-Key': this.config.apiKey,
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
        `Failed to get player profile: ${error.message}`,
        error.stack,
      );
      return null;
    }
  }

  /**
   * Check if user has specific role
   */
  async hasRole(userId: string, role: string): Promise<boolean> {
    try {
      const profile = await this.getPlayerProfile(userId);
      if (!profile) return false;

      // Admin type automatically has admin role
      if (profile.type === 'admin') return true;

      // Check in roles array (future implementation)
      return false;
    } catch (error) {
      this.logger.error(`Failed to check role: ${error.message}`, error.stack);
      return false;
    }
  }

  /**
   * Verify player is eligible for deposits
   * Deposits allowed without email verification
   */
  async verifyDepositEligibility(userId: string): Promise<{
    eligible: boolean;
    reason?: string;
  }> {
    try {
      const profile = await this.getPlayerProfile(userId);

      if (!profile) {
        return { eligible: false, reason: 'Player not found' };
      }

      if (profile.status !== 'active') {
        return {
          eligible: false,
          reason: `Account is ${profile.status}`,
        };
      }

      return { eligible: true };
    } catch (error) {
      this.logger.error(
        `Failed to verify deposit eligibility: ${error.message}`,
        error.stack,
      );
      return {
        eligible: false,
        reason: 'Verification service unavailable',
      };
    }
  }

  /**
   * Verify player is eligible for withdrawals
   * Withdrawals require email verification
   * Note: Email verification status is fetched from gammatrix-core (source of truth)
   */
  async verifyWithdrawalEligibility(userId: string): Promise<{
    eligible: boolean;
    reason?: string;
  }> {
    try {
      // Get player status from auth-service
      const profile = await this.getPlayerProfile(userId);

      if (!profile) {
        return { eligible: false, reason: 'Player not found' };
      }

      if (profile.status !== 'active') {
        return {
          eligible: false,
          reason: `Account is ${profile.status}`,
        };
      }

      // Get email verification status from gammatrix-core (source of truth)
      const playerData = await this.gammatrixClient.getPlayerInternal(userId);

      if (!playerData) {
        this.logger.warn(`Player ${userId} not found in gammatrix-core, falling back to auth-service data`);
        // Fallback to auth-service data if gammatrix-core is unavailable
        if (!profile.emailVerified) {
          return {
            eligible: false,
            reason: 'Email must be verified for withdrawals',
          };
        }
      } else if (!playerData.emailVerified) {
        return {
          eligible: false,
          reason: 'Email must be verified for withdrawals',
        };
      }

      return { eligible: true };
    } catch (error) {
      this.logger.error(
        `Failed to verify withdrawal eligibility: ${error.message}`,
        error.stack,
      );
      return {
        eligible: false,
        reason: 'Verification service unavailable',
      };
    }
  }

  /**
   * Verify player is active and can make transactions (backwards compatibility)
   * @deprecated Use verifyDepositEligibility or verifyWithdrawalEligibility instead
   */
  async verifyPlayerEligibility(userId: string): Promise<{
    eligible: boolean;
    reason?: string;
  }> {
    return this.verifyWithdrawalEligibility(userId);
  }

  /**
   * Health check for auth-service
   */
  async healthCheck(): Promise<boolean> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.config.baseUrl}/health`, {
          timeout: 2000,
        }),
      );
      return response.status === 200;
    } catch (error) {
      this.logger.warn(`Auth service health check failed: ${error.message}`);
      return false;
    }
  }
}
