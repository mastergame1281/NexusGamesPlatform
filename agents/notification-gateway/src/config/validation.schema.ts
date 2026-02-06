import * as Joi from 'joi';

export const validationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'prod', 'test')
    .default('development'),
  PORT: Joi.number().default(8000),

  // JWT
  JWT_SECRET: Joi.string().optional(), // Optional - may come from shared secrets
  JWT_EXPIRES_IN: Joi.string().default('24h'),

  // Database - supports DATABASE_URL or individual params
  DATABASE_URL: Joi.string().optional(),
  DB_HOST: Joi.string().default('localhost'),
  DB_PORT: Joi.number().default(5432),
  DB_USERNAME: Joi.string().default('postgres'),
  DB_PASSWORD: Joi.string().allow('').default(''),
  DB_NAME: Joi.string().default('notifications'),
  DB_DATABASE: Joi.string().optional(), // Alias for DB_NAME
  DB_SSL: Joi.string().valid('true', 'false').default('false'),

  // Kafka
  KAFKA_BROKERS: Joi.string().default('localhost:9092'),
  KAFKA_GROUP_ID: Joi.string().default('notification-gateway'),
  KAFKA_CLIENT_ID: Joi.string().default('notification-gateway'),

  // CORS
  CORS_ORIGINS: Joi.string().default('https://nexusgames.io'),

  // Quiet Hours (GLI-19)
  QUIET_HOURS_START: Joi.number().min(0).max(23).default(0),
  QUIET_HOURS_END: Joi.number().min(0).max(23).default(8),
  QUIET_HOURS_ENABLED: Joi.string().valid('true', 'false').default('true'),

  // Notifications
  MAX_UNREAD_NOTIFICATIONS: Joi.number().default(100),
  NOTIFICATION_RETENTION_DAYS: Joi.number().default(90),

  // Knock - Notification Infrastructure
  KNOCK_API_KEY: Joi.string().allow('').default(''),
  KNOCK_SIGNING_KEY: Joi.string().allow('').default(''),
  KNOCK_FEED_ID: Joi.string().default('in-app-feed'),

  // Twilio Verify - OTP Verification
  TWILIO_ACCOUNT_SID: Joi.string().allow('').default(''),
  TWILIO_AUTH_TOKEN: Joi.string().allow('').default(''),
  TWILIO_VERIFY_SERVICE_SID: Joi.string().allow('').default(''),

  // Verification Settings
  OTP_EXPIRY_MINUTES: Joi.number().min(1).max(30).default(10),
  MAX_DAILY_OTP_ATTEMPTS: Joi.number().min(1).max(20).default(5),
  OTP_COOLDOWN_MINUTES: Joi.number().min(0).max(10).default(1),

  // SMS Provider Configuration
  SMS_DEFAULT_PROVIDER: Joi.string().valid('twilio', 'aws-sns').default('twilio'),
  SMS_TWILIO_ACCOUNT_SID: Joi.string().allow('').default(''),
  SMS_TWILIO_AUTH_TOKEN: Joi.string().allow('').default(''),
  SMS_TWILIO_FROM_NUMBER: Joi.string().allow('').default(''),
  SMS_AWS_ACCESS_KEY_ID: Joi.string().allow('').default(''),
  SMS_AWS_SECRET_ACCESS_KEY: Joi.string().allow('').default(''),
  SMS_AWS_REGION: Joi.string().default('us-east-1'),
  SMS_AWS_SENDER_ID: Joi.string().allow('').default(''),
});
