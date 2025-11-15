import { Request, Response, NextFunction } from 'express';
import { RateLimiterRedis, RateLimiterMemory } from 'rate-limiter-flexible';
import { config } from '../config';
import { logger } from '../utils/logger';
import Redis from 'ioredis';

// Redis client for rate limiting
let redisClient: Redis | null = null;
let defaultRateLimiter: RateLimiterRedis | RateLimiterMemory;

try {
  redisClient = new Redis({
    host: config.redis.host,
    port: config.redis.port,
    password: config.redis.password,
    db: config.redis.db,
    enableOfflineQueue: false,
  });

  defaultRateLimiter = new RateLimiterRedis({
    storeClient: redisClient,
    keyPrefix: 'rate_limit',
    points: config.rateLimit.maxRequests,
    duration: config.rateLimit.windowMs / 1000, // seconds
    blockDuration: 0, // No automatic blocking
  });

  logger.info('Redis-based rate limiter initialized');
} catch (error) {
  logger.warn('Failed to initialize Redis rate limiter, falling back to memory', error);

  // Fallback to memory-based rate limiter
  defaultRateLimiter = new RateLimiterMemory({
    points: config.rateLimit.maxRequests,
    duration: config.rateLimit.windowMs / 1000,
  });
}

/**
 * Rate limiting middleware
 */
export const rateLimiter = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    // Skip rate limiting for health checks
    if (req.path === '/health' || req.path === '/ready' || req.path === '/metrics') {
      return next();
    }

    // Determine key for rate limiting (user ID, API key, or IP)
    const key = getUserIdentifier(req);

    try {
      const rateLimitRes = await defaultRateLimiter.consume(key, 1);

      // Add rate limit headers
      res.setHeader('X-RateLimit-Limit', config.rateLimit.maxRequests);
      res.setHeader('X-RateLimit-Remaining', rateLimitRes.remainingPoints);
      res.setHeader('X-RateLimit-Reset', new Date(Date.now() + rateLimitRes.msBeforeNext).toISOString());

      next();
    } catch (rateLimiterError: any) {
      // Rate limit exceeded
      if (rateLimiterError.remainingPoints !== undefined) {
        res.setHeader('X-RateLimit-Limit', config.rateLimit.maxRequests);
        res.setHeader('X-RateLimit-Remaining', 0);
        res.setHeader('X-RateLimit-Reset', new Date(Date.now() + rateLimiterError.msBeforeNext).toISOString());
        res.setHeader('Retry-After', Math.ceil(rateLimiterError.msBeforeNext / 1000));

        res.status(429).json({
          error: 'Too Many Requests',
          message: 'Rate limit exceeded. Please try again later.',
          retryAfter: Math.ceil(rateLimiterError.msBeforeNext / 1000),
        });
        return;
      }

      throw rateLimiterError;
    }
  } catch (error) {
    logger.error('Rate limiter error', error);
    // On error, allow the request to proceed
    next();
  }
};

/**
 * Get user identifier for rate limiting
 */
function getUserIdentifier(req: Request): string {
  // Priority: User ID > API Key > IP Address
  if (req.user?.id) {
    return `user:${req.user.id}`;
  }

  if (req.apiKey) {
    return `apikey:${req.apiKey}`;
  }

  // Get IP from various headers
  const ip =
    req.headers['x-forwarded-for'] as string ||
    req.headers['x-real-ip'] as string ||
    req.socket.remoteAddress ||
    'unknown';

  return `ip:${ip}`;
}

/**
 * Custom rate limiter for specific endpoints
 */
export const createRateLimiter = (points: number, durationSec: number) => {
  const customLimiter = redisClient
    ? new RateLimiterRedis({
        storeClient: redisClient,
        keyPrefix: 'custom_rate_limit',
        points,
        duration: durationSec,
      })
    : new RateLimiterMemory({
        points,
        duration: durationSec,
      });

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const key = getUserIdentifier(req);

    try {
      await customLimiter.consume(key, 1);
      next();
    } catch (error) {
      res.status(429).json({
        error: 'Too Many Requests',
        message: 'Rate limit exceeded for this endpoint.',
      });
    }
  };
};
