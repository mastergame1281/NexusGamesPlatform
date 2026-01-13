import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { CircuitBreakerService } from '../common/resilience/circuit-breaker.service';
import { matchesPermission } from '../common/auth-utils';

export interface AuthServiceConfig {
  baseUrl: string;
  apiKey: string;
  timeout: number;
  serviceAccountToken?: string;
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

export interface TokenRefreshResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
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
  roles?: string[];
  permissions?: string[];
}

@Injectable()
export class AuthServiceClient {
  private readonly logger = new Logger(AuthServiceClient.name);
  private readonly config: AuthServiceConfig;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly circuitBreaker: CircuitBreakerService,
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
      serviceAccountToken: this.configService.get<string>('SERVICE_ACCOUNT_TOKEN'),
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
   * Verify player is active and can make transactions
   */
  async verifyPlayerEligibility(userId: string): Promise<{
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

      if (!profile.emailVerified) {
        return {
          eligible: false,
          reason: 'Email not verified',
        };
      }

      return { eligible: true };
    } catch (error) {
      this.logger.error(
        `Failed to verify player eligibility: ${error.message}`,
        error.stack,
      );
      return {
        eligible: false,
        reason: 'Verification service unavailable',
      };
    }
  }

  /**
   * Refresh JWT token
   */
  async refreshToken(refreshToken: string): Promise<TokenRefreshResponse | null> {
    try {
      const response = await this.circuitBreaker.execute(
        'auth-service-refresh-token',
        async () => {
          const result = await firstValueFrom(
            this.httpService.post(
              `${this.config.baseUrl}/api/v1/token/refresh`,
              { refreshToken },
              {
                headers: {
                  'Content-Type': 'application/json',
                },
                timeout: this.config.timeout,
              },
            ),
          );
          return result.data;
        },
      );

      this.logger.debug('Token refreshed successfully');
      return response;
    } catch (error) {
      this.logger.error(
        `Token refresh failed: ${error.message}`,
        error.stack,
      );
      return null;
    }
  }

  /**
   * Get service account token for internal operations
   */
  async getServiceAccountToken(): Promise<string | null> {
    // Return cached service account token if available
    if (this.config.serviceAccountToken) {
      return this.config.serviceAccountToken;
    }

    try {
      const response = await this.circuitBreaker.execute(
        'auth-service-service-token',
        async () => {
          const result = await firstValueFrom(
            this.httpService.post(
              `${this.config.baseUrl}/api/v1/internal/service-token`,
              {
                serviceName: 'white-label-engine',
              },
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

      this.logger.debug('Service account token obtained');
      return response.accessToken;
    } catch (error) {
      this.logger.error(
        `Failed to get service account token: ${error.message}`,
        error.stack,
      );
      return null;
    }
  }

  /**
   * Check if user has specific permission
   */
  async hasPermission(
    userId: string,
    requiredPermission: string,
  ): Promise<boolean> {
    try {
      const profile = await this.getPlayerProfile(userId);
      if (!profile || !profile.permissions) return false;

      // Check if any user permission matches the required permission
      return profile.permissions.some((userPerm) =>
        matchesPermission(userPerm, requiredPermission),
      );
    } catch (error) {
      this.logger.error(
        `Failed to check permission: ${error.message}`,
        error.stack,
      );
      return false;
    }
  }

  /**
   * Check if user has any of the specified permissions
   */
  async hasAnyPermission(
    userId: string,
    requiredPermissions: string[],
  ): Promise<boolean> {
    for (const permission of requiredPermissions) {
      if (await this.hasPermission(userId, permission)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Check if user has all specified permissions
   */
  async hasAllPermissions(
    userId: string,
    requiredPermissions: string[],
  ): Promise<boolean> {
    for (const permission of requiredPermissions) {
      if (!(await this.hasPermission(userId, permission))) {
        return false;
      }
    }
    return true;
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
