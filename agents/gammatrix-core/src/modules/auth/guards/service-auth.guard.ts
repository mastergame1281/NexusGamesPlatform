import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { timingSafeEqual } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';

/**
 * Service Auth Guard - Allows both JWT tokens and internal API keys
 * Use this guard for endpoints that need to be accessible by both:
 * - End users (via JWT)
 * - Internal microservices (via X-Internal-Api-Key header)
 */
@Injectable()
export class ServiceAuthGuard implements CanActivate {
  private readonly logger = new Logger(ServiceAuthGuard.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();

    // Check for internal API key first (service-to-service)
    const internalApiKey = request.headers['x-internal-api-key'] as string;
    const expectedApiKey = this.configService.get<string>('INTERNAL_API_KEY');

    if (internalApiKey && expectedApiKey && internalApiKey.length === expectedApiKey.length &&
        timingSafeEqual(Buffer.from(internalApiKey), Buffer.from(expectedApiKey))) {
      // Service-to-service call - extract service info
      const serviceName = request.headers['x-service-name'] as string || 'unknown-service';
      this.logger.debug(`Internal service call from: ${serviceName}`);

      // Set a system user context for internal calls
      (request as any).user = {
        sub: 'system',
        email: `${serviceName}@internal.nexusgames`,
        tenantId: 'system',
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
      (request as any).user = payload;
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
