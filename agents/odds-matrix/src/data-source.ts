import { DataSource } from 'typeorm';
import { config } from 'dotenv';

config();

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  username: process.env.DB_USERNAME || process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_NAME || 'odds_matrix',
  entities: [__dirname + '/**/*.entity{.ts,.js,.jsc}'],
  migrations: [__dirname + '/migrations/**/*{.ts,.js,.jsc}'],
  synchronize: false,
  logging: process.env.NODE_ENV === 'development',
  ssl:
    process.env.DB_SSL_MODE === 'require' || process.env.DB_SSL === 'true'
      ? { rejectUnauthorized: false }
      : false,
});
