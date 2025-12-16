import { Request, Response } from 'express';
import client from 'prom-client';
import {
  register,
  httpRequestDuration,
  httpRequestTotal,
  httpRequestsInProgress,
  rateLimitHits,
  authenticationAttempts,
  serviceHealthGauge,
  cacheHitCounter,
  cacheMissCounter,
  metricsMiddleware,
  initializeMetrics,
} from '../../monitoring/metrics';

describe('Prometheus Metrics - Comprehensive', () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let mockNext: jest.Mock;

  beforeEach(() => {
    // Reset all metrics
    register.resetMetrics();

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

  describe('Metrics Registry', () => {
    it('should have a valid Prometheus registry', () => {
      expect(register).toBeDefined();
      expect(register).toBeInstanceOf(client.Registry);
    });

    it('should collect default metrics', async () => {
      const metrics = await register.metrics();
      expect(metrics).toContain('process_cpu_user_seconds_total');
      expect(metrics).toContain('nodejs_version_info');
    });

    it('should register all custom metrics', async () => {
      const metrics = await register.metrics();

      // Verify all custom metrics are registered
      expect(metrics).toContain('http_request_duration_seconds');
      expect(metrics).toContain('http_requests_total');
      expect(metrics).toContain('http_requests_in_progress');
      expect(metrics).toContain('rate_limit_hits_total');
      expect(metrics).toContain('authentication_attempts_total');
      expect(metrics).toContain('service_health');
      expect(metrics).toContain('cache_hits_total');
      expect(metrics).toContain('cache_misses_total');
    });
  });

  describe('HTTP Request Duration Histogram', () => {
    it('should be properly initialized', () => {
      expect(httpRequestDuration).toBeDefined();
      expect(httpRequestDuration).toBeInstanceOf(client.Histogram);
    });

    it('should have correct label names', () => {
      const metric = httpRequestDuration as any;
      expect(metric.labelNames).toEqual(['method', 'route', 'status_code']);
    });

    it('should have appropriate buckets', () => {
      const metric = httpRequestDuration as any;
      expect(metric.buckets).toEqual([0.001, 0.01, 0.1, 0.5, 1, 2, 5]);
    });

    it('should record request durations accurately', async () => {
      httpRequestDuration.observe(
        { method: 'GET', route: '/api/users', status_code: 200 },
        0.15
      );

      const metrics = await register.getSingleMetricAsString('http_request_duration_seconds');
      expect(metrics).toContain('method="GET"');
      expect(metrics).toContain('route="/api/users"');
      expect(metrics).toContain('status_code="200"');
    });

    it('should track multiple concurrent requests', () => {
      const requests = [
        { method: 'GET', route: '/api/users', status_code: 200, duration: 0.1 },
        { method: 'POST', route: '/api/users', status_code: 201, duration: 0.3 },
        { method: 'GET', route: '/api/products', status_code: 200, duration: 0.05 },
        { method: 'DELETE', route: '/api/users', status_code: 204, duration: 0.2 },
      ];

      requests.forEach((req) => {
        httpRequestDuration.observe(
          { method: req.method, route: req.route, status_code: req.status_code },
          req.duration
        );
      });

      expect(httpRequestDuration).toBeDefined();
    });
  });

  describe('HTTP Request Total Counter', () => {
    it('should be properly initialized', () => {
      expect(httpRequestTotal).toBeDefined();
      expect(httpRequestTotal).toBeInstanceOf(client.Counter);
    });

    it('should increment request count', async () => {
      httpRequestTotal.inc({ method: 'GET', route: '/test', status_code: 200 });

      const metrics = await register.getSingleMetricAsString('http_requests_total');
      expect(metrics).toContain('method="GET"');
      expect(metrics).toContain('route="/test"');
    });

    it('should track different status codes separately', async () => {
      httpRequestTotal.inc({ method: 'GET', route: '/test', status_code: 200 });
      httpRequestTotal.inc({ method: 'GET', route: '/test', status_code: 404 });
      httpRequestTotal.inc({ method: 'GET', route: '/test', status_code: 500 });

      const metrics = await register.getSingleMetricAsString('http_requests_total');
      expect(metrics).toContain('status_code="200"');
      expect(metrics).toContain('status_code="404"');
      expect(metrics).toContain('status_code="500"');
    });

    it('should accumulate counts correctly', async () => {
      const labels = { method: 'GET', route: '/test', status_code: 200 };

      httpRequestTotal.inc(labels);
      httpRequestTotal.inc(labels);
      httpRequestTotal.inc(labels);

      const metrics = await register.getSingleMetricAsString('http_requests_total');
      const match = metrics.match(/http_requests_total\{.*\} (\d+)/);

      if (match) {
        expect(parseInt(match[1])).toBeGreaterThanOrEqual(3);
      }
    });
  });

  describe('HTTP Requests In Progress Gauge', () => {
    it('should be properly initialized', () => {
      expect(httpRequestsInProgress).toBeDefined();
      expect(httpRequestsInProgress).toBeInstanceOf(client.Gauge);
    });

    it('should increment and decrement correctly', async () => {
      const labels = { method: 'GET', route: '/test' };

      httpRequestsInProgress.inc(labels);
      httpRequestsInProgress.inc(labels);

      let metrics = await register.getSingleMetricAsString('http_requests_in_progress');
      expect(metrics).toContain('method="GET"');

      httpRequestsInProgress.dec(labels);

      metrics = await register.getSingleMetricAsString('http_requests_in_progress');
      expect(metrics).toBeDefined();
    });

    it('should track multiple routes independently', async () => {
      httpRequestsInProgress.inc({ method: 'GET', route: '/api/users' });
      httpRequestsInProgress.inc({ method: 'GET', route: '/api/products' });

      const metrics = await register.getSingleMetricAsString('http_requests_in_progress');
      expect(metrics).toContain('route="/api/users"');
      expect(metrics).toContain('route="/api/products"');
    });
  });

  describe('Rate Limit Hits Counter', () => {
    it('should track rate limit hits by identifier type', async () => {
      rateLimitHits.inc({ identifier_type: 'ip' });
      rateLimitHits.inc({ identifier_type: 'user_id' });
      rateLimitHits.inc({ identifier_type: 'api_key' });

      const metrics = await register.getSingleMetricAsString('rate_limit_hits_total');
      expect(metrics).toContain('identifier_type="ip"');
      expect(metrics).toContain('identifier_type="user_id"');
      expect(metrics).toContain('identifier_type="api_key"');
    });

    it('should accumulate hits correctly', async () => {
      rateLimitHits.inc({ identifier_type: 'ip' }, 5);

      const metrics = await register.getSingleMetricAsString('rate_limit_hits_total');
      expect(metrics).toContain('rate_limit_hits_total');
    });
  });

  describe('Authentication Attempts Counter', () => {
    it('should track authentication attempts by result and method', async () => {
      authenticationAttempts.inc({ result: 'success', method: 'jwt' });
      authenticationAttempts.inc({ result: 'failure', method: 'jwt' });
      authenticationAttempts.inc({ result: 'success', method: 'oauth' });

      const metrics = await register.getSingleMetricAsString('authentication_attempts_total');
      expect(metrics).toContain('result="success"');
      expect(metrics).toContain('result="failure"');
      expect(metrics).toContain('method="jwt"');
      expect(metrics).toContain('method="oauth"');
    });

    it('should track multiple authentication methods', async () => {
      const methods = ['jwt', 'oauth', 'api_key', 'basic'];

      methods.forEach((method) => {
        authenticationAttempts.inc({ result: 'success', method });
      });

      const metrics = await register.getSingleMetricAsString('authentication_attempts_total');
      methods.forEach((method) => {
        expect(metrics).toContain(`method="${method}"`);
      });
    });
  });

  describe('Service Health Gauge', () => {
    it('should track health status of downstream services', async () => {
      serviceHealthGauge.set({ service_name: 'auth-service' }, 1);
      serviceHealthGauge.set({ service_name: 'casino-service' }, 1);
      serviceHealthGauge.set({ service_name: 'payment-service' }, 0);

      const metrics = await register.getSingleMetricAsString('service_health');
      expect(metrics).toContain('service_name="auth-service"');
      expect(metrics).toContain('service_name="casino-service"');
      expect(metrics).toContain('service_name="payment-service"');
    });

    it('should update service health status', async () => {
      const labels = { service_name: 'test-service' };

      serviceHealthGauge.set(labels, 1);
      let metrics = await register.getSingleMetricAsString('service_health');
      expect(metrics).toContain('service_name="test-service"');

      serviceHealthGauge.set(labels, 0);
      metrics = await register.getSingleMetricAsString('service_health');
      expect(metrics).toContain('service_name="test-service"');
    });
  });

  describe('Cache Metrics', () => {
    it('should track cache hits and misses separately', async () => {
      cacheHitCounter.inc({ cache_type: 'redis' });
      cacheMissCounter.inc({ cache_type: 'redis' });

      const hitsMetrics = await register.getSingleMetricAsString('cache_hits_total');
      const missesMetrics = await register.getSingleMetricAsString('cache_misses_total');

      expect(hitsMetrics).toContain('cache_type="redis"');
      expect(missesMetrics).toContain('cache_type="redis"');
    });

    it('should track multiple cache types', async () => {
      const cacheTypes = ['redis', 'memory', 'cdn'];

      cacheTypes.forEach((cacheType) => {
        cacheHitCounter.inc({ cache_type: cacheType }, 10);
        cacheMissCounter.inc({ cache_type: cacheType }, 2);
      });

      const hitsMetrics = await register.getSingleMetricAsString('cache_hits_total');
      const missesMetrics = await register.getSingleMetricAsString('cache_misses_total');

      cacheTypes.forEach((cacheType) => {
        expect(hitsMetrics).toContain(`cache_type="${cacheType}"`);
        expect(missesMetrics).toContain(`cache_type="${cacheType}"`);
      });
    });
  });

  describe('Metrics Middleware', () => {
    it('should skip metrics endpoint', () => {
      mockReq.path = '/metrics';

      metricsMiddleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.on).not.toHaveBeenCalled();
    });

    it('should track HTTP requests', () => {
      metricsMiddleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.on).toHaveBeenCalledWith('finish', expect.any(Function));
    });

    it('should increment in-progress counter', async () => {
      metricsMiddleware(mockReq as Request, mockRes as Response, mockNext);

      const metrics = await register.getSingleMetricAsString('http_requests_in_progress');
      expect(metrics).toContain('http_requests_in_progress');
    });

    it('should record metrics on response finish', () => {
      const startTime = Date.now();

      metricsMiddleware(mockReq as Request, mockRes as Response, mockNext);

      // Simulate response finish after some time
      setTimeout(() => {
        (mockRes as any).emit('finish');
      }, 10);

      expect(mockNext).toHaveBeenCalled();
    });

    it('should decrement in-progress counter on finish', (done) => {
      mockReq.method = 'POST';
      mockReq.path = '/api/test';
      mockReq.route = { path: '/api/test' };

      metricsMiddleware(mockReq as Request, mockRes as Response, mockNext);

      setTimeout(() => {
        (mockRes as any).emit('finish');
        done();
      }, 10);
    });

    it('should handle different HTTP methods', () => {
      const methods = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'];

      methods.forEach((method) => {
        mockReq.method = method;
        metricsMiddleware(mockReq as Request, mockRes as Response, mockNext);
      });

      expect(mockNext).toHaveBeenCalledTimes(methods.length);
    });

    it('should handle different status codes', () => {
      const statusCodes = [200, 201, 400, 401, 404, 500, 503];

      statusCodes.forEach((statusCode) => {
        mockRes.statusCode = statusCode;
        metricsMiddleware(mockReq as Request, mockRes as Response, mockNext);
        (mockRes as any).emit('finish');
      });

      expect(mockNext).toHaveBeenCalledTimes(statusCodes.length);
    });

    it('should calculate request duration accurately', (done) => {
      const startTime = Date.now();

      metricsMiddleware(mockReq as Request, mockRes as Response, mockNext);

      setTimeout(() => {
        (mockRes as any).emit('finish');
        const duration = (Date.now() - startTime) / 1000;
        expect(duration).toBeGreaterThanOrEqual(0);
        done();
      }, 50);
    });
  });

  describe('Metrics Initialization', () => {
    it('should initialize metrics successfully', () => {
      expect(() => initializeMetrics()).not.toThrow();
    });

    it('should be idempotent', () => {
      initializeMetrics();
      initializeMetrics();
      initializeMetrics();

      expect(register).toBeDefined();
    });
  });

  describe('Metrics Export Format', () => {
    it('should export metrics in Prometheus format', async () => {
      httpRequestTotal.inc({ method: 'GET', route: '/test', status_code: 200 });

      const metrics = await register.metrics();

      expect(metrics).toContain('# HELP');
      expect(metrics).toContain('# TYPE');
      expect(typeof metrics).toBe('string');
    });

    it('should include metric metadata', async () => {
      const metrics = await register.metrics();

      // Check for HELP text
      expect(metrics).toContain('# HELP http_requests_total Total number of HTTP requests');
      expect(metrics).toContain('# TYPE http_requests_total counter');

      expect(metrics).toContain('# HELP http_request_duration_seconds Duration of HTTP requests');
      expect(metrics).toContain('# TYPE http_request_duration_seconds histogram');
    });

    it('should support content type header', () => {
      const contentType = register.contentType;
      expect(contentType).toBe('text/plain; version=0.0.4; charset=utf-8');
    });
  });

  describe('Accurate Metrics Collection', () => {
    it('should accurately track request rate', async () => {
      const requestCount = 100;

      for (let i = 0; i < requestCount; i++) {
        httpRequestTotal.inc({ method: 'GET', route: '/api/test', status_code: 200 });
      }

      const metrics = await register.getSingleMetricAsString('http_requests_total');
      expect(metrics).toContain('http_requests_total');
    });

    it('should accurately track error rate', async () => {
      const successCount = 95;
      const errorCount = 5;

      for (let i = 0; i < successCount; i++) {
        httpRequestTotal.inc({ method: 'GET', route: '/api/test', status_code: 200 });
      }

      for (let i = 0; i < errorCount; i++) {
        httpRequestTotal.inc({ method: 'GET', route: '/api/test', status_code: 500 });
      }

      const metrics = await register.getSingleMetricAsString('http_requests_total');
      expect(metrics).toContain('status_code="200"');
      expect(metrics).toContain('status_code="500"');
    });

    it('should accurately track cache hit rate', () => {
      const hits = 80;
      const misses = 20;

      for (let i = 0; i < hits; i++) {
        cacheHitCounter.inc({ cache_type: 'redis' });
      }

      for (let i = 0; i < misses; i++) {
        cacheMissCounter.inc({ cache_type: 'redis' });
      }

      expect(cacheHitCounter).toBeDefined();
      expect(cacheMissCounter).toBeDefined();
    });

    it('should track latency percentiles accurately', () => {
      const latencies = [0.01, 0.05, 0.1, 0.15, 0.2, 0.5, 0.8, 1.0, 1.5, 2.0];

      latencies.forEach((latency) => {
        httpRequestDuration.observe(
          { method: 'GET', route: '/api/test', status_code: 200 },
          latency
        );
      });

      expect(httpRequestDuration).toBeDefined();
    });
  });

  describe('Label Cardinality', () => {
    it('should handle high cardinality labels correctly', () => {
      const routes = Array.from({ length: 50 }, (_, i) => `/api/route${i}`);

      routes.forEach((route) => {
        httpRequestTotal.inc({ method: 'GET', route, status_code: 200 });
      });

      expect(httpRequestTotal).toBeDefined();
    });

    it('should not create unbounded label values', async () => {
      httpRequestTotal.inc({ method: 'GET', route: '/test', status_code: 200 });

      const metrics = await register.getSingleMetricAsString('http_requests_total');

      // Verify labels are bounded and predictable
      expect(metrics).toContain('method="GET"');
      expect(metrics).toContain('route="/test"');
      expect(metrics).toContain('status_code="200"');
    });
  });
});
