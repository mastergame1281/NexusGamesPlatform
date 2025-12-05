import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { of, throwError } from 'rxjs';
import { AuthServiceClient } from './auth-service.client';
import { CircuitBreakerService } from '../common/resilience/circuit-breaker.service';

describe('AuthServiceClient', () => {
  let client: AuthServiceClient;
  let httpService: jest.Mocked<HttpService>;
  let circuitBreaker: jest.Mocked<CircuitBreakerService>;

  const mockConfig = {
    get: jest.fn((key: string) => {
      const config = {
        AUTH_SERVICE_URL: 'http://auth-service:3000',
        AUTH_SERVICE_API_KEY: 'test-api-key',
        AUTH_SERVICE_TIMEOUT: 5000,
        SERVICE_ACCOUNT_TOKEN: 'test-service-token',
      };
      return config[key];
    }),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthServiceClient,
        {
          provide: HttpService,
          useValue: {
            post: jest.fn(),
            get: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: mockConfig,
        },
        {
          provide: CircuitBreakerService,
          useValue: {
            execute: jest.fn((name, fn) => fn()),
          },
        },
      ],
    }).compile();

    client = module.get<AuthServiceClient>(AuthServiceClient);
    httpService = module.get(HttpService);
    circuitBreaker = module.get(CircuitBreakerService);
  });

  describe('validateToken', () => {
    it('should validate token successfully', async () => {
      const mockResponse = {
        data: {
          active: true,
          sub: 'user-123',
          email: 'test@example.com',
          type: 'admin',
          tenantId: 'tenant-123',
          roles: ['admin'],
          permissions: ['tenant:create:global'],
        },
      };

      httpService.post.mockReturnValue(of(mockResponse) as any);

      const result = await client.validateToken('test-token');

      expect(result.valid).toBe(true);
      expect(result.payload?.sub).toBe('user-123');
      expect(result.payload?.permissions).toContain('tenant:create:global');
    });

    it('should handle inactive token', async () => {
      const mockResponse = {
        data: {
          active: false,
        },
      };

      httpService.post.mockReturnValue(of(mockResponse) as any);

      const result = await client.validateToken('invalid-token');

      expect(result.valid).toBe(false);
      expect(result.error).toBe('Token is not active');
    });

    it('should handle validation error', async () => {
      httpService.post.mockReturnValue(
        throwError(() => new Error('Network error')) as any,
      );

      const result = await client.validateToken('test-token');

      expect(result.valid).toBe(false);
      expect(result.error).toContain('Network error');
    });
  });

  describe('refreshToken', () => {
    it('should refresh token successfully', async () => {
      const mockResponse = {
        data: {
          accessToken: 'new-access-token',
          refreshToken: 'new-refresh-token',
          expiresIn: 3600,
        },
      };

      httpService.post.mockReturnValue(of(mockResponse) as any);

      const result = await client.refreshToken('old-refresh-token');

      expect(result).not.toBeNull();
      expect(result?.accessToken).toBe('new-access-token');
      expect(result?.expiresIn).toBe(3600);
    });

    it('should return null on refresh failure', async () => {
      httpService.post.mockReturnValue(
        throwError(() => new Error('Invalid refresh token')) as any,
      );

      const result = await client.refreshToken('invalid-token');

      expect(result).toBeNull();
    });
  });

  describe('hasPermission', () => {
    it('should return true for matching permission', async () => {
      const mockProfile = {
        data: {
          id: 'user-123',
          email: 'test@example.com',
          username: 'testuser',
          type: 'admin',
          status: 'active',
          emailVerified: true,
          mfaEnabled: false,
          createdAt: new Date(),
          permissions: ['tenant:create:global', 'tenant:read:tenant'],
        },
      };

      httpService.get.mockReturnValue(of(mockProfile) as any);

      const result = await client.hasPermission('user-123', 'tenant:create:global');

      expect(result).toBe(true);
    });

    it('should return true for wildcard permission', async () => {
      const mockProfile = {
        data: {
          id: 'user-123',
          email: 'test@example.com',
          username: 'testuser',
          type: 'admin',
          status: 'active',
          emailVerified: true,
          mfaEnabled: false,
          createdAt: new Date(),
          permissions: ['*:*:global'],
        },
      };

      httpService.get.mockReturnValue(of(mockProfile) as any);

      const result = await client.hasPermission('user-123', 'tenant:create:global');

      expect(result).toBe(true);
    });

    it('should return false for non-matching permission', async () => {
      const mockProfile = {
        data: {
          id: 'user-123',
          email: 'test@example.com',
          username: 'testuser',
          type: 'player',
          status: 'active',
          emailVerified: true,
          mfaEnabled: false,
          createdAt: new Date(),
          permissions: ['tenant:read:own'],
        },
      };

      httpService.get.mockReturnValue(of(mockProfile) as any);

      const result = await client.hasPermission('user-123', 'tenant:delete:global');

      expect(result).toBe(false);
    });
  });

  describe('getServiceAccountToken', () => {
    it('should return cached service account token', async () => {
      const token = await client.getServiceAccountToken();

      expect(token).toBe('test-service-token');
      expect(httpService.post).not.toHaveBeenCalled();
    });
  });

  describe('healthCheck', () => {
    it('should return true for healthy service', async () => {
      httpService.get.mockReturnValue(of({ status: 200 } as any) as any);

      const result = await client.healthCheck();

      expect(result).toBe(true);
    });

    it('should return false for unhealthy service', async () => {
      httpService.get.mockReturnValue(
        throwError(() => new Error('Service unavailable')) as any,
      );

      const result = await client.healthCheck();

      expect(result).toBe(false);
    });
  });
});
