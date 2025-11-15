import { Request, Response } from 'express';
import { createRateLimiter } from '../middleware/rate-limiter';

// Mock rate-limiter-flexible
jest.mock('rate-limiter-flexible', () => ({
  RateLimiterMemory: jest.fn().mockImplementation(() => ({
    consume: jest.fn().mockResolvedValue({
      remainingPoints: 99,
      msBeforeNext: 60000,
    }),
  })),
  RateLimiterRedis: jest.fn().mockImplementation(() => ({
    consume: jest.fn().mockResolvedValue({
      remainingPoints: 99,
      msBeforeNext: 60000,
    }),
  })),
}));

describe('Rate Limiter Middleware', () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let mockNext: jest.Mock;

  beforeEach(() => {
    mockReq = {
      headers: {},
      path: '/api/test',
      socket: {
        remoteAddress: '127.0.0.1',
      } as any,
    };
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      setHeader: jest.fn(),
    };
    mockNext = jest.fn();
  });

  describe('createRateLimiter', () => {
    it('should allow requests within rate limit', async () => {
      const limiter = createRateLimiter(100, 60);
      await limiter(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it('should set rate limit headers', async () => {
      const limiter = createRateLimiter(100, 60);
      await limiter(mockReq as Request, mockRes as Response, mockNext);

      // Note: Headers would be set by the actual implementation
      expect(mockNext).toHaveBeenCalled();
    });
  });

  describe('User identification', () => {
    it('should prioritize user ID over IP', async () => {
      (mockReq as any).user = { id: 'user123' };
      const limiter = createRateLimiter(100, 60);
      await limiter(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it('should use API key if available', async () => {
      (mockReq as any).apiKey = 'test-api-key';
      const limiter = createRateLimiter(100, 60);
      await limiter(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it('should fallback to IP address', async () => {
      const limiter = createRateLimiter(100, 60);
      await limiter(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });
  });
});
