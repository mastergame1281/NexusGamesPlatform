import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { HealthModule } from './modules/health/health.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { ReportsModule } from './modules/reports/reports.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const nodeEnv = config.get('NODE_ENV');
        const isProduction = nodeEnv === 'production' || nodeEnv === 'prod';
        return {
          type: 'postgres',
          host: config.get('DB_HOST'),
          port: config.get('DB_PORT'),
          username: config.get('DB_USERNAME'),
          password: config.get('DB_PASSWORD'),
          database: config.get('DB_DATABASE'),
          schema: config.get('DB_SCHEMA', 'analytics'),
          autoLoadEntities: true,
          // SAFETY: Never allow synchronize in production
          synchronize: !isProduction && config.get('DB_SYNC') === 'true',
          logging: config.get('DB_LOGGING') === 'true',
          ssl: config.get('DB_SSL') === 'true' ? { rejectUnauthorized: false } : false,
        };
      },
    }),
    HttpModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        timeout: 10000,
        baseURL: config.get('INTERNAL_API_BASE_URL'),
      }),
    }),
    HealthModule,
    AnalyticsModule,
    DashboardModule,
    ReportsModule,
  ],
})
export class AppModule {}
