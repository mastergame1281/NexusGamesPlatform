import { registerAs } from '@nestjs/config';

export default registerAs('database', () => ({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  username: process.env.DB_USERNAME || process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_NAME || 'odds_matrix',
  ssl:
    process.env.DB_SSL_MODE === 'require' || process.env.DB_SSL === 'true',
  synchronize:
    process.env.NODE_ENV !== 'production' &&
    process.env.DB_SYNC === 'true',
  logging: process.env.NODE_ENV === 'development',
}));
