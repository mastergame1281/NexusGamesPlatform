import { config as dotenvConfig } from 'dotenv';

dotenvConfig();

export const config = {
  kafka: {
    brokers: (process.env.KAFKA_BROKERS || 'localhost:19092').split(','),
    clientId: process.env.KAFKA_CLIENT_ID || 'datahub-client',
    groupId: process.env.KAFKA_GROUP_ID || 'datahub-consumer-group',
    connectionTimeout: 30000,
    requestTimeout: 30000,
    retry: {
      retries: 8,
      initialRetryTime: 100,
      maxRetryTime: 30000,
    },
  },

  schemaRegistry: {
    url: process.env.SCHEMA_REGISTRY_URL || 'http://localhost:8081',
  },

  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
  },

  postgres: {
    host: process.env.POSTGRES_HOST || 'localhost',
    port: parseInt(process.env.POSTGRES_PORT || '5432'),
    database: process.env.POSTGRES_DB || 'datahub',
    user: process.env.POSTGRES_USER || 'datahub',
    password: process.env.POSTGRES_PASSWORD || 'datahub123',
  },

  minio: {
    endPoint: process.env.MINIO_ENDPOINT || 'localhost',
    port: parseInt(process.env.MINIO_PORT || '9000'),
    accessKey: process.env.MINIO_ACCESS_KEY || 'minioadmin',
    secretKey: process.env.MINIO_SECRET_KEY || 'minioadmin123',
    bucket: process.env.MINIO_BUCKET || 'datahub-lake',
    useSSL: process.env.MINIO_USE_SSL === 'true',
  },

  api: {
    port: parseInt(process.env.PORT || process.env.API_PORT || '8007'),
    wsPort: parseInt(process.env.WS_PORT || '3001'),
    grpcPort: parseInt(process.env.GRPC_PORT || '50051'),
  },

  metrics: {
    port: parseInt(process.env.METRICS_PORT || '9090'),
  },

  app: {
    env: process.env.NODE_ENV || 'development',
    logLevel: process.env.LOG_LEVEL || 'info',
  },

  topics: {
    gameEvents: 'game-events',
    transactions: 'transactions',
    playerSessions: 'player-sessions',
    metrics: 'metrics',
    deadLetter: 'dead-letter-queue',
  },
} as const;
