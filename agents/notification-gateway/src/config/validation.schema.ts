import * as Joi from 'joi';

export const validationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  PORT: Joi.number().default(8000),

  // JWT
  JWT_SECRET: Joi.string().required(),
  JWT_EXPIRES_IN: Joi.string().default('24h'),

  // Database
  DB_HOST: Joi.string().default('localhost'),
  DB_PORT: Joi.number().default(5432),
  DB_USER: Joi.string().default('postgres'),
  DB_PASSWORD: Joi.string().allow('').default(''),
  DB_NAME: Joi.string().default('notifications'),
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
});
