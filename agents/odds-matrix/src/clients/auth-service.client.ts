import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { CircuitBreakerService } from '../common/resilience/circuit-breaker.service';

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

interface AuthServiceConfig {
  baseUrl: string;
  apiKey: string;
  timeout: number;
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
      timeout:
        this.configService.get<number>('AUTH_SERVICE_TIMEOUT') || 5000,
    };

    this.logger.log(
      `Auth Service Client initialized: ${this.config.baseUrl}`,
    );
  }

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

      if (!introspectionResult.active) {
        return { valid: false, error: 'Token is not active' };
      }

      return {
        valid: true,
        payload: {
          sub: introspectionResult.sub,
          email: introspectionResult.email,
          type: introspectionResult.type,
          tenantId: introspectionResult.tenantId,
          roles: introspectionResult.roles,
          permissions: introspectionResult.permissions,
        },
      };
    } catch (error) {
      this.logger.error(
        `Token validation failed: ${(error as Error).message}`,
      );
      return { valid: false, error: (error as Error).message };
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.config.baseUrl}/health`, {
          timeout: 2000,
        }),
      );
      return response.status === 200;
    } catch {
      return false;
    }
  }
}
