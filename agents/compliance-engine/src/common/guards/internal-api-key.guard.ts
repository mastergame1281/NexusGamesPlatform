import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Guard for internal service-to-service communication
 * Validates X-Internal-Api-Key header
 */
@Injectable()
export class InternalApiKeyGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const apiKey = request.headers['x-internal-api-key'];

    if (!apiKey) {
      throw new UnauthorizedException('Internal API key required');
    }

    const validKey = this.configService.get<string>('compliance.internalApiKey');

    if (apiKey !== validKey) {
      throw new UnauthorizedException('Invalid internal API key');
    }

    return true;
  }
}
