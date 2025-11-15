import { Request, Response } from 'express';
import { CacheMiddleware, CacheInvalidator } from '../../middleware/cache';
import { RedisClient } from '../../services/redis';

jest.mock('../../services/redis');

describe('CacheMiddleware', () => {
  let mockRedisClient: jest.Mocked<RedisClient>;
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let mockNext: jest.Mock;

  beforeEach(() => {
    mockRedisClient = {
      get: jest.fn(),
      set: jest.fn(),
      del: jest.fn(),
      exists: jest.fn(),
      ttl: jest.fn(),
      connect: jest.fn(),
      disconnect: jest.fn(),
      isHealthy: jest.fn(),
      getClient: jest.fn(),
    } as any;

    mockReq = {
      method: 'GET',
      path: '/test',
      query: {},
      headers: {},
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      send: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      setHeader: jest.fn(),
      getHeader: jest.fn(),
      getHeaderNames: jest.fn().mockReturnValue([]),
    };

    mockNext = jest.fn();
  });

  describe('Cache Hit', () => {
    it('should return cached response on cache hit', async () => {
      const cachedData = JSON.stringify({
        statusCode: 200,
        headers: { 'content-type': 'application/json' },
        body: { message: 'cached' },
        cachedAt: new Date().toISOString(),
      });

      mockRedisClient.get.mockResolvedValue(cachedData);

      const cache = new CacheMiddleware(mockRedisClient, { ttl: 60 });
      const middleware = cache.middleware();

      await middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockRes.setHeader).toHaveBeenCalledWith('X-Cache', 'HIT');
      expect(mockRedisClient.get).toHaveBeenCalled();
    });
  });

  describe('Cache Miss', () => {
    it('should call next() on cache miss', async () => {
      mockRedisClient.get.mockResolvedValue(null);

      const cache = new CacheMiddleware(mockRedisClient, { ttl: 60 });
      const middleware = cache.middleware();

      await middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockRes.setHeader).toHaveBeenCalledWith('X-Cache', 'MISS');
      expect(mockNext).toHaveBeenCalled();
    });
  });

  describe('Method Filtering', () => {
    it('should skip caching for POST requests', async () => {
      mockReq.method = 'POST';

      const cache = new CacheMiddleware(mockRedisClient, { ttl: 60 });
      const middleware = cache.middleware();

      await middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockRedisClient.get).not.toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalled();
    });

    it('should cache GET requests', async () => {
      mockReq.method = 'GET';
      mockRedisClient.get.mockResolvedValue(null);

      const cache = new CacheMiddleware(mockRedisClient, { ttl: 60 });
      const middleware = cache.middleware();

      await middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockRedisClient.get).toHaveBeenCalled();
    });
  });
});

describe('CacheInvalidator', () => {
  let mockRedisClient: jest.Mocked<RedisClient>;
  let invalidator: CacheInvalidator;

  beforeEach(() => {
    const mockClient = {
      keys: jest.fn(),
      del: jest.fn(),
      flushdb: jest.fn(),
    };

    mockRedisClient = {
      getClient: jest.fn().mockReturnValue(mockClient),
    } as any;

    invalidator = new CacheInvalidator(mockRedisClient);
  });

  describe('invalidateByPattern', () => {
    it('should invalidate cache entries matching pattern', async () => {
      const mockClient = mockRedisClient.getClient();
      (mockClient.keys as jest.Mock).mockResolvedValue(['key1', 'key2']);
      (mockClient.del as jest.Mock).mockResolvedValue(2);

      const count = await invalidator.invalidateByPattern('cache:*');

      expect(count).toBe(2);
      expect(mockClient.keys).toHaveBeenCalledWith('cache:*');
      expect(mockClient.del).toHaveBeenCalledWith('key1', 'key2');
    });

    it('should return 0 when no keys match', async () => {
      const mockClient = mockRedisClient.getClient();
      (mockClient.keys as jest.Mock).mockResolvedValue([]);

      const count = await invalidator.invalidateByPattern('nonexistent:*');

      expect(count).toBe(0);
      expect(mockClient.del).not.toHaveBeenCalled();
    });
  });

  describe('invalidateAll', () => {
    it('should flush entire cache', async () => {
      const mockClient = mockRedisClient.getClient();
      (mockClient.flushdb as jest.Mock).mockResolvedValue('OK');

      await invalidator.invalidateAll();

      expect(mockClient.flushdb).toHaveBeenCalled();
    });
  });

  describe('invalidateService', () => {
    it('should invalidate cache for specific service', async () => {
      const mockClient = mockRedisClient.getClient();
      (mockClient.keys as jest.Mock).mockResolvedValue(['cache:analytics:1']);
      (mockClient.del as jest.Mock).mockResolvedValue(1);

      const count = await invalidator.invalidateService('analytics');

      expect(mockClient.keys).toHaveBeenCalled();
      expect(count).toBeGreaterThanOrEqual(0);
    });
  });
});
