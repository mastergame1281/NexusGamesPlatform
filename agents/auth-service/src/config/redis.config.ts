import { ConfigService } from '@nestjs/config';
import { RedisOptions } from 'ioredis';

export const redisConfig = (config: ConfigService): RedisOptions => {
  const redisUrl = config.get<string>('REDIS_URL', 'redis://localhost:6379');
  const url = new URL(redisUrl);

  return {
    host: url.hostname,
    port: parseInt(url.port || '6379', 10),
    password: url.password || undefined,
    db: 0,
    keyPrefix: config.get<string>('REDIS_SESSION_PREFIX', 'auth:'),
    retryStrategy: (times: number) => {
      const delay = Math.min(times * 50, 2000);
      return delay;
    },
  };
};
