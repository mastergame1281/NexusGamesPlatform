import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';

/**
 * Service Auth Guard
 * Validates internal service-to-service API key authentication
 * Used for /internal/* endpoints
 */
@Injectable()
export class ServiceAuthGuard implements CanActivate {
  private readonly logger = new Logger(ServiceAuthGuard.name);

  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();

    const internalApiKey = request.headers['x-internal-api-key'] as string;
    const expectedApiKey = this.configService.get<string>('INTERNAL_API_KEY');

    if (!internalApiKey) {
      throw new UnauthorizedException('Internal API key required');
    }

    if (!expectedApiKey) {
      this.logger.error('INTERNAL_API_KEY not configured');
      throw new UnauthorizedException('Service authentication not configured');
    }

    if (internalApiKey !== expectedApiKey) {
      this.logger.warn('Invalid internal API key attempt');
      throw new UnauthorizedException('Invalid internal API key');
    }

    const serviceName = (request.headers['x-service-name'] as string) || 'unknown-service';
    this.logger.debug(`Internal service call authenticated from: ${serviceName}`);

    // Set system user context
    (request as any).user = {
      sub: 'system',
      email: `${serviceName}@internal.nexusgames`,
      tenantId: 'system',
      type: 'service',
      roles: ['service'],
      isInternalService: true,
      serviceName,
    };

    return true;
  }
}
