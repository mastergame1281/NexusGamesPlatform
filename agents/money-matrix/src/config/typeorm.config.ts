import { DataSource, DataSourceOptions } from 'typeorm';
import { config } from 'dotenv';
import { migrations } from '../migrations';

config();

export const typeOrmConfig: DataSourceOptions = {
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  username: process.env.DB_USERNAME || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_DATABASE || 'money_matrix',
  entities: [__dirname + '/../**/*.entity{.ts,.js,.jsc}'],
  migrations,
  migrationsTableName: 'typeorm_migrations',
  synchronize: false, // Always false for production
  logging: process.env.NODE_ENV === 'development',
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
};

// DataSource for CLI migrations
export const AppDataSource = new DataSource(typeOrmConfig);
