import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';

export const databaseConfig = (
  config: ConfigService,
): TypeOrmModuleOptions => {
  const nodeEnv = config.get('NODE_ENV');
  const isProduction = nodeEnv === 'production' || nodeEnv === 'prod';
  // Allow synchronize via env var for initial deployment, but log warning
  const forceSynchronize = config.get<string>('DB_FORCE_SYNCHRONIZE', 'false') === 'true';
  if (forceSynchronize && isProduction) {
    console.warn('[TypeORM] WARNING: DB_FORCE_SYNCHRONIZE enabled in production - disable after initial setup');
  }

  const dbHost = config.get<string>('DB_HOST', 'localhost');
  const dbPort = config.get<number>('DB_PORT', 5432);
  const dbUsername = config.get<string>('DB_USERNAME', 'postgres');
  const dbPassword = config.get<string>('DB_PASSWORD', 'postgres');
  const dbDatabase = config.get<string>('DB_DATABASE', 'auth_service');
  const sslConfig = config.get<boolean>('DB_SSL', false)
    ? { rejectUnauthorized: false }
    : false;
  const readHost = config.get<string>('DB_READ_HOST') || dbHost;
  const readPort = config.get<number>('DB_READ_PORT') || dbPort;

  return {
    type: 'postgres',
    replication: {
      master: {
        host: dbHost,
        port: dbPort,
        username: dbUsername,
        password: dbPassword,
        database: dbDatabase,
      },
      slaves: [{
        host: readHost,
        port: readPort,
        username: dbUsername,
        password: dbPassword,
        database: dbDatabase,
      }],
    },
    entities: [__dirname + '/../**/*.entity{.ts,.js,.jsc}'],
    // SAFETY: synchronize disabled in production unless DB_FORCE_SYNCHRONIZE=true
    synchronize: forceSynchronize || (!isProduction && config.get<boolean>('DB_SYNCHRONIZE', false)),
    logging: config.get<boolean>('DB_LOGGING', false),
    migrations: [__dirname + '/../migrations/**/*{.ts,.js,.jsc}'],
    migrationsRun: config.get<string>('DB_MIGRATIONS_RUN', 'false') === 'true',
    ssl: sslConfig,
    extra: sslConfig ? { ssl: sslConfig } : {},
  };
};
