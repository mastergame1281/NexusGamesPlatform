import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

export interface GameSessionData {
  sessionId: string;
  playerId: string;
  memberAccount: string;
  authToken: string;
  gameId: string;
  currency: string;
  tenantId?: string;
  createdAt: number;
  expiresAt: number;
}

@Injectable()
export class SessionStoreService {
  private readonly logger = new Logger(SessionStoreService.name);
  private redis: Redis;
  private readonly SESSION_PREFIX = 'game-session:';
  private readonly MEMBER_PREFIX = 'member-session:';
  private readonly DEFAULT_TTL = 3600; // 1 hour

  constructor(private configService: ConfigService) {
    // Support both REDIS_URL and REDIS_HOST/REDIS_PORT
    const redisUrl = this.configService.get('REDIS_URL');

    if (redisUrl) {
      // Parse redis://host:port format
      this.redis = new Redis(redisUrl, {
        retryStrategy: (times) => {
          const delay = Math.min(times * 50, 2000);
          return delay;
        },
      });
      this.logger.log(`Connecting to Redis via URL: ${redisUrl}`);
    } else {
      const redisHost = this.configService.get('REDIS_HOST', 'redis.gateway.svc.cluster.local');
      const redisPort = this.configService.get('REDIS_PORT', 6379);
      const redisPassword = this.configService.get('REDIS_PASSWORD');

      this.redis = new Redis({
        host: redisHost,
        port: redisPort,
        password: redisPassword,
        retryStrategy: (times) => {
          const delay = Math.min(times * 50, 2000);
          return delay;
        },
      });
      this.logger.log(`Connecting to Redis at ${redisHost}:${redisPort}`);
    }

    this.redis.on('connect', () => {
      this.logger.log(`Redis connection established`);
    });

    this.redis.on('error', (err) => {
      this.logger.error(`Redis error: ${err.message}`);
    });
  }

  /**
   * Store game session with JWT
   */
  async storeSession(data: Omit<GameSessionData, 'createdAt' | 'expiresAt'>): Promise<void> {
    const now = Date.now();
    const sessionData: GameSessionData = {
      ...data,
      createdAt: now,
      expiresAt: now + this.DEFAULT_TTL * 1000,
    };

    try {
      // Store by sessionId
      await this.redis.setex(
        `${this.SESSION_PREFIX}${data.sessionId}`,
        this.DEFAULT_TTL,
        JSON.stringify(sessionData)
      );

      // Store reverse mapping: memberAccount -> sessionId
      await this.redis.setex(
        `${this.MEMBER_PREFIX}${data.memberAccount}`,
        this.DEFAULT_TTL,
        data.sessionId
      );

      this.logger.debug(
        `Stored session ${data.sessionId} for player ${data.playerId} (member: ${data.memberAccount})`
      );
    } catch (error) {
      this.logger.error(`Failed to store session: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get session by sessionId
   */
  async getSession(sessionId: string): Promise<GameSessionData | null> {
    try {
      const data = await this.redis.get(`${this.SESSION_PREFIX}${sessionId}`);
      if (!data) {
        this.logger.debug(`Session not found: ${sessionId}`);
        return null;
      }
      return JSON.parse(data);
    } catch (error) {
      this.logger.error(`Failed to get session ${sessionId}: ${error.message}`);
      return null;
    }
  }

  /**
   * Get session by memberAccount (for GSC callbacks)
   */
  async getSessionByMemberAccount(memberAccount: string): Promise<GameSessionData | null> {
    try {
      // Get sessionId from reverse mapping
      const sessionId = await this.redis.get(`${this.MEMBER_PREFIX}${memberAccount}`);
      if (!sessionId) {
        this.logger.debug(`No session found for member: ${memberAccount}`);
        return null;
      }

      // Get full session data
      return this.getSession(sessionId);
    } catch (error) {
      this.logger.error(`Failed to get session by member ${memberAccount}: ${error.message}`);
      return null;
    }
  }

  /**
   * Delete session
   */
  async deleteSession(sessionId: string, memberAccount?: string): Promise<void> {
    try {
      await this.redis.del(`${this.SESSION_PREFIX}${sessionId}`);
      if (memberAccount) {
        await this.redis.del(`${this.MEMBER_PREFIX}${memberAccount}`);
      }
      this.logger.debug(`Deleted session ${sessionId}`);
    } catch (error) {
      this.logger.error(`Failed to delete session ${sessionId}: ${error.message}`);
    }
  }

  /**
   * Extend session TTL
   */
  async extendSession(sessionId: string, memberAccount: string): Promise<void> {
    try {
      await this.redis.expire(`${this.SESSION_PREFIX}${sessionId}`, this.DEFAULT_TTL);
      await this.redis.expire(`${this.MEMBER_PREFIX}${memberAccount}`, this.DEFAULT_TTL);
      this.logger.debug(`Extended session ${sessionId}`);
    } catch (error) {
      this.logger.error(`Failed to extend session ${sessionId}: ${error.message}`);
    }
  }

  /**
   * Health check
   */
  async isHealthy(): Promise<boolean> {
    try {
      await this.redis.ping();
      return true;
    } catch (error) {
      this.logger.error(`Redis health check failed: ${error.message}`);
      return false;
    }
  }

  /**
   * Cleanup on shutdown
   */
  async onModuleDestroy() {
    await this.redis.quit();
  }
}
