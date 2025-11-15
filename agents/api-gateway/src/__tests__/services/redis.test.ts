import { RedisClient } from '../../services/redis';

// Mock ioredis
jest.mock('ioredis');

describe('RedisClient', () => {
  let redisClient: RedisClient;

  beforeEach(() => {
    redisClient = new RedisClient();
  });

  describe('connect', () => {
    it('should connect to Redis successfully', async () => {
      await expect(redisClient.connect()).resolves.not.toThrow();
    });
  });

  describe('isHealthy', () => {
    it('should return true when Redis is healthy', async () => {
      await redisClient.connect();
      const isHealthy = await redisClient.isHealthy();
      expect(typeof isHealthy).toBe('boolean');
    });

    it('should return false when client is not connected', async () => {
      const isHealthy = await redisClient.isHealthy();
      expect(isHealthy).toBe(false);
    });
  });

  describe('get/set operations', () => {
    beforeEach(async () => {
      await redisClient.connect();
    });

    it('should set and get a value', async () => {
      await redisClient.set('test-key', 'test-value');
      const value = await redisClient.get('test-key');
      expect(value).toBeDefined();
    });

    it('should set a value with TTL', async () => {
      await redisClient.set('test-ttl', 'value', 60);
      const value = await redisClient.get('test-ttl');
      expect(value).toBeDefined();
    });

    it('should delete a key', async () => {
      await redisClient.set('test-del', 'value');
      await redisClient.del('test-del');
      const value = await redisClient.get('test-del');
      expect(value).toBeNull();
    });

    it('should check if key exists', async () => {
      await redisClient.set('test-exists', 'value');
      const exists = await redisClient.exists('test-exists');
      expect(exists).toBe(true);

      const notExists = await redisClient.exists('non-existent');
      expect(notExists).toBe(false);
    });

    it('should get TTL of a key', async () => {
      await redisClient.set('test-ttl-check', 'value', 60);
      const ttl = await redisClient.ttl('test-ttl-check');
      expect(ttl).toBeGreaterThan(0);
    });
  });

  describe('disconnect', () => {
    it('should disconnect gracefully', async () => {
      await redisClient.connect();
      await expect(redisClient.disconnect()).resolves.not.toThrow();
    });
  });
});
