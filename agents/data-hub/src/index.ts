import { kafkaClient } from './kafka/client';
import { schemaRegistry } from './schema/registry';
import { EventConsumer } from './consumers/event-consumer';
import { streamProcessor } from './processors/stream-processor';
import { analytics } from './analytics/real-time-analytics';
import { dataLake } from './storage/data-lake';
import { restAPI } from './api/rest-api';
import { wsServer } from './api/websocket-server';
import { metricsCollector } from './monitoring/metrics';
import { logger } from './utils/logger';
import { config } from './config';

class DataHubApplication {
  private consumer: EventConsumer;
  private gameEventsBatch: any[] = [];
  private transactionsBatch: any[] = [];
  private readonly BATCH_SIZE = 1000;
  private readonly BATCH_INTERVAL = 60000; // 1 minute

  constructor() {
    this.consumer = new EventConsumer();
    this.setupSignalHandlers();
  }

  async start(): Promise<void> {
    try {
      logger.info('Starting DataHub application...');

      // Initialize data lake (optional - continue if unavailable)
      try {
        await dataLake.initialize();
      } catch (error) {
        logger.warn('Data lake initialization failed - running without data lake storage:', error);
      }

      // Start metrics server
      metricsCollector.startMetricsServer();

      // Start REST API
      restAPI.start();

      // Start WebSocket server
      await wsServer.start();

      // Start event consumer with retry in background (non-blocking)
      this.startEventConsumerWithRetry();

      // Register event handlers
      this.registerEventHandlers();

      // Start batch flusher
      this.startBatchFlusher();

      // Start window cleanup
      this.startWindowCleanup();

      logger.info('DataHub application started successfully');
    } catch (error) {
      logger.error('Failed to start DataHub application:', error);
      process.exit(1);
    }
  }

  private async startEventConsumerWithRetry(): Promise<void> {
    const maxRetries = 10;
    const retryDelay = 5000; // 5 seconds

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        await this.consumer.start();
        logger.info('Event consumer connected successfully');
        return;
      } catch (error) {
        logger.warn(`Failed to connect event consumer (attempt ${attempt}/${maxRetries}):`, error);

        if (attempt < maxRetries) {
          await new Promise(resolve => setTimeout(resolve, retryDelay));
        } else {
          logger.error('Event consumer failed to connect after max retries - continuing without consumer');
        }
      }
    }
  }

  private registerEventHandlers(): void {
    // Game events handler
    this.consumer.registerHandler(config.topics.gameEvents, async ({ message }) => {
      const startTime = Date.now();

      try {
        // Process event
        await streamProcessor.processGameEvent(message);

        // Track analytics
        await analytics.trackGameEvent(message);

        // Add to batch for data lake
        this.gameEventsBatch.push(message);

        if (this.gameEventsBatch.length >= this.BATCH_SIZE) {
          await this.flushGameEvents();
        }

        // Metrics
        metricsCollector.eventsConsumed.inc({
          topic: config.topics.gameEvents,
          event_type: message.eventType,
        });

        metricsCollector.eventProcessingDuration.observe(
          { topic: config.topics.gameEvents, event_type: message.eventType },
          (Date.now() - startTime) / 1000
        );
      } catch (error) {
        logger.error('Error processing game event:', error);
        metricsCollector.eventsFailed.inc({
          topic: config.topics.gameEvents,
          error_type: 'processing_error',
        });
      }
    });

    // Transaction events handler
    this.consumer.registerHandler(config.topics.transactions, async ({ message }) => {
      try {
        await analytics.trackTransaction(message);

        this.transactionsBatch.push(message);

        if (this.transactionsBatch.length >= this.BATCH_SIZE) {
          await this.flushTransactions();
        }

        metricsCollector.eventsConsumed.inc({
          topic: config.topics.transactions,
          event_type: message.transactionType,
        });
      } catch (error) {
        logger.error('Error processing transaction:', error);
        metricsCollector.eventsFailed.inc({
          topic: config.topics.transactions,
          error_type: 'processing_error',
        });
      }
    });

    logger.info('Event handlers registered');
  }

  private async flushGameEvents(): Promise<void> {
    if (this.gameEventsBatch.length === 0) return;

    try {
      await dataLake.writeGameEvents(this.gameEventsBatch);
      logger.info(`Flushed ${this.gameEventsBatch.length} game events to data lake`);
      this.gameEventsBatch = [];
    } catch (error) {
      logger.error('Failed to flush game events:', error);
    }
  }

  private async flushTransactions(): Promise<void> {
    if (this.transactionsBatch.length === 0) return;

    try {
      await dataLake.writeTransactions(this.transactionsBatch);
      logger.info(`Flushed ${this.transactionsBatch.length} transactions to data lake`);
      this.transactionsBatch = [];
    } catch (error) {
      logger.error('Failed to flush transactions:', error);
    }
  }

  private startBatchFlusher(): void {
    setInterval(async () => {
      await this.flushGameEvents();
      await this.flushTransactions();
    }, this.BATCH_INTERVAL);

    logger.info('Batch flusher started');
  }

  private startWindowCleanup(): void {
    setInterval(() => {
      streamProcessor.cleanupExpiredWindows();
    }, 300000); // 5 minutes

    logger.info('Window cleanup started');
  }

  private setupSignalHandlers(): void {
    process.on('SIGTERM', () => this.shutdown());
    process.on('SIGINT', () => this.shutdown());
  }

  private async shutdown(): Promise<void> {
    logger.info('Shutting down DataHub application...');

    try {
      // Flush remaining batches
      await this.flushGameEvents();
      await this.flushTransactions();

      // Stop consumer
      await this.consumer.stop();

      // Stop WebSocket server
      await wsServer.stop();

      // Disconnect from services
      await kafkaClient.disconnect();
      await analytics.disconnect();

      logger.info('DataHub application shut down successfully');
      process.exit(0);
    } catch (error) {
      logger.error('Error during shutdown:', error);
      process.exit(1);
    }
  }
}

// Start application
const app = new DataHubApplication();
app.start();
