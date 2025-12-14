import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

/**
 * Token Blacklist Service - PCI DSS 10.2.4, ISO 27001 A.9.2
 *
 * Manages JWT token revocation and blacklisting
 * Implements session termination and token invalidation
 */
@Injectable()
export class TokenBlacklistService {
  private readonly logger = new Logger(TokenBlacklistService.name);
  private readonly redis: Redis;
  private readonly keyPrefix = 'token:blacklist:';
  private readonly sessionPrefix = 'session:active:';

  constructor(private readonly configService: ConfigService) {
    this.redis = new Redis({
      host: this.configService.get<string>('REDIS_HOST', 'localhost'),
      port: this.configService.get<number>('REDIS_PORT', 6379),
      password: this.configService.get<string>('REDIS_PASSWORD'),
      db: this.configService.get<number>('REDIS_DB', 0),
      retryStrategy: (times) => {
        const delay = Math.min(times * 50, 2000);
        return delay;
      },
    });

    this.redis.on('error', (error) => {
      this.logger.error('Redis connection error', error.stack);
    });

    this.redis.on('connect', () => {
      this.logger.log('Connected to Redis for token blacklist');
    });
  }

  /**
   * Add token to blacklist
   * PCI DSS 10.2.4: User logout and session termination
   *
   * @param tokenId - JWT token ID (jti claim)
   * @param expiresIn - TTL in seconds
   * @param reason - Reason for blacklisting
   */
  async blacklistToken(
    tokenId: string,
    expiresIn: number,
    reason: string = 'User logout',
  ): Promise<void> {
    try {
      const key = `${this.keyPrefix}${tokenId}`;
      const data = JSON.stringify({
        tokenId,
        blacklistedAt: new Date().toISOString(),
        reason,
      });

      await this.redis.setex(key, expiresIn, data);

      this.logger.log(`Token ${tokenId} blacklisted: ${reason}`);
    } catch (error) {
      this.logger.error('Failed to blacklist token', error.stack);
      throw new Error('Token blacklisting failed');
    }
  }

  /**
   * Check if token is blacklisted
   * ISO 27001 A.9.2: User access management
   *
   * @param tokenId - JWT token ID to check
   * @returns True if token is blacklisted
   */
  async isTokenBlacklisted(tokenId: string): Promise<boolean> {
    try {
      const key = `${this.keyPrefix}${tokenId}`;
      const exists = await this.redis.exists(key);

      return exists === 1;
    } catch (error) {
      this.logger.error('Failed to check token blacklist', error.stack);
      // Fail secure: assume blacklisted if Redis unavailable
      return true;
    }
  }

  /**
   * Blacklist all tokens for a user
   * PCI DSS 8.1.8: Terminate session after inactivity
   *
   * @param userId - User ID
   * @param reason - Reason for revocation
   */
  async blacklistUserTokens(userId: string, reason: string): Promise<void> {
    try {
      const pattern = `${this.sessionPrefix}${userId}:*`;
      const keys = await this.redis.keys(pattern);

      if (keys.length === 0) {
        this.logger.debug(`No active sessions found for user ${userId}`);
        return;
      }

      const pipeline = this.redis.pipeline();

      for (const key of keys) {
        const sessionData = await this.redis.get(key);
        if (sessionData) {
          const session = JSON.parse(sessionData);
          const tokenId = session.tokenId;

          if (tokenId) {
            const ttl = await this.redis.ttl(key);
            if (ttl > 0) {
              const blacklistKey = `${this.keyPrefix}${tokenId}`;
              pipeline.setex(
                blacklistKey,
                ttl,
                JSON.stringify({
                  tokenId,
                  userId,
                  blacklistedAt: new Date().toISOString(),
                  reason,
                }),
              );
            }
          }
        }

        // Delete active session
        pipeline.del(key);
      }

      await pipeline.exec();

      this.logger.warn(
        `All tokens blacklisted for user ${userId}: ${reason}`,
      );
    } catch (error) {
      this.logger.error('Failed to blacklist user tokens', error.stack);
      throw new Error('User token revocation failed');
    }
  }

