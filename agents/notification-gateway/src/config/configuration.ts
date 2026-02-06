export default () => ({
  port: parseInt(process.env.PORT || '8000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',

  jwt: {
    secret: process.env.JWT_SECRET || 'your-jwt-secret',
    expiresIn: process.env.JWT_EXPIRES_IN || '24h',
  },

  database: {
    // Support DATABASE_URL or individual connection params
    url: process.env.DATABASE_URL,
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    username: process.env.DB_USERNAME || process.env.POSTGRES_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    name: process.env.DB_NAME || process.env.DB_DATABASE || 'notifications',
    ssl: process.env.DB_SSL === 'true',
  },

  kafka: {
    brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
    groupId: process.env.KAFKA_GROUP_ID || 'notification-gateway',
    clientId: process.env.KAFKA_CLIENT_ID || 'notification-gateway',
  },

  cors: {
    origins: (
      process.env.CORS_ORIGINS || 'https://nexusgames.io'
    ).split(','),
  },

  quietHours: {
    defaultStart: parseInt(process.env.QUIET_HOURS_START || '0', 10), // 00:00
    defaultEnd: parseInt(process.env.QUIET_HOURS_END || '8', 10), // 08:00
    enabled: process.env.QUIET_HOURS_ENABLED !== 'false',
  },

  notifications: {
    maxUnreadNotifications: parseInt(
      process.env.MAX_UNREAD_NOTIFICATIONS || '100',
      10,
    ),
    retentionDays: parseInt(process.env.NOTIFICATION_RETENTION_DAYS || '90', 10),
  },

  // Knock - Notification Infrastructure
  knock: {
    apiKey: process.env.KNOCK_API_KEY || '',
    signingKey: process.env.KNOCK_SIGNING_KEY || '',
    feedId: process.env.KNOCK_FEED_ID || 'in-app-feed',
  },

  // Twilio Verify - OTP Verification
  twilio: {
    accountSid: process.env.TWILIO_ACCOUNT_SID || '',
    authToken: process.env.TWILIO_AUTH_TOKEN || '',
    verifyServiceSid: process.env.TWILIO_VERIFY_SERVICE_SID || '',
  },

  // Verification settings
  verification: {
    otpExpiryMinutes: parseInt(process.env.OTP_EXPIRY_MINUTES || '10', 10),
    maxDailyAttempts: parseInt(process.env.MAX_DAILY_OTP_ATTEMPTS || '5', 10),
    cooldownMinutes: parseInt(process.env.OTP_COOLDOWN_MINUTES || '1', 10),
  },

  // SMS Provider Configuration
  sms: {
    defaultProvider: process.env.SMS_DEFAULT_PROVIDER || 'twilio',
    twilio: {
      accountSid: process.env.SMS_TWILIO_ACCOUNT_SID || process.env.TWILIO_ACCOUNT_SID || '',
      authToken: process.env.SMS_TWILIO_AUTH_TOKEN || process.env.TWILIO_AUTH_TOKEN || '',
      fromNumber: process.env.SMS_TWILIO_FROM_NUMBER || '',
    },
    awsSns: {
      accessKeyId: process.env.SMS_AWS_ACCESS_KEY_ID || '',
      secretAccessKey: process.env.SMS_AWS_SECRET_ACCESS_KEY || '',
      region: process.env.SMS_AWS_REGION || 'us-east-1',
      senderId: process.env.SMS_AWS_SENDER_ID || '',
    },
  },
});
