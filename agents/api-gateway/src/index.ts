import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { config } from './config';
import { logger } from './utils/logger';
import { initializeTracing } from './monitoring/tracing';
import { initializeMetrics, metricsMiddleware } from './monitoring/metrics';
import { errorHandler } from './middleware/error-handler';
import { requestLogger } from './middleware/request-logger';
import { rateLimiter } from './middleware/rate-limiter';
import { authenticate } from './middleware/auth';
import { router, docsRouter } from './routes';
import { RedisClient } from './services/redis';
import { ServiceRegistry } from './services/service-registry';

class APIGateway {
  private app: Application;
  private redisClient: RedisClient;
  private serviceRegistry: ServiceRegistry;

  constructor() {
    this.app = express();
    this.redisClient = new RedisClient();
    this.serviceRegistry = new ServiceRegistry();
  }

  async initialize(): Promise<void> {
    try {
      // Initialize tracing
      initializeTracing();
      logger.info('Distributed tracing initialized');

      // Initialize metrics
      initializeMetrics();
      logger.info('Metrics collection initialized');

      // Connect to Redis
      await this.redisClient.connect();
      logger.info('Connected to Redis');

      // Initialize service registry
      await this.serviceRegistry.initialize();
      logger.info('Service registry initialized');

      // Configure middleware
      this.configureMiddleware();

      // Configure routes
      this.configureRoutes();

      // Configure error handling
      this.configureErrorHandling();

      logger.info('API Gateway initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize API Gateway', error);
      throw error;
    }
  }

  private configureMiddleware(): void {
    // Security headers
    this.app.use(helmet());

    // CORS
    this.app.use(cors({
      origin: config.cors.allowedOrigins,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key', 'X-Request-ID'],
    }));

    // Body parsing
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '10mb' }));

    // Logging
    this.app.use(morgan('combined', { stream: { write: (message) => logger.info(message.trim()) } }));
    this.app.use(requestLogger);

    // Metrics
    this.app.use(metricsMiddleware);

    // Rate limiting
    this.app.use(rateLimiter);
  }

  private configureRoutes(): void {
    // Health check (multiple paths for k8s probes)
    const healthResponse = () => ({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      version: config.version,
    });

    this.app.get('/health', (req, res) => {
      res.json(healthResponse());
    });

    this.app.get('/api/v1/health', (req, res) => {
      res.json(healthResponse());
    });

    // Readiness check
    this.app.get('/ready', async (req, res) => {
      const checks = {
        redis: await this.redisClient.isHealthy(),
        serviceRegistry: await this.serviceRegistry.isHealthy(),
      };

      const isReady = Object.values(checks).every(check => check);

      res.status(isReady ? 200 : 503).json({
        ready: isReady,
        checks,
        timestamp: new Date().toISOString(),
      });
    });

    // Metrics endpoint
    this.app.get('/metrics', async (req, res) => {
      const { register } = await import('./monitoring/metrics');
      res.set('Content-Type', register.contentType);
      res.end(await register.metrics());
    });

    // Documentation (public)
    this.app.use('/docs', docsRouter);

    // API routes (protected)
    this.app.use('/api', authenticate, router);
  }

  private configureErrorHandling(): void {
    // 404 handler
    this.app.use((req, res) => {
      res.status(404).json({
        error: 'Not Found',
        message: `Route ${req.method} ${req.path} not found`,
        timestamp: new Date().toISOString(),
      });
    });

    // Global error handler
    this.app.use(errorHandler);
  }

  async start(): Promise<void> {
    await this.initialize();

    const server = this.app.listen(config.port, config.host, () => {
      logger.info(`🚀 API Gateway running on ${config.host}:${config.port}`);
      logger.info(`Environment: ${config.env}`);
      logger.info(`Kong Admin URL: ${config.kong.adminUrl}`);
      logger.info(`Kong Proxy URL: ${config.kong.proxyUrl}`);
    });

    // Graceful shutdown
    process.on('SIGTERM', async () => {
      logger.info('SIGTERM signal received: closing HTTP server');
      server.close(async () => {
        await this.redisClient.disconnect();
        await this.serviceRegistry.deregister();
        logger.info('HTTP server closed');
        process.exit(0);
      });
    });

    process.on('SIGINT', async () => {
      logger.info('SIGINT signal received: closing HTTP server');
      server.close(async () => {
        await this.redisClient.disconnect();
        await this.serviceRegistry.deregister();
        logger.info('HTTP server closed');
        process.exit(0);
      });
    });
  }
}

// Start the gateway
const gateway = new APIGateway();
gateway.start().catch((error) => {
  logger.error('Failed to start API Gateway', error);
  process.exit(1);
});

export { APIGateway };
