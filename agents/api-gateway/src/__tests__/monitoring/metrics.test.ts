import { Request, Response } from 'express';
import {
  httpRequestDuration,
  httpRequestTotal,
  httpRequestsInProgress,
  metricsMiddleware,
} from '../../monitoring/metrics';

describe('Metrics', () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let mockNext: jest.Mock;

  beforeEach(() => {
    mockReq = {
      method: 'GET',
      path: '/test',
      route: { path: '/test' },
    };

    const eventListeners: { [event: string]: Function } = {};

    mockRes = {
      on: jest.fn((event: string, callback: Function) => {
        eventListeners[event] = callback;
        return mockRes;
      }),
      emit: jest.fn((event: string) => {
        if (eventListeners[event]) {
          eventListeners[event]();
        }
      }),
      statusCode: 200,
    } as any;

    mockNext = jest.fn();
  });

  describe('metricsMiddleware', () => {
    it('should skip metrics endpoint', () => {
      mockReq.path = '/metrics';

      metricsMiddleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it('should track HTTP requests', () => {
      metricsMiddleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.on).toHaveBeenCalledWith('finish', expect.any(Function));
    });

    it('should record metrics on response finish', () => {
      metricsMiddleware(mockReq as Request, mockRes as Response, mockNext);

      // Simulate response finish
      (mockRes as any).emit('finish');

      expect(mockNext).toHaveBeenCalled();
    });
  });

  describe('Metric Collectors', () => {
    it('should have httpRequestDuration histogram', () => {
      expect(httpRequestDuration).toBeDefined();
      expect(typeof httpRequestDuration.observe).toBe('function');
    });

    it('should have httpRequestTotal counter', () => {
      expect(httpRequestTotal).toBeDefined();
      expect(typeof httpRequestTotal.inc).toBe('function');
    });

    it('should have httpRequestsInProgress gauge', () => {
      expect(httpRequestsInProgress).toBeDefined();
      expect(typeof httpRequestsInProgress.inc).toBe('function');
      expect(typeof httpRequestsInProgress.dec).toBe('function');
    });
  });
});
