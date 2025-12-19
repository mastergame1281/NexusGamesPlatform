import { Injectable, CanActivate, ExecutionContext, UnauthorizedException, Logger } from '@nestjs/common';
import { ApiKeyService } from '../api-key.service';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  private readonly logger = new Logger(ApiKeyGuard.name);

  constructor(private readonly apiKeyService: ApiKeyService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const apiKeyString = this.extractApiKey(request);

    if (!apiKeyString) {
      throw new UnauthorizedException('API key required');
    }

    try {
      // Extract key ID (without secret) for rate limit check FIRST
      // This prevents expensive bcrypt operations when rate limited
      const [keyId] = apiKeyString.split('.');
      if (keyId) {
        const preRateLimit = await this.apiKeyService.checkRateLimitByKey(keyId);
        if (!preRateLimit.allowed) {
          this.logger.warn(`Rate limit exceeded for key: ${keyId.substring(0, 8)}...`);
          throw new UnauthorizedException('Rate limit exceeded');
        }
      }

      // Now validate (expensive bcrypt operation) - includes IP whitelist check
      const validatedKey = await this.apiKeyService.validate(apiKeyString, request.ip);

      // Add to request for later use
      request.apiKey = validatedKey;
      request.tenantId = validatedKey.tenantId;

      // Log usage (async, don't wait) - with sanitized endpoint
      const startTime = Date.now();
      request.on('finish', () => {
        const responseTime = Date.now() - startTime;
        // Sanitize endpoint to remove UUIDs and query params for logging
        const sanitizedPath = this.sanitizeEndpoint(request.path);
        this.apiKeyService.logUsage(
          validatedKey.id,
          validatedKey.tenantId,
          sanitizedPath,
          request.method,
          request.res.statusCode,
          responseTime,
          request.ip,
          request.headers['user-agent'],
        );
      });

      return true;
    } catch (error) {
      // Use generic error message to prevent enumeration
      throw new UnauthorizedException('Invalid API key');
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

    // SECURITY: Query parameter support REMOVED
    // API keys in URLs get logged in server access logs, browser history,
    // referrer headers, and proxy caches - exposing credentials
    // API keys should only be passed via Authorization header or X-API-Key header

    return undefined;
  }

  /**
   * Sanitize endpoint path to remove sensitive data before logging
   * Replaces UUIDs with :id and removes query parameters
   */
  private sanitizeEndpoint(path: string): string {
    return path
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id')
      .replace(/\?.*$/, '');
  }
}
