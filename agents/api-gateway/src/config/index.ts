import dotenv from 'dotenv';
import path from 'path';

// Load environment variables
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const config = {
  env: process.env.NODE_ENV || 'development',
  version: '1.0.0',
  host: process.env.HOST || '0.0.0.0',
  port: parseInt(process.env.PORT || '3000', 10),

  // Kong Gateway
  kong: {
    adminUrl: process.env.KONG_ADMIN_URL || 'http://localhost:8001',
    proxyUrl: process.env.KONG_PROXY_URL || 'http://localhost:8000',
    database: {
      host: process.env.KONG_DATABASE_HOST || 'localhost',
      port: parseInt(process.env.KONG_DATABASE_PORT || '5432', 10),
      name: process.env.KONG_DATABASE_NAME || 'kong',
      user: process.env.KONG_DATABASE_USER || 'kong',
      password: process.env.KONG_DATABASE_PASSWORD || 'kong',
    },
  },

  // Redis
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD || '',
    db: parseInt(process.env.REDIS_DB || '0', 10),
  },

  // Authentication
  auth: {
    jwtSecret: process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-in-production',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
    oauth: {
      clientId: process.env.OAUTH_CLIENT_ID || '',
      clientSecret: process.env.OAUTH_CLIENT_SECRET || '',
      issuerUrl: process.env.OAUTH_ISSUER_URL || '',
    },
  },

  // Rate Limiting
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100', 10),
    burstSize: parseInt(process.env.RATE_LIMIT_BURST_SIZE || '120', 10),
  },

  // GraphQL
  graphql: {
    port: parseInt(process.env.GRAPHQL_PORT || '4000', 10),
    introspection: process.env.GRAPHQL_INTROSPECTION === 'true',
    playground: process.env.GRAPHQL_PLAYGROUND === 'true',
  },

  // Service Discovery
  serviceRegistry: {
    url: process.env.SERVICE_REGISTRY_URL || 'http://localhost:8500',
    consul: {
      host: process.env.CONSUL_HOST || 'localhost',
      port: parseInt(process.env.CONSUL_PORT || '8500', 10),
    },
  },

  // Monitoring
  monitoring: {
    logLevel: process.env.LOG_LEVEL || 'info',
    jaeger: {
      agentHost: process.env.JAEGER_AGENT_HOST || 'localhost',
      agentPort: parseInt(process.env.JAEGER_AGENT_PORT || '6831', 10),
      serviceName: process.env.JAEGER_SERVICE_NAME || 'nexus-api-gateway',
    },
    metricsPort: parseInt(process.env.METRICS_PORT || '9090', 10),
  },

  // External Services
  services: {
    analytics: process.env.ANALYTICS_SERVICE_URL || 'http://localhost:4001/graphql',
    casino: process.env.CASINO_SERVICE_URL || 'http://localhost:4002/graphql',
    bonus: process.env.BONUS_SERVICE_URL || 'http://localhost:4003/graphql',
    money: process.env.MONEY_SERVICE_URL || 'http://localhost:4004/graphql',
    gammatrix: process.env.GAMMATRIX_SERVICE_URL || 'http://localhost:8001',
  },

  // CORS
  cors: {
    allowedOrigins: process.env.CORS_ALLOWED_ORIGINS?.split(',') || ['http://localhost:3000'],
  },
} as const;

export type Config = typeof config;
