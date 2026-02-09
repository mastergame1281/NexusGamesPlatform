import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';

/**
 * Composite Auth Guard - Accepts both JWT Bearer tokens and internal API keys.
 *
 * Use on admin-facing endpoints that must also remain accessible to internal services.
 * - Admin portal requests arrive with Authorization: Bearer <jwt>
 * - Internal service requests arrive with X-Internal-Api-Key header
 *
 * The guard tries internal API key first (cheap check), then falls back to JWT verification.
 */
@Injectable()
export class ServiceOrJwtAuthGuard implements CanActivate {
  private readonly logger = new Logger(ServiceOrJwtAuthGuard.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();

    // Check for internal API key first (service-to-service)
    const internalApiKey = request.headers['x-internal-api-key'] as string;
    const expectedApiKey = this.configService.get<string>('INTERNAL_API_KEY');

    if (internalApiKey && expectedApiKey && internalApiKey === expectedApiKey) {
      const serviceName =
        (request.headers['x-service-name'] as string) || 'unknown-service';
      this.logger.debug(`Internal service call from: ${serviceName}`);

      (request as any).user = {
        sub: 'system',
        email: `${serviceName}@internal.nexusgames`,
        tenantId: (request.headers['x-tenant-id'] as string) || 'system',
        roles: ['service'],
        isInternalService: true,
        serviceName,
      };
      return true;
    }

    // Fall back to JWT authentication
    const token = this.extractTokenFromHeader(request);
    if (!token) {
      throw new UnauthorizedException('No authorization token provided');
    }

    try {
      const payload = await this.jwtService.verifyAsync(token, {
        secret: this.configService.get<string>('JWT_SECRET'),
      });

      (request as any).user = {
        sub: payload.sub,
        id: payload.sub,
        email: payload.email,
        tenantId: payload.tenantId,
        roles: payload.roles || [],
        permissions: payload.permissions || [],
        type: payload.type,
        isAdmin: payload.type === 'admin',
        isService: payload.type === 'service',
      };

      return true;
    } catch (error) {
      this.logger.warn(`JWT validation failed: ${error.message}`);
      throw new UnauthorizedException('Invalid or expired token');
    }
  }

  private extractTokenFromHeader(request: Request): string | undefined {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' ? token : undefined;
  }
}
