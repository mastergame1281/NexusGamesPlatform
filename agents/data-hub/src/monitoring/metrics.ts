import { Registry, Counter, Histogram, Gauge } from 'prom-client';
import express from 'express';
import { config } from '../config';
import { logger } from '../utils/logger';

class MetricsCollector {
  private register: Registry;

  // Counters
  public eventsPublished: Counter;
  public eventsConsumed: Counter;
  public eventsFailed: Counter;

  // Histograms
  public eventProcessingDuration: Histogram;
  public kafkaPublishDuration: Histogram;

  // Gauges
  public activeConnections: Gauge;
  public queueDepth: Gauge;

  constructor() {
    this.register = new Registry();

    // Initialize metrics
    this.eventsPublished = new Counter({
      name: 'datahub_events_published_total',
      help: 'Total number of events published',
      labelNames: ['topic', 'event_type'],
      registers: [this.register],
    });

    this.eventsConsumed = new Counter({
      name: 'datahub_events_consumed_total',
      help: 'Total number of events consumed',
      labelNames: ['topic', 'event_type'],
      registers: [this.register],
    });

    this.eventsFailed = new Counter({
      name: 'datahub_events_failed_total',
      help: 'Total number of failed events',
      labelNames: ['topic', 'error_type'],
      registers: [this.register],
    });

    this.eventProcessingDuration = new Histogram({
      name: 'datahub_event_processing_duration_seconds',
      help: 'Event processing duration in seconds',
      labelNames: ['topic', 'event_type'],
      buckets: [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1, 5],
      registers: [this.register],
    });

    this.kafkaPublishDuration = new Histogram({
      name: 'datahub_kafka_publish_duration_seconds',
      help: 'Kafka publish duration in seconds',
      labelNames: ['topic'],
      buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5],
      registers: [this.register],
    });

    this.activeConnections = new Gauge({
      name: 'datahub_active_connections',
      help: 'Number of active WebSocket connections',
      registers: [this.register],
    });

    this.queueDepth = new Gauge({
      name: 'datahub_queue_depth',
      help: 'Current queue depth',
      labelNames: ['queue'],
      registers: [this.register],
    });
  }

  getRegister(): Registry {
    return this.register;
  }

  startMetricsServer(): void {
    const app = express();

    app.get('/metrics', async (req, res) => {
      res.set('Content-Type', this.register.contentType);
      res.end(await this.register.metrics());
    });

    app.get('/health', (req, res) => {
      res.json({ status: 'healthy', timestamp: Date.now() });
    });

    app.listen(config.metrics.port, () => {
      logger.info(`Metrics server listening on port ${config.metrics.port}`);
    });
  }
}

export const metricsCollector = new MetricsCollector();
