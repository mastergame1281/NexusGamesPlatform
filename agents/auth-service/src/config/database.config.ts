import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';

export const databaseConfig = (
  config: ConfigService,
): TypeOrmModuleOptions => {
  const nodeEnv = config.get('NODE_ENV');
  const isProduction = nodeEnv === 'production' || nodeEnv === 'prod';
  return {
    type: 'postgres',
    host: config.get<string>('DB_HOST', 'localhost'),
    port: config.get<number>('DB_PORT', 5432),
    username: config.get<string>('DB_USERNAME', 'postgres'),
    password: config.get<string>('DB_PASSWORD', 'postgres'),
    database: config.get<string>('DB_DATABASE', 'auth_service'),
    entities: [__dirname + '/../**/*.entity{.ts,.js}'],
    // SAFETY: Never allow synchronize in production
    synchronize: !isProduction && config.get<boolean>('DB_SYNCHRONIZE', false),
    logging: config.get<boolean>('DB_LOGGING', false),
    migrations: [__dirname + '/../migrations/**/*{.ts,.js}'],
    migrationsRun: false,
    ssl: config.get<boolean>('DB_SSL', false)
      ? { rejectUnauthorized: false }
      : false,
  };
};
