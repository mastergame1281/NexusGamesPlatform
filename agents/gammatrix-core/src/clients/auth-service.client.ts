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
  roles?: string[];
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
      const response = await this.circuitBreaker.execute<PlayerProfile>(
        'auth-service-get-profile',
        async () => {
          const result = await firstValueFrom(
            this.httpService.get<PlayerProfile>(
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

      // Admin type has role only if it is explicitly in their roles array
      if (profile.type === 'admin' && Array.isArray(profile.roles) && profile.roles.includes(role)) return true;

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
   * Sync player to auth-service after registration in gammatrix
   * This ensures both databases have the same user with the same UUID
   */
  async syncPlayerToAuthService(player: {
    id: string;
    email: string;
    username: string;
    passwordHash: string;
    tenantId: string;
    firstName?: string;
    lastName?: string;
    phone?: string;
    country?: string;
    currency?: string;
  }): Promise<{ success: boolean; error?: string }> {
    try {
      await this.circuitBreaker.execute(
        'auth-service-sync-player',
        async () => {
          const result = await firstValueFrom(
            this.httpService.post(
              `${this.config.baseUrl}/api/v1/internal/users/sync`,
              {
                id: player.id,
                email: player.email,
                username: player.username,
                passwordHash: player.passwordHash,
                type: 'player',
                status: 'active',
                tenantId: player.tenantId,
                metadata: {
                  firstName: player.firstName,
                  lastName: player.lastName,
                  phone: player.phone,
                  country: player.country,
                  currency: player.currency,
                },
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

      this.logger.log(`Player ${player.id} synced to auth-service`);
      return { success: true };
    } catch (error) {
      this.logger.error(
        `Failed to sync player to auth-service: ${error.message}`,
        error.stack,
      );
      // Don't fail registration if sync fails - it can be retried
      return { success: false, error: error.message };
    }
  }

  /**
   * Health check for auth-service
   */
  async healthCheck(): Promise<boolean> {
    try {
      const response = await firstValueFrom(
        this.httpService.get<{ status: string }>(`${this.config.baseUrl}/health`, {
          timeout: 2000,
        }),
      );
      return response.status === 200;
    } catch (error) {
      this.logger.warn(`Auth service health check failed: ${error.message}`);
      return false;
    }
  }

  /**
   * Login via auth-service (centralized auth) - Player login
   */
  async login(email: string, password: string): Promise<{
    accessToken: string;
    refreshToken: string;
    user: {
      id: string;
      email: string;
      type: string;
      roles: string[];
    };
  } | null> {
    try {
      const response = await this.circuitBreaker.execute(
        'auth-service-login',
        async () => {
          const result = await firstValueFrom(
            this.httpService.post(
              `${this.config.baseUrl}/api/v1/auth/login`,
              { email, password },
              {
                headers: { 'Content-Type': 'application/json' },
                timeout: this.config.timeout,
              },
            ),
          );
          return result.data;
        },
      );

      this.logger.log(`Login successful via auth-service for: ${email}`);
      return response;
    } catch (error) {
      this.logger.error(`Auth-service login failed: ${error.message}`);
      return null;
    }
  }

  /**
   * Admin login via auth-service (centralized admin auth)
   * This is the single source of truth for admin authentication
   */
  async adminLogin(email: string, password: string, tenantId?: string): Promise<{
    accessToken: string;
    refreshToken: string;
    expiresIn?: number;
    admin: {
      id: string;
      email: string;
      name?: string;
      username?: string;
      role: string;
      roles: string[];
      permissions: string[];
      tenantId: string;
      type: string;
    };
  }> {
    try {
      const response = await this.circuitBreaker.execute(
        'auth-service-admin-login',
        async () => {
          const result = await firstValueFrom(
            this.httpService.post(
              `${this.config.baseUrl}/api/v1/auth/admin/login`,
              { email, password, tenantId: tenantId || 'default' },
              {
                headers: { 'Content-Type': 'application/json' },
                timeout: this.config.timeout,
              },
            ),
          );
          return result.data;
        },
      );

      this.logger.log(`Admin login successful via auth-service for: ${email} (tenant: ${tenantId || 'default'})`);

      // Normalize response: auth-service returns 'user', normalize to 'admin' for frontend
      const userData = response.admin || response.user;

      // Map roles array to single role for backward compatibility
      const roleMapping: Record<string, string> = {
        super_admin: 'SUPER_ADMIN',
        tenant_admin: 'TENANT_ADMIN',
        admin: 'ADMIN',
        support: 'SUPPORT',
        finance: 'FINANCE',
        compliance: 'COMPLIANCE',
      };

      const roles = userData.roles || [];
      let primaryRole = 'ADMIN';
      for (const r of roles) {
        if (roleMapping[r]) {
          primaryRole = roleMapping[r];
          break;
        }
      }

      return {
        accessToken: response.accessToken,
        refreshToken: response.refreshToken,
        expiresIn: response.expiresIn,
        admin: {
          id: userData.id,
          email: userData.email,
          name: userData.name || userData.username || userData.email.split('@')[0],
          username: userData.username,
          role: primaryRole,
          roles: userData.roles || [],
          permissions: userData.permissions || [],
          tenantId: userData.tenantId || tenantId || 'default',
          type: userData.type || 'admin',
        },
      };
    } catch (error) {
      this.logger.error(`Auth-service admin login failed for ${email}: ${error.message}`);
      // Re-throw to let controller handle the error
      throw error;
    }
  }

  /**
   * Get admin profile from auth-service
   */
  async getAdminProfile(userId: string): Promise<{
    id: string;
    email: string;
    name?: string;
    username?: string;
    role: string;
    roles: string[];
    permissions: string[];
    tenantId: string;
    type: string;
  } | null> {
    try {
      const response = await this.circuitBreaker.execute(
        'auth-service-admin-profile',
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

      // Check if user is admin type
      if (response.type !== 'admin') {
        return null;
      }

      // Map roles array to single role for backward compatibility
      const roleMapping: Record<string, string> = {
        super_admin: 'SUPER_ADMIN',
        tenant_admin: 'TENANT_ADMIN',
        admin: 'ADMIN',
        support: 'SUPPORT',
        finance: 'FINANCE',
        compliance: 'COMPLIANCE',
      };

      const roles = response.roles || [];
      let primaryRole = 'ADMIN';
      for (const r of roles) {
        if (roleMapping[r]) {
          primaryRole = roleMapping[r];
          break;
        }
      }

      return {
        id: response.id,
        email: response.email,
        name: response.username || response.email.split('@')[0],
        username: response.username,
        role: primaryRole,
        roles: response.roles || [],
        permissions: response.permissions || [],
        tenantId: response.tenantId || 'default',
        type: response.type,
      };
    } catch (error) {
      this.logger.error(`Failed to get admin profile: ${error.message}`);
      return null;
    }
  }

  /**
   * Register via auth-service (centralized auth)
   */
  async register(data: {
    email: string;
    password: string;
    username?: string;
    tenantId?: string;
    type: 'PLAYER' | 'AFFILIATE';
    metadata?: Record<string, any>;
  }): Promise<{
    accessToken: string;
    refreshToken: string;
    user: {
      id: string;
      email: string;
      type: string;
    };
  } | null> {
    try {
      const response = await this.circuitBreaker.execute(
        'auth-service-register',
        async () => {
          const result = await firstValueFrom(
            this.httpService.post(
              `${this.config.baseUrl}/api/v1/auth/register`,
              data,
              {
                headers: { 'Content-Type': 'application/json' },
                timeout: this.config.timeout,
              },
            ),
          );
          return result.data;
        },
      );

      this.logger.log(`Registration successful via auth-service for: ${data.email}`);
      return response;
    } catch (error) {
      this.logger.error(`Auth-service registration failed: ${error.message}`);
      throw error; // Re-throw for proper error handling
    }
  }

  /**
   * Refresh token via auth-service
   */
  async refreshToken(refreshToken: string): Promise<{
    accessToken: string;
    refreshToken?: string;
  } | null> {
    try {
      const response = await this.circuitBreaker.execute(
        'auth-service-refresh',
        async () => {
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
        },
      );

      return response;
    } catch (error) {
      this.logger.error(`Auth-service token refresh failed: ${error.message}`);
      return null;
    }
  }
}
