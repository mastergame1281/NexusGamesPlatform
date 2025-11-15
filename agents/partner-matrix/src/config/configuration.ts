export default () => ({
  port: parseInt(process.env.PORT || '3008', 10),
  database: {
    url: process.env.DATABASE_URL,
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD,
  },
  tracking: {
    cookieLifetime: parseInt(process.env.COOKIE_LIFETIME || '2592000', 10), // 30 days
    attributionWindow: parseInt(process.env.ATTRIBUTION_WINDOW || '2592000', 10), // 30 days
    clickIdLength: 32,
  },
  commission: {
    calculationSchedule: process.env.COMMISSION_CALC_SCHEDULE || '0 0 * * *', // Daily at midnight
    settlementDay: parseInt(process.env.SETTLEMENT_DAY || '15', 10), // 15th of month
    minPayoutAmount: parseFloat(process.env.MIN_PAYOUT_AMOUNT || '100'),
  },
  fraud: {
    maxClicksPerIp: parseInt(process.env.MAX_CLICKS_PER_IP || '100', 10),
    maxClicksPerHour: parseInt(process.env.MAX_CLICKS_PER_HOUR || '1000', 10),
    suspiciousIpThreshold: parseInt(process.env.SUSPICIOUS_IP_THRESHOLD || '50', 10),
  },
  api: {
    rateLimit: {
      ttl: parseInt(process.env.RATE_LIMIT_TTL || '60', 10),
      limit: parseInt(process.env.RATE_LIMIT_MAX || '100', 10),
    },
  },
  integrations: {
    gammatrixCore: {
      url: process.env.GAMMATRIX_CORE_URL || 'http://localhost:3001',
      apiKey: process.env.GAMMATRIX_CORE_API_KEY,
    },
    casinoEngine: {
      url: process.env.CASINO_ENGINE_URL || 'http://localhost:3002',
      apiKey: process.env.CASINO_ENGINE_API_KEY,
    },
    oddsMatrix: {
      url: process.env.ODDS_MATRIX_URL || 'http://localhost:3005',
      apiKey: process.env.ODDS_MATRIX_API_KEY,
    },
    bonusEngine: {
      url: process.env.BONUS_ENGINE_URL || 'http://localhost:3003',
      apiKey: process.env.BONUS_ENGINE_API_KEY,
    },
    moneyMatrix: {
      url: process.env.MONEY_MATRIX_URL || 'http://localhost:3004',
      apiKey: process.env.MONEY_MATRIX_API_KEY,
    },
    dataHub: {
      url: process.env.DATA_HUB_URL || 'http://localhost:3006',
      apiKey: process.env.DATA_HUB_API_KEY,
    },
    complianceEngine: {
      url: process.env.COMPLIANCE_ENGINE_URL || 'http://localhost:3007',
      apiKey: process.env.COMPLIANCE_ENGINE_API_KEY,
    },
  },
});
