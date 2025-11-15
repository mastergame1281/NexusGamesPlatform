import { Request, Response, NextFunction } from 'express';
import { createHash } from 'crypto';
import { RedisClient } from '../services/redis';
import { logger } from '../utils/logger';
import { cacheHitCounter, cacheMissCounter } from '../monitoring/metrics';

export interface CacheOptions {
  ttl: number; // Time to live in seconds
  keyPrefix?: string;
  excludeHeaders?: string[];
  cacheOnlyMethods?: string[];
  cacheOnlyStatusCodes?: number[];
  varyBy?: ('url' | 'headers' | 'query' | 'user')[];
}

const defaultOptions: CacheOptions = {
  ttl: 300, // 5 minutes
  keyPrefix: 'cache',
  excludeHeaders: ['authorization', 'cookie', 'set-cookie'],
  cacheOnlyMethods: ['GET', 'HEAD'],
  cacheOnlyStatusCodes: [200],
  varyBy: ['url', 'query'],
};

/**
 * Redis-based response caching middleware
 */
export class CacheMiddleware {
  private redisClient: RedisClient;
  private options: CacheOptions;

  constructor(redisClient: RedisClient, options: Partial<CacheOptions> = {}) {
    this.redisClient = redisClient;
    this.options = { ...defaultOptions, ...options };
  }

  middleware() {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      // Only cache configured methods
      if (!this.options.cacheOnlyMethods?.includes(req.method)) {
        return next();
      }

      const cacheKey = this.generateCacheKey(req);

      try {
        // Try to get from cache
        const cached = await this.redisClient.get(cacheKey);

        if (cached) {
          const cachedData = JSON.parse(cached);

          // Restore headers
          Object.entries(cachedData.headers).forEach(([key, value]) => {
            res.setHeader(key, value as string);
          });

          // Add cache headers
          res.setHeader('X-Cache', 'HIT');
          res.setHeader('X-Cache-Key', cacheKey);

          // Track cache hit
          cacheHitCounter.inc({ cache_type: 'response' });

          logger.debug('Cache hit', { cacheKey, path: req.path });

          res.status(cachedData.statusCode).send(cachedData.body);
          return;
        }

        // Cache miss - track it
        cacheMissCounter.inc({ cache_type: 'response' });
        res.setHeader('X-Cache', 'MISS');

        // Intercept response to cache it
        const originalJson = res.json.bind(res);
        const originalSend = res.send.bind(res);

        res.json = (body: any): Response => {
          this.cacheResponse(cacheKey, res.statusCode, body, res);
          return originalJson(body);
        };

        res.send = (body: any): Response => {
          this.cacheResponse(cacheKey, res.statusCode, body, res);
          return originalSend(body);
        };

        next();
      } catch (error) {
        logger.error('Cache middleware error', error);
        // On cache error, proceed without caching
        next();
      }
    };
  }

  private generateCacheKey(req: Request): string {
    const parts: string[] = [this.options.keyPrefix || 'cache'];

    for (const varyBy of this.options.varyBy || []) {
      switch (varyBy) {
        case 'url':
          parts.push(req.path);
          break;
        case 'query':
          if (Object.keys(req.query).length > 0) {
            parts.push(JSON.stringify(req.query));
          }
          break;
        case 'headers':
          const relevantHeaders: Record<string, any> = {};
          Object.entries(req.headers).forEach(([key, value]) => {
            if (!this.options.excludeHeaders?.includes(key.toLowerCase())) {
              relevantHeaders[key] = value;
            }
          });
          if (Object.keys(relevantHeaders).length > 0) {
            parts.push(JSON.stringify(relevantHeaders));
          }
          break;
        case 'user':
          if ((req as any).user?.id) {
            parts.push((req as any).user.id);
          }
          break;
      }
    }

    // Create hash for the key
    const keyString = parts.join(':');
    return createHash('md5').update(keyString).digest('hex');
  }

  private async cacheResponse(
    cacheKey: string,
    statusCode: number,
    body: any,
    res: Response
  ): Promise<void> {
    // Only cache configured status codes
    if (!this.options.cacheOnlyStatusCodes?.includes(statusCode)) {
      return;
    }

    try {
      const headers: Record<string, string> = {};
      res.getHeaderNames().forEach((name) => {
        if (!this.options.excludeHeaders?.includes(name.toLowerCase())) {
          const value = res.getHeader(name);
          headers[name] = String(value);
        }
      });

      const cacheData = {
        statusCode,
        headers,
        body,
        cachedAt: new Date().toISOString(),
      };

      await this.redisClient.set(
        cacheKey,
        JSON.stringify(cacheData),
        this.options.ttl
      );

      logger.debug('Response cached', { cacheKey, ttl: this.options.ttl });
    } catch (error) {
      logger.error('Failed to cache response', error);
    }
  }
}

/**
 * Cache invalidation utilities
 */
export class CacheInvalidator {
  private redisClient: RedisClient;

  constructor(redisClient: RedisClient) {
    this.redisClient = redisClient;
  }

  /**
   * Invalidate cache by pattern
   */
  async invalidateByPattern(pattern: string): Promise<number> {
    try {
      const client = this.redisClient.getClient();
      const keys = await client.keys(pattern);

      if (keys.length === 0) {
        return 0;
      }

      await client.del(...keys);
      logger.info('Cache invalidated', { pattern, count: keys.length });
      return keys.length;
    } catch (error) {
      logger.error('Cache invalidation error', error);
      return 0;
    }
  }

  /**
   * Invalidate all cache entries
   */
  async invalidateAll(): Promise<void> {
    try {
      const client = this.redisClient.getClient();
      await client.flushdb();
      logger.info('All cache invalidated');
    } catch (error) {
      logger.error('Failed to invalidate all cache', error);
    }
  }

  /**
   * Invalidate cache for specific service
   */
  async invalidateService(serviceName: string): Promise<number> {
    return this.invalidateByPattern(`cache:*/${serviceName}/*`);
  }
}

/**
 * Pre-configured cache middleware instances
 */

// Short-term cache (1 minute) for frequently accessed data
export const shortTermCache = (redisClient: RedisClient) =>
  new CacheMiddleware(redisClient, {
    ttl: 60,
    keyPrefix: 'cache:short',
  });

// Medium-term cache (5 minutes) for general responses
export const mediumTermCache = (redisClient: RedisClient) =>
  new CacheMiddleware(redisClient, {
    ttl: 300,
    keyPrefix: 'cache:medium',
  });

// Long-term cache (1 hour) for rarely changing data
export const longTermCache = (redisClient: RedisClient) =>
  new CacheMiddleware(redisClient, {
    ttl: 3600,
    keyPrefix: 'cache:long',
  });

// User-specific cache (varies by user ID)
export const userCache = (redisClient: RedisClient) =>
  new CacheMiddleware(redisClient, {
    ttl: 300,
    keyPrefix: 'cache:user',
    varyBy: ['url', 'query', 'user'],
  });
