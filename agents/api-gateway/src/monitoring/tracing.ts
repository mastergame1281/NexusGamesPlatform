import { initTracer, JaegerTracer } from 'jaeger-client';
import { config } from '../config';
import { logger } from '../utils/logger';
import * as opentracing from 'opentracing';

let tracer: JaegerTracer;

/**
 * Initialize distributed tracing with Jaeger
 */
export function initializeTracing(): void {
  const tracingConfig = {
    serviceName: config.monitoring.jaeger.serviceName,
    sampler: {
      type: 'const',
      param: 1, // Sample 100% of requests in development
    },
    reporter: {
      logSpans: config.env === 'development',
      agentHost: config.monitoring.jaeger.agentHost,
      agentPort: config.monitoring.jaeger.agentPort,
      flushIntervalMs: 1000,
    },
  };

  const tracingOptions = {
    logger: {
      info: (msg: string) => logger.debug('Jaeger:', msg),
      error: (msg: string) => logger.error('Jaeger:', msg),
    },
  };

  tracer = initTracer(tracingConfig, tracingOptions);

  // Set as global tracer
  opentracing.initGlobalTracer(tracer);

  logger.info('Distributed tracing initialized', {
    serviceName: config.monitoring.jaeger.serviceName,
    agentHost: config.monitoring.jaeger.agentHost,
    agentPort: config.monitoring.jaeger.agentPort,
  });
}

/**
 * Get the current tracer instance
 */
export function getTracer(): JaegerTracer {
  if (!tracer) {
    throw new Error('Tracer not initialized. Call initializeTracing() first.');
  }
  return tracer;
}

/**
 * Create a new span
 */
export function createSpan(operationName: string, parentSpan?: opentracing.Span): opentracing.Span {
  const options: opentracing.SpanOptions = {};

  if (parentSpan) {
    options.childOf = parentSpan;
  }

  return getTracer().startSpan(operationName, options);
}

/**
 * Extract span context from headers
 */
export function extractSpanContext(headers: Record<string, any>): opentracing.SpanContext | null {
  try {
    return getTracer().extract(opentracing.FORMAT_HTTP_HEADERS, headers);
  } catch (error) {
    logger.warn('Failed to extract span context', error);
    return null;
  }
}

/**
 * Inject span context into headers
 */
export function injectSpanContext(span: opentracing.Span, headers: Record<string, any>): void {
  try {
    getTracer().inject(span, opentracing.FORMAT_HTTP_HEADERS, headers);
  } catch (error) {
    logger.warn('Failed to inject span context', error);
  }
}

/**
 * Close the tracer and flush remaining spans
 */
export async function closeTracer(): Promise<void> {
  if (tracer) {
    await new Promise<void>((resolve) => {
      tracer.close(() => {
        logger.info('Tracer closed');
        resolve();
      });
    });
  }
}
