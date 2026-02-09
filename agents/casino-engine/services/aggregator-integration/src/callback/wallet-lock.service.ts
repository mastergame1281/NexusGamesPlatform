import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

@Injectable()
export class WalletLockService {
  private readonly logger = new Logger(WalletLockService.name);
  private redis: Redis;
  private readonly LOCK_PREFIX = 'wallet:lock:';
  private readonly LOCK_TTL = 30; // seconds

  constructor(private configService: ConfigService) {
    const redisUrl = this.configService.get('REDIS_URL');

    if (redisUrl) {
      this.redis = new Redis(redisUrl, {
        retryStrategy: (times) => Math.min(times * 50, 2000),
      });
    } else {
      const redisHost = this.configService.get('REDIS_HOST', 'redis.gateway.svc.cluster.local');
      const redisPort = this.configService.get('REDIS_PORT', 6379);
      const redisPassword = this.configService.get('REDIS_PASSWORD');

      this.redis = new Redis({
        host: redisHost,
        port: redisPort,
        password: redisPassword,
        retryStrategy: (times) => Math.min(times * 50, 2000),
      });
    }

    this.redis.on('error', (err) => {
      this.logger.error(`Redis error: ${err.message}`);
    });
  }

  private readonly MAX_RETRIES = 5;
  private readonly RETRY_DELAY_MS = 80;

  /**
   * Acquire a distributed lock for a player's wallet operations.
   * Retries with backoff to handle concurrent dual-panel bets (e.g. Aviator).
   * Returns the lock value (used for safe release) or null if lock could not be acquired.
   */
  async acquire(playerId: string): Promise<string | null> {
    const key = `${this.LOCK_PREFIX}${playerId}`;
    const value = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    for (let attempt = 0; attempt <= this.MAX_RETRIES; attempt++) {
      const result = await this.redis.set(key, value, 'EX', this.LOCK_TTL, 'NX');
      if (result === 'OK') {
        if (attempt > 0) {
          this.logger.debug(`Lock acquired for player ${playerId} after ${attempt} retries`);
        } else {
          this.logger.debug(`Lock acquired for player ${playerId}`);
        }
        return value;
      }

      if (attempt < this.MAX_RETRIES) {
        const delay = this.RETRY_DELAY_MS * (attempt + 1);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }

    this.logger.warn(`Failed to acquire lock for player ${playerId} after ${this.MAX_RETRIES} retries`);
    return null;
  }

  /**
   * Release a distributed lock. Only releases if the value matches (safe release).
   */
  async release(playerId: string, lockValue: string): Promise<void> {
    const key = `${this.LOCK_PREFIX}${playerId}`;

    // Use Lua script for atomic check-and-delete
    const script = `
      if redis.call("get", KEYS[1]) == ARGV[1] then
        return redis.call("del", KEYS[1])
      else
        return 0
      end
    `;

    try {
      await this.redis.eval(script, 1, key, lockValue);
      this.logger.debug(`Lock released for player ${playerId}`);
    } catch (error) {
      this.logger.error(`Failed to release lock for player ${playerId}: ${error.message}`);
    }
  }

  async onModuleDestroy() {
    await this.redis.quit();
  }
}
