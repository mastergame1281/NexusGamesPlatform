import { Injectable, CanActivate, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'crypto';

@Injectable()
export class InternalApiKeyGuard implements CanActivate {
  constructor(private configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const apiKey = request.headers['x-internal-api-key'] as string;
    const expectedKey = this.configService.get<string>('INTERNAL_API_KEY');

    if (!expectedKey) {
      throw new UnauthorizedException('INTERNAL_API_KEY not configured');
    }

    if (!apiKey || apiKey.length !== expectedKey.length ||
        !timingSafeEqual(Buffer.from(apiKey), Buffer.from(expectedKey))) {
      throw new UnauthorizedException('Invalid internal API key');
    }

    return true;
  }
}
