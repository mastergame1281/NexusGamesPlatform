import Redis from 'ioredis';
import { config } from '../config';
import { logger } from '../utils/logger';
import { GameEvent, TransactionEvent } from '../models/events';

export class RealTimeAnalytics {
  private redis: Redis;

  constructor() {
    this.redis = new Redis(config.redis.url);
  }

  async trackGameEvent(event: GameEvent): Promise<void> {
    const pipeline = this.redis.pipeline();

    // Track by player
    pipeline.hincrby(`player:${event.playerId}:stats`, 'totalBets', 1);
    if (event.betAmount) {
      pipeline.hincrby(`player:${event.playerId}:stats`, 'totalWagered', event.betAmount);
    }
    if (event.winAmount) {
      pipeline.hincrby(`player:${event.playerId}:stats`, 'totalWon', event.winAmount);
    }

    // Track by game
    pipeline.hincrby(`game:${event.gameId}:stats`, 'totalRounds', 1);
    pipeline.hincrby(`game:${event.gameId}:stats`, 'totalPlayers', 0); // Use PFADD for unique count
    pipeline.pfadd(`game:${event.gameId}:unique_players`, event.playerId);

    // Track by partner
    pipeline.hincrby(`partner:${event.partnerId}:stats`, 'totalEvents', 1);

    // Real-time metrics (5-minute window)
    const windowKey = this.getWindowKey(5);
    pipeline.hincrby(`metrics:${windowKey}:game:${event.gameId}`, 'count', 1);
    if (event.betAmount) {
      pipeline.hincrby(`metrics:${windowKey}:game:${event.gameId}`, 'revenue', event.betAmount - (event.winAmount || 0));
    }

    // Set expiry on window keys (7 days)
    pipeline.expire(`metrics:${windowKey}:game:${event.gameId}`, 604800);

    await pipeline.exec();
  }

  async trackTransaction(transaction: TransactionEvent): Promise<void> {
    const pipeline = this.redis.pipeline();

    // Track player transactions
    pipeline.hincrby(`player:${transaction.playerId}:transactions`, transaction.transactionType, 1);
    pipeline.hincrby(`player:${transaction.playerId}:amounts`, transaction.transactionType, transaction.amount);

    // Track partner transactions
    pipeline.hincrby(`partner:${transaction.partnerId}:transactions`, transaction.transactionType, 1);

    // Real-time transaction metrics
    const windowKey = this.getWindowKey(5);
    pipeline.hincrby(`metrics:${windowKey}:transactions`, transaction.transactionType, 1);
    pipeline.hincrby(`metrics:${windowKey}:amounts`, transaction.transactionType, transaction.amount);

    await pipeline.exec();
  }

  async getPlayerStats(playerId: string): Promise<any> {
    const stats = await this.redis.hgetall(`player:${playerId}:stats`);
    const transactions = await this.redis.hgetall(`player:${playerId}:transactions`);

    return {
      stats: this.parseRedisHash(stats),
      transactions: this.parseRedisHash(transactions),
    };
  }

  async getGameStats(gameId: string): Promise<any> {
    const stats = await this.redis.hgetall(`game:${gameId}:stats`);
    const uniquePlayers = await this.redis.pfcount(`game:${gameId}:unique_players`);

    return {
      ...this.parseRedisHash(stats),
      uniquePlayers,
    };
  }

  async getRealtimeMetrics(windowMinutes: number = 5): Promise<any> {
    const windowKey = this.getWindowKey(windowMinutes);
    const pattern = `metrics:${windowKey}:*`;

    const keys = await this.redis.keys(pattern);
    const metrics: any = {};

    for (const key of keys) {
      const data = await this.redis.hgetall(key);
      metrics[key] = this.parseRedisHash(data);
    }

    return metrics;
  }

  async getTopGames(limit: number = 10): Promise<Array<{ gameId: string; rounds: number }>> {
    const pattern = 'game:*:stats';
    const keys = await this.redis.keys(pattern);

    const games = [];

    for (const key of keys) {
      const rounds = await this.redis.hget(key, 'totalRounds');
      const gameId = key.split(':')[1];

      if (rounds) {
        games.push({ gameId, rounds: parseInt(rounds) });
      }
    }

    return games.sort((a, b) => b.rounds - a.rounds).slice(0, limit);
  }

  async incrementCounter(key: string, amount: number = 1): Promise<number> {
    return await this.redis.incrby(key, amount);
  }

  async setMetric(key: string, value: string | number, expirySeconds?: number): Promise<void> {
    if (expirySeconds) {
      await this.redis.setex(key, expirySeconds, value.toString());
    } else {
      await this.redis.set(key, value.toString());
    }
  }

  async getMetric(key: string): Promise<string | null> {
    return await this.redis.get(key);
  }

  async deleteMetrics(pattern: string): Promise<number> {
    const keys = await this.redis.keys(pattern);

    if (keys.length === 0) return 0;

    return await this.redis.del(...keys);
  }

  private getWindowKey(minutes: number): string {
    const now = new Date();
    const windowStart = new Date(now.getTime() - (now.getTime() % (minutes * 60 * 1000)));
    return `${windowStart.getTime()}`;
  }

  private parseRedisHash(hash: Record<string, string>): Record<string, number> {
    const parsed: Record<string, number> = {};

    for (const [key, value] of Object.entries(hash)) {
      parsed[key] = parseInt(value) || 0;
    }

    return parsed;
  }

  async disconnect(): Promise<void> {
    await this.redis.quit();
    logger.info('Redis disconnected');
  }
}

export const analytics = new RealTimeAnalytics();
