import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { CircuitBreakerService } from '../common/resilience/circuit-breaker.service';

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

export interface AuthLoginResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user?: {
    id: string;
    email: string;
    type: string;
  };
  affiliate?: {
    id: string;
    code: string;
    companyName: string;
    type: string;
    status: string;
    tenantId: string;
  };
}

export interface SyncUserInput {
  id: string;
  email: string;
  username: string;
  passwordHash: string;
  type: 'player' | 'admin' | 'affiliate' | 'service';
  status: string;
  tenantId: string;
  metadata?: Record<string, any>;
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
    };

    if (!this.config.apiKey) {
      this.logger.warn('INTERNAL_API_KEY not configured - auth-service calls will fail');
    }

    this.logger.log(
      `Auth Service Client initialized: ${this.config.baseUrl}`,
    );
  }

  /**
   * Login via auth-service
   */
  async login(email: string, password: string, tenantId?: string): Promise<AuthLoginResponse> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (tenantId) {
      headers['x-tenant-id'] = tenantId;
    }
    const result = await firstValueFrom(
      this.httpService.post(
        `${this.config.baseUrl}/api/v1/auth/login`,
        { email, password },
        {
          headers,
          timeout: this.config.timeout,
        },
      ),
    );
    return result.data;
  }

  /**
   * Refresh token via auth-service
   */
  async refreshToken(refreshToken: string): Promise<AuthLoginResponse> {
    const result = await firstValueFrom(
      this.httpService.post(
        `${this.config.baseUrl}/api/v1/auth/refresh`,
        { refreshToken },
        {
          headers: { 'Content-Type': 'application/json' },
          timeout: this.config.timeout,
        },
      ),
    );
    return result.data;
  }

  /**
   * Sync user to auth-service (create or update)
   */
  async syncUser(input: SyncUserInput): Promise<{ success: boolean; id: string; email: string }> {
    const result = await firstValueFrom(
      this.httpService.post(
        `${this.config.baseUrl}/api/v1/internal/users/sync`,
        input,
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

      // Transform introspection response to TokenValidationResponse
      // Auth-service returns { valid: boolean, payload?: {...}, error?: string }
      if (!introspectionResult.valid) {
        return {
          valid: false,
          error: introspectionResult.error || 'Token is not valid',
        };
      }

      const payload = introspectionResult.payload;
      this.logger.debug(`Token validated for user: ${payload?.sub}, tenantId: ${payload?.tenantId}`);

      return {
        valid: true,
        payload: {
          sub: payload.sub,
          email: payload.email,
          type: payload.type as 'player' | 'admin' | 'affiliate' | 'service',
          tenantId: payload.tenantId,
          roles: payload.roles,
          permissions: payload.permissions,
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
