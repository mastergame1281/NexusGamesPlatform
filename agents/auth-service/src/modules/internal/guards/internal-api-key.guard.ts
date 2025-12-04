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
 * Guard to protect internal API endpoints
 * Validates X-Internal-Api-Key header against configured key
 */
@Injectable()
export class InternalApiKeyGuard implements CanActivate {
  private readonly logger = new Logger(InternalApiKeyGuard.name);
  private readonly internalApiKey: string;

  constructor(private readonly configService: ConfigService) {
    this.internalApiKey =
      this.configService.get<string>('INTERNAL_API_KEY') || 'internal-api-key';
    this.logger.log('Internal API Key Guard initialized');
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const apiKey = request.headers['x-internal-api-key'] as string;

    if (!apiKey) {
      this.logger.warn('Missing X-Internal-Api-Key header');
      throw new UnauthorizedException('Missing internal API key');
    }

    if (apiKey !== this.internalApiKey) {
      this.logger.warn('Invalid internal API key provided');
      throw new UnauthorizedException('Invalid internal API key');
    }

    this.logger.debug('Internal API key validated successfully');
    return true;
  }
}
