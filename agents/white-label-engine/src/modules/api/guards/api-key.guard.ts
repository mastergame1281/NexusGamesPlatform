import { Injectable, CanActivate, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ApiKeyService } from '../api-key.service';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly apiKeyService: ApiKeyService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const apiKey = this.extractApiKey(request);

    if (!apiKey) {
      throw new UnauthorizedException('API key required');
    }

    try {
      const validatedKey = await this.apiKeyService.validate(apiKey);

      // Check rate limit
      const rateLimit = await this.apiKeyService.checkRateLimit(validatedKey.id);

      if (!rateLimit.allowed) {
        throw new UnauthorizedException('Rate limit exceeded');
      }

      // Add to request for later use
      request.apiKey = validatedKey;
      request.tenantId = validatedKey.tenantId;

      // Log usage (async, don't wait)
      const startTime = Date.now();
      request.on('finish', () => {
        const responseTime = Date.now() - startTime;
        this.apiKeyService.logUsage(
          validatedKey.id,
          validatedKey.tenantId,
          request.path,
          request.method,
          request.res.statusCode,
          responseTime,
          request.ip,
          request.headers['user-agent'],
        );
      });

      return true;
    } catch (error) {
      throw new UnauthorizedException(error.message);
    }
  }

  private extractApiKey(request: any): string | undefined {
    // Check Authorization header (Bearer token)
    const authHeader = request.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.substring(7);
    }

    // Check X-API-Key header
    const apiKeyHeader = request.headers['x-api-key'];
    if (apiKeyHeader) {
      return apiKeyHeader;
    }

    // Check query parameter
    const queryKey = request.query.api_key;
    if (queryKey) {
      return queryKey;
    }

    return undefined;
  }
}
