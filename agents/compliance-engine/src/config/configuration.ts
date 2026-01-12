import { registerAs } from '@nestjs/config';

export default registerAs('compliance', () => ({
  // Service configuration
  serviceName: process.env.SERVICE_NAME || 'compliance-engine',
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '8008', 10),

  // Database
  database: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    username: process.env.DB_USERNAME || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    database: process.env.DB_DATABASE || 'compliance_engine',
    synchronize: process.env.DB_SYNCHRONIZE === 'true',
    logging: process.env.DB_LOGGING === 'true',
  },

  // Redis
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD || undefined,
    db: parseInt(process.env.REDIS_DB || '0', 10),
  },

  // Kafka
  kafka: {
    brokers: process.env.KAFKA_BROKERS || 'kafka:9092',
    clientId: process.env.KAFKA_CLIENT_ID || 'compliance-engine',
    groupId: process.env.KAFKA_GROUP_ID || 'compliance-engine-group',
  },

  // JWT
  jwt: {
    secret: process.env.JWT_SECRET || 'dev-secret-change-in-production',
    expiresIn: process.env.JWT_EXPIRES_IN || '1h',
  },

  // AML Configuration
  aml: {
    defaultReportingThreshold: parseInt(process.env.AML_REPORTING_THRESHOLD || '2000', 10),
    defaultCurrency: process.env.AML_DEFAULT_CURRENCY || 'EUR',
    alertRetentionDays: parseInt(process.env.AML_ALERT_RETENTION_DAYS || '2555', 10), // 7 years
    riskScoreThreshold: {
      low: parseInt(process.env.AML_RISK_LOW || '25', 10),
      medium: parseInt(process.env.AML_RISK_MEDIUM || '50', 10),
      high: parseInt(process.env.AML_RISK_HIGH || '75', 10),
    },
  },

  // Screening providers
  screening: {
    pepProvider: process.env.SCREENING_PEP_PROVIDER || 'mock', // 'mock', 'world-check', 'dowjones'
    sanctionsProvider: process.env.SCREENING_SANCTIONS_PROVIDER || 'mock',
    worldCheck: {
      apiUrl: process.env.WORLD_CHECK_API_URL || '',
      apiKey: process.env.WORLD_CHECK_API_KEY || '',
      apiSecret: process.env.WORLD_CHECK_API_SECRET || '',
    },
    dowJones: {
      apiUrl: process.env.DOW_JONES_API_URL || '',
      apiKey: process.env.DOW_JONES_API_KEY || '',
    },
    matchScoreThreshold: parseFloat(process.env.SCREENING_MATCH_THRESHOLD || '0.85'),
  },

  // Gamstop configuration (UK LCCP 3.5.3)
  gamstop: {
    enabled: process.env.GAMSTOP_ENABLED === 'true',
    apiUrl: process.env.GAMSTOP_API_URL || 'https://api.gamstop.co.uk',
    apiKey: process.env.GAMSTOP_API_KEY || '',
    operatorId: process.env.GAMSTOP_OPERATOR_ID || '',
    recheckIntervalHours: parseInt(process.env.GAMSTOP_RECHECK_HOURS || '24', 10),
  },

  // Responsible Gaming defaults
  responsibleGaming: {
    defaultRealityCheckMinutes: parseInt(process.env.RG_REALITY_CHECK_MINUTES || '60', 10),
    minCoolingOffHours: parseInt(process.env.RG_MIN_COOLING_OFF_HOURS || '24', 10),
    minSelfExclusionDays: parseInt(process.env.RG_MIN_SELF_EXCLUSION_DAYS || '180', 10),
    maxSelfExclusionDays: parseInt(process.env.RG_MAX_SELF_EXCLUSION_DAYS || '1825', 10), // 5 years
  },

  // Internal API authentication
  internalApiKey: process.env.INTERNAL_API_KEY || 'dev-internal-key',
}));