  /**
   * Register active session
   * ISO 27001 A.9.1: Access control policy
   *
   * @param userId - User ID
   * @param sessionId - Session ID
   * @param tokenId - JWT token ID
   * @param expiresIn - Session TTL in seconds
   * @param metadata - Additional session metadata
   */
  async registerSession(
    userId: string,
    sessionId: string,
    tokenId: string,
    expiresIn: number,
    metadata?: any,
  ): Promise<void> {
    try {
      const key = `${this.sessionPrefix}${userId}:${sessionId}`;
      const data = JSON.stringify({
        userId,
        sessionId,
        tokenId,
        createdAt: new Date().toISOString(),
        ...metadata,
      });

      await this.redis.setex(key, expiresIn, data);

      this.logger.debug(`Session registered for user ${userId}`);
    } catch (error) {
      this.logger.error('Failed to register session', error.stack);
      throw new Error('Session registration failed');
    }
  }

  /**
   * Remove session
   * PCI DSS 8.1.8: Session timeout
   *
   * @param userId - User ID
   * @param sessionId - Session ID
   */
  async removeSession(userId: string, sessionId: string): Promise<void> {
    try {
      const key = `${this.sessionPrefix}${userId}:${sessionId}`;
      const sessionData = await this.redis.get(key);

      if (sessionData) {
        const session = JSON.parse(sessionData);
        const tokenId = session.tokenId;

        // Blacklist the token
        if (tokenId) {
          const ttl = await this.redis.ttl(key);
          if (ttl > 0) {
            await this.blacklistToken(tokenId, ttl, 'Session terminated');
          }
        }

        // Delete session
        await this.redis.del(key);

        this.logger.debug(`Session removed for user ${userId}`);
      }
    } catch (error) {
      this.logger.error('Failed to remove session', error.stack);
      throw new Error('Session removal failed');
    }
  }

  /**
   * Get active sessions for user
   * ISO 27001 A.12.4: Logging and monitoring
   *
   * @param userId - User ID
   * @returns Array of active sessions
   */
  async getActiveSessions(userId: string): Promise<any[]> {
    try {
      const pattern = `${this.sessionPrefix}${userId}:*`;
      const keys = await this.redis.keys(pattern);

      const sessions = [];
      for (const key of keys) {
        const data = await this.redis.get(key);
        if (data) {
          sessions.push(JSON.parse(data));
        }
      }

      return sessions;
    } catch (error) {
      this.logger.error('Failed to get active sessions', error.stack);
      return [];
    }
  }

  /**
   * Clean up expired blacklist entries
   * ISO 27001 A.12.3: Information backup
   *
   * Note: Redis automatically handles TTL expiration
   * This method is for manual cleanup if needed
   */
  async cleanupExpired(): Promise<number> {
    try {
      const pattern = `${this.keyPrefix}*`;
      const keys = await this.redis.keys(pattern);

      let cleaned = 0;
      for (const key of keys) {
        const ttl = await this.redis.ttl(key);
        if (ttl === -2 || ttl === -1) {
          // -2: expired, -1: no expiry set
          await this.redis.del(key);
          cleaned++;
        }
      }

      this.logger.log(`Cleaned up ${cleaned} expired blacklist entries`);
      return cleaned;
    } catch (error) {
      this.logger.error('Failed to cleanup expired entries', error.stack);
      return 0;
    }
  }

  /**
   * Get blacklist statistics
   * PCI DSS Requirement 10: Track and monitor access
   *
   * @returns Statistics object
   */
  async getStatistics(): Promise<{
    blacklistedTokens: number;
    activeSessions: number;
  }> {
    try {
      const blacklistPattern = `${this.keyPrefix}*`;
      const sessionPattern = `${this.sessionPrefix}*`;

      const [blacklistedTokens, activeSessions] = await Promise.all([
        this.redis.keys(blacklistPattern).then((keys) => keys.length),
        this.redis.keys(sessionPattern).then((keys) => keys.length),
      ]);

      return {
        blacklistedTokens,
        activeSessions,
      };
    } catch (error) {
      this.logger.error('Failed to get statistics', error.stack);
      return {
        blacklistedTokens: 0,
        activeSessions: 0,
      };
    }
  }

  /**
   * Cleanup on module destroy
   */
  async onModuleDestroy(): Promise<void> {
    await this.redis.quit();
    this.logger.log('Redis connection closed');
  }
}
