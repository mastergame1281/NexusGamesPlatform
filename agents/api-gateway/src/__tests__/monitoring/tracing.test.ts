import {
  initializeTracing,
  getTracer,
  createSpan,
  extractSpanContext,
  injectSpanContext,
  closeTracer,
} from '../../monitoring/tracing';
import opentracing from 'opentracing';
import { JaegerTracer } from 'jaeger-client';

// Mock dependencies
jest.mock('jaeger-client');
jest.mock('../../config', () => ({
  config: {
    env: 'test',
    monitoring: {
      jaeger: {
        serviceName: 'test-service',
        agentHost: 'localhost',
        agentPort: 6831,
      },
    },
  },
}));
jest.mock('../../utils/logger', () => ({
  logger: {
    info: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

describe('Jaeger Distributed Tracing', () => {
  let mockTracer: any;
  let mockSpan: any;

  beforeEach(() => {
    jest.clearAllMocks();

    // Create mock span
    mockSpan = {
      context: jest.fn().mockReturnValue({
        toSpanId: jest.fn().mockReturnValue('test-span-id'),
        toTraceId: jest.fn().mockReturnValue('test-trace-id'),
      }),
      setTag: jest.fn().mockReturnThis(),
      log: jest.fn().mockReturnThis(),
      finish: jest.fn(),
      setBaggageItem: jest.fn(),
      getBaggageItem: jest.fn(),
    };

    // Create mock tracer
    mockTracer = {
      startSpan: jest.fn().mockReturnValue(mockSpan),
      inject: jest.fn(),
      extract: jest.fn().mockReturnValue(mockSpan.context()),
      close: jest.fn((callback) => callback()),
    };

    // Mock initTracer to return our mock tracer
    (require('jaeger-client').initTracer as jest.Mock).mockReturnValue(mockTracer);
  });

  describe('initializeTracing', () => {
    it('should initialize Jaeger tracer with correct configuration', () => {
      initializeTracing();

      const { initTracer } = require('jaeger-client');
      expect(initTracer).toHaveBeenCalledWith(
        expect.objectContaining({
          serviceName: 'test-service',
          sampler: expect.objectContaining({
            type: 'const',
            param: 1,
          }),
          reporter: expect.objectContaining({
            agentHost: 'localhost',
            agentPort: 6831,
          }),
        }),
        expect.any(Object)
      );
    });

    it('should set global tracer', () => {
      const initGlobalTracerSpy = jest.spyOn(opentracing, 'initGlobalTracer');

      initializeTracing();

      expect(initGlobalTracerSpy).toHaveBeenCalledWith(mockTracer);
    });

    it('should log initialization info', () => {
      const { logger } = require('../../utils/logger');

      initializeTracing();

      expect(logger.info).toHaveBeenCalledWith(
        'Distributed tracing initialized',
        expect.objectContaining({
          serviceName: 'test-service',
          agentHost: 'localhost',
          agentPort: 6831,
        })
      );
    });
  });

  describe('getTracer', () => {
    it('should return initialized tracer', () => {
      initializeTracing();
      const tracer = getTracer();

      expect(tracer).toBeDefined();
      expect(tracer).toBe(mockTracer);
    });

    it('should throw error if tracer not initialized', () => {
      // Reset module to clear initialized tracer
      jest.resetModules();
      const { getTracer: getUninitializedTracer } = require('../../monitoring/tracing');

      expect(() => getUninitializedTracer()).toThrow(
        'Tracer not initialized. Call initializeTracing() first.'
      );
    });
  });

  describe('createSpan', () => {
    beforeEach(() => {
      initializeTracing();
    });

    it('should create a root span without parent', () => {
      const span = createSpan('test-operation');

      expect(mockTracer.startSpan).toHaveBeenCalledWith('test-operation', {});
      expect(span).toBe(mockSpan);
    });

    it('should create a child span with parent', () => {
      const parentSpan = mockSpan;
      const childSpan = createSpan('child-operation', parentSpan);

      expect(mockTracer.startSpan).toHaveBeenCalledWith('child-operation', {
        childOf: parentSpan,
      });
      expect(childSpan).toBe(mockSpan);
    });

    it('should support operation naming', () => {
      createSpan('database-query');
      expect(mockTracer.startSpan).toHaveBeenCalledWith('database-query', expect.any(Object));

      createSpan('http-request');
      expect(mockTracer.startSpan).toHaveBeenCalledWith('http-request', expect.any(Object));
    });
  });

  describe('extractSpanContext', () => {
    beforeEach(() => {
      initializeTracing();
    });

    it('should extract span context from HTTP headers', () => {
      const headers = {
        'uber-trace-id': 'test-trace-id:test-span-id:0:1',
        'x-request-id': 'test-request-id',
      };

      const context = extractSpanContext(headers);

      expect(mockTracer.extract).toHaveBeenCalledWith(
        opentracing.FORMAT_HTTP_HEADERS,
        headers
      );
      expect(context).toBeDefined();
    });

    it('should return null if extraction fails', () => {
      mockTracer.extract.mockImplementationOnce(() => {
        throw new Error('Invalid headers');
      });

      const context = extractSpanContext({});

      expect(context).toBeNull();
    });

    it('should log warning on extraction failure', () => {
      const { logger } = require('../../utils/logger');
      mockTracer.extract.mockImplementationOnce(() => {
        throw new Error('Invalid headers');
      });

      extractSpanContext({});

      expect(logger.warn).toHaveBeenCalledWith(
        'Failed to extract span context',
        expect.any(Error)
      );
    });

    it('should handle various header formats', () => {
      const testCases = [
        { 'uber-trace-id': '123:456:0:1' },
        { 'x-b3-traceid': 'trace123', 'x-b3-spanid': 'span456' },
        { 'traceparent': '00-trace123-span456-01' },
      ];

      testCases.forEach((headers) => {
        extractSpanContext(headers);
        expect(mockTracer.extract).toHaveBeenCalledWith(
          opentracing.FORMAT_HTTP_HEADERS,
          headers
        );
      });
    });
  });

  describe('injectSpanContext', () => {
    beforeEach(() => {
      initializeTracing();
    });

    it('should inject span context into HTTP headers', () => {
      const span = mockSpan;
      const headers: Record<string, any> = {};

      injectSpanContext(span, headers);

      expect(mockTracer.inject).toHaveBeenCalledWith(
        span,
        opentracing.FORMAT_HTTP_HEADERS,
        headers
      );
    });

    it('should handle injection failures gracefully', () => {
      mockTracer.inject.mockImplementationOnce(() => {
        throw new Error('Injection failed');
      });

      const headers: Record<string, any> = {};
      expect(() => injectSpanContext(mockSpan, headers)).not.toThrow();
    });

    it('should log warning on injection failure', () => {
      const { logger } = require('../../utils/logger');
      mockTracer.inject.mockImplementationOnce(() => {
        throw new Error('Injection failed');
      });

      injectSpanContext(mockSpan, {});

      expect(logger.warn).toHaveBeenCalledWith(
        'Failed to inject span context',
        expect.any(Error)
      );
    });

    it('should preserve existing headers while injecting', () => {
      const headers: Record<string, any> = {
        'content-type': 'application/json',
        'authorization': 'Bearer token',
      };

      injectSpanContext(mockSpan, headers);

      expect(headers['content-type']).toBe('application/json');
      expect(headers['authorization']).toBe('Bearer token');
    });
  });

  describe('closeTracer', () => {
    beforeEach(() => {
      initializeTracing();
    });

    it('should close tracer and flush spans', async () => {
      await closeTracer();

      expect(mockTracer.close).toHaveBeenCalled();
    });

    it('should log tracer closure', async () => {
      const { logger } = require('../../utils/logger');

      await closeTracer();

      expect(logger.info).toHaveBeenCalledWith('Tracer closed');
    });

    it('should handle multiple close calls', async () => {
      await closeTracer();
      await closeTracer();

      expect(mockTracer.close).toHaveBeenCalledTimes(1);
    });

    it('should wait for tracer to close before resolving', async () => {
      let closeCalled = false;
      mockTracer.close = jest.fn((callback) => {
        setTimeout(() => {
          closeCalled = true;
          callback();
        }, 10);
      });

      await closeTracer();
      expect(closeCalled).toBe(true);
    });
  });

  describe('Complete Trace Path', () => {
    beforeEach(() => {
      initializeTracing();
    });

    it('should create a complete trace with parent-child relationships', () => {
      // Create root span
      const rootSpan = createSpan('http-request');
      expect(rootSpan).toBeDefined();

      // Create child spans
      const dbSpan = createSpan('database-query', rootSpan);
      expect(dbSpan).toBeDefined();

      const cacheSpan = createSpan('cache-lookup', rootSpan);
      expect(cacheSpan).toBeDefined();

      // Verify correct parent-child structure
      expect(mockTracer.startSpan).toHaveBeenCalledTimes(3);
      expect(mockTracer.startSpan).toHaveBeenNthCalledWith(1, 'http-request', {});
      expect(mockTracer.startSpan).toHaveBeenNthCalledWith(2, 'database-query', {
        childOf: rootSpan,
      });
      expect(mockTracer.startSpan).toHaveBeenNthCalledWith(3, 'cache-lookup', {
        childOf: rootSpan,
      });
    });

    it('should propagate trace context across service boundaries', () => {
      // Service A: Create span and inject context
      const serviceASpan = createSpan('service-a-operation');
      const outgoingHeaders: Record<string, any> = {};
      injectSpanContext(serviceASpan, outgoingHeaders);

      expect(mockTracer.inject).toHaveBeenCalledWith(
        serviceASpan,
        opentracing.FORMAT_HTTP_HEADERS,
        outgoingHeaders
      );

      // Service B: Extract context and create child span
      const incomingHeaders = outgoingHeaders;
      const extractedContext = extractSpanContext(incomingHeaders);

      expect(mockTracer.extract).toHaveBeenCalledWith(
        opentracing.FORMAT_HTTP_HEADERS,
        incomingHeaders
      );
      expect(extractedContext).toBeDefined();
    });

    it('should support nested span hierarchies', () => {
      // Level 1: Root
      const rootSpan = createSpan('api-gateway');

      // Level 2: Service layer
      const authSpan = createSpan('auth-service', rootSpan);
      const dataSpan = createSpan('data-service', rootSpan);

      // Level 3: Data operations
      const dbSpan = createSpan('database-query', dataSpan);
      const cacheSpan = createSpan('cache-check', dataSpan);

      // Verify hierarchy
      expect(mockTracer.startSpan).toHaveBeenCalledTimes(5);

      // Verify root has no parent
      expect(mockTracer.startSpan).toHaveBeenNthCalledWith(1, 'api-gateway', {});

      // Verify level 2 children
      expect(mockTracer.startSpan).toHaveBeenNthCalledWith(2, 'auth-service', {
        childOf: rootSpan,
      });
      expect(mockTracer.startSpan).toHaveBeenNthCalledWith(3, 'data-service', {
        childOf: rootSpan,
      });

      // Verify level 3 children
      expect(mockTracer.startSpan).toHaveBeenNthCalledWith(4, 'database-query', {
        childOf: dataSpan,
      });
      expect(mockTracer.startSpan).toHaveBeenNthCalledWith(5, 'cache-check', {
        childOf: dataSpan,
      });
    });
  });

  describe('Trace Sampling', () => {
    it('should configure 100% sampling for development', () => {
      initializeTracing();

      const { initTracer } = require('jaeger-client');
      expect(initTracer).toHaveBeenCalledWith(
        expect.objectContaining({
          sampler: expect.objectContaining({
            type: 'const',
            param: 1, // 100% sampling
          }),
        }),
        expect.any(Object)
      );
    });
  });

  describe('Span Operations', () => {
    beforeEach(() => {
      initializeTracing();
    });

    it('should support span tags', () => {
      const span = createSpan('test-operation');
      span.setTag('http.method', 'GET');
      span.setTag('http.status_code', 200);

      expect(span.setTag).toHaveBeenCalledWith('http.method', 'GET');
      expect(span.setTag).toHaveBeenCalledWith('http.status_code', 200);
    });

    it('should support span logs', () => {
      const span = createSpan('test-operation');
      span.log({ event: 'cache_hit', key: 'user:123' });

      expect(span.log).toHaveBeenCalledWith({
        event: 'cache_hit',
        key: 'user:123',
      });
    });

    it('should support span finishing', () => {
      const span = createSpan('test-operation');
      span.finish();

      expect(span.finish).toHaveBeenCalled();
    });
  });
});
