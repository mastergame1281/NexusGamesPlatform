import {
  Injectable,
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import Redis from 'ioredis';

/**
 * Rate limiting configuration decorator
 */
export const RateLimit = (
  limit: number = 100,
  windowMs: number = 60000,
) => {
  return (target: any, key?: string, descriptor?: PropertyDescriptor) => {
    if (descriptor) {
      Reflect.defineMetadata('rateLimit', { limit, windowMs }, descriptor.value);
    } else {
      Reflect.defineMetadata('rateLimit', { limit, windowMs }, target);
    }
  };
};

/**
 * Rate Limit Guard - PCI DSS 6.5.10, ISO 27001 A.14.2
 *
 * Implements rate limiting to prevent brute force attacks and DoS
 * Uses Redis sliding window algorithm for accurate rate limiting
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly logger = new Logger(RateLimitGuard.name);
  private readonly redis: Redis;
  private readonly keyPrefix = 'ratelimit:';

  // Default rate limits (PCI DSS recommendations)
  private readonly defaultLimits = {
    login: { limit: 5, windowMs: 900000 }, // 5 attempts per 15 minutes
    api: { limit: 100, windowMs: 60000 }, // 100 requests per minute
    password: { limit: 3, windowMs: 3600000 }, // 3 attempts per hour
  };

  constructor(
    private readonly configService: ConfigService,
    private readonly reflector: Reflector,
  ) {
    this.redis = new Redis({
      host: this.configService.get<string>('REDIS_HOST', 'localhost'),
      port: this.configService.get<number>('REDIS_PORT', 6379),
      password: this.configService.get<string>('REDIS_PASSWORD'),
      db: this.configService.get<number>('REDIS_DB', 0),
    });

    this.redis.on('error', (error) => {
      this.logger.error('Redis connection error', error.stack);
    });
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const handler = context.getHandler();
    const controller = context.getClass();

    // Get rate limit config from decorator or defaults
    const rateLimitConfig =
      this.reflector.get('rateLimit', handler) ||
      this.reflector.get('rateLimit', controller) ||
      this.defaultLimits.api;

    // Determine rate limit key (IP + endpoint or user ID)
    const identifier = this.getIdentifier(request);
    const endpoint = `${request.method}:${request.route?.path || request.url}`;
    const key = `${this.keyPrefix}${identifier}:${endpoint}`;

    try {
      const allowed = await this.checkRateLimit(
        key,
        rateLimitConfig.limit,
        rateLimitConfig.windowMs,
      );

      if (!allowed) {
        const retryAfter = Math.ceil(rateLimitConfig.windowMs / 1000);

        this.logger.warn(
          `Rate limit exceeded for ${identifier} on ${endpoint}`,
        );

        // PCI DSS 10.2.4: Log security events
        await this.logRateLimitViolation(identifier, endpoint);

        throw new HttpException(
          {
            statusCode: HttpStatus.TOO_MANY_REQUESTS,
            message: 'Rate limit exceeded',
            retryAfter,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      // Add rate limit headers to response
      this.addRateLimitHeaders(request, rateLimitConfig, key);

      return true;
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      // Fail open if Redis is unavailable (log and allow)
      this.logger.error('Rate limit check failed', error.stack);
      return true;
    }
  }

  /**
   * Check rate limit using sliding window algorithm
   * ISO 27001 A.14.2: Secure development lifecycle
   *
   * @param key - Rate limit key
   * @param limit - Maximum requests allowed
   * @param windowMs - Time window in milliseconds
   * @returns True if request is allowed
   */
  private async checkRateLimit(
    key: string,
    limit: number,
    windowMs: number,
  ): Promise<boolean> {
    const now = Date.now();
    const windowStart = now - windowMs;

    // Use Redis sorted set for sliding window
    const pipeline = this.redis.pipeline();

    // Remove old entries
    pipeline.zremrangebyscore(key, 0, windowStart);

    // Count current requests in window
    pipeline.zcard(key);

    // Add current request
    pipeline.zadd(key, now, `${now}-${Math.random()}`);

    // Set expiration
    pipeline.expire(key, Math.ceil(windowMs / 1000));

    const results = await pipeline.exec();

    // Get count from zcard result
    const count = results[1][1] as number;

    return count < limit;
  }

  /**
   * Get unique identifier for rate limiting
   * Uses IP address and User-Agent for anonymous users
   * Uses user ID for authenticated users
   *
   * @param request - HTTP request
   * @returns Unique identifier
   */
  private getIdentifier(request: any): string {
    // Use authenticated user ID if available
    if (request.user?.id) {
      return `user:${request.user.id}`;
    }

    // Fall back to IP address
    const ip = this.getClientIp(request);
    const userAgent = request.headers['user-agent'] || 'unknown';

    // Hash IP + User-Agent for privacy
    const crypto = require('crypto');
    const hash = crypto
      .createHash('sha256')
      .update(`${ip}:${userAgent}`)
      .digest('hex')
      .substring(0, 16);

    return `anon:${hash}`;
  }

  /**
   * Get client IP address
   * Handles X-Forwarded-For and other proxy headers
   *
   * @param request - HTTP request
   * @returns Client IP address
   */
  private getClientIp(request: any): string {
    const forwarded = request.headers['x-forwarded-for'];
    if (forwarded) {
      return forwarded.split(',')[0].trim();
    }

    return (
      request.headers['x-real-ip'] ||
      request.connection?.remoteAddress ||
      request.socket?.remoteAddress ||
      'unknown'
    );
  }

  /**
   * Add rate limit headers to response
   * Standard X-RateLimit headers
   *
   * @param request - HTTP request
   * @param config - Rate limit configuration
   * @param key - Rate limit key
   */
  private async addRateLimitHeaders(
    request: any,
    config: any,
    key: string,
  ): Promise<void> {
    try {
      const now = Date.now();
      const windowStart = now - config.windowMs;

      // Get current count
      await this.redis.zremrangebyscore(key, 0, windowStart);
      const count = await this.redis.zcard(key);

      const remaining = Math.max(0, config.limit - count);
      const resetTime = now + config.windowMs;

      // Attach to request for response headers
      request.rateLimitHeaders = {
        'X-RateLimit-Limit': config.limit,
        'X-RateLimit-Remaining': remaining,
        'X-RateLimit-Reset': Math.ceil(resetTime / 1000),
      };
    } catch (error) {
      this.logger.error('Failed to add rate limit headers', error.stack);
    }
  }

  /**
   * Log rate limit violation
   * PCI DSS Requirement 10: Track and monitor access
   *
   * @param identifier - User/IP identifier
   * @param endpoint - API endpoint
   */
  private async logRateLimitViolation(
    identifier: string,
    endpoint: string,
  ): Promise<void> {
    const violationKey = `${this.keyPrefix}violations:${identifier}`;
    const violation = {
      identifier,
      endpoint,
      timestamp: new Date().toISOString(),
    };

    try {
      await this.redis.lpush(violationKey, JSON.stringify(violation));
      await this.redis.ltrim(violationKey, 0, 99); // Keep last 100 violations
      await this.redis.expire(violationKey, 86400); // 24 hours
    } catch (error) {
      this.logger.error('Failed to log rate limit violation', error.stack);
    }
  }

  /**
   * Get rate limit violations for identifier
   * ISO 27001 A.12.4: Logging and monitoring
   *
   * @param identifier - User/IP identifier
   * @returns Array of violations
   */
  async getViolations(identifier: string): Promise<any[]> {
    try {
      const violationKey = `${this.keyPrefix}violations:${identifier}`;
      const violations = await this.redis.lrange(violationKey, 0, -1);

      return violations.map((v) => JSON.parse(v));
    } catch (error) {
      this.logger.error('Failed to get violations', error.stack);
      return [];
    }
  }

  /**
   * Reset rate limit for identifier
   * Admin function for manual intervention
   *
   * @param identifier - User/IP identifier
   * @param endpoint - Optional specific endpoint
   */
  async resetRateLimit(
    identifier: string,
    endpoint?: string,
  ): Promise<void> {
    try {
      const pattern = endpoint
        ? `${this.keyPrefix}${identifier}:*${endpoint}*`
        : `${this.keyPrefix}${identifier}:*`;

      const keys = await this.redis.keys(pattern);

      if (keys.length > 0) {
        await this.redis.del(...keys);
        this.logger.log(`Rate limit reset for ${identifier}`);
      }
    } catch (error) {
      this.logger.error('Failed to reset rate limit', error.stack);
      throw new Error('Rate limit reset failed');
    }
  }

  /**
   * Cleanup on module destroy
   */
  async onModuleDestroy(): Promise<void> {
    await this.redis.quit();
  }
}
