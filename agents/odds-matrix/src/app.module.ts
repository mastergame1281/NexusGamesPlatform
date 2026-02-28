import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule, TypeOrmModuleOptions } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { JwtModule } from '@nestjs/jwt';
import { APP_GUARD } from '@nestjs/core';

import { databaseConfig, redisConfig, oddsConfig } from './config';
import { KafkaModule } from './shared/kafka/kafka.module';
import { AuthModule } from './common/auth/auth.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { TenantValidationGuard } from './common/guards/tenant-validation.guard';

import { HealthModule } from './modules/health/health.module';
import { SportsModule } from './modules/sports/sports.module';
import { EventsModule } from './modules/events/events.module';
import { MarketsModule } from './modules/markets/markets.module';
import { OddsModule } from './modules/odds/odds.module';
import { FeedsModule } from './modules/feeds/feeds.module';

// Import all entities
import { Sport } from './modules/sports/entities/sport.entity';
import { League } from './modules/events/entities/league.entity';
import { Event } from './modules/events/entities/event.entity';
import { Market } from './modules/markets/entities/market.entity';
import { Odds } from './modules/odds/entities/odds.entity';
import { OddsHistory } from './modules/odds/entities/odds-history.entity';
import { FeedProvider } from './modules/feeds/entities/feed-provider.entity';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      load: [databaseConfig, redisConfig, oddsConfig],
    }),

    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService): TypeOrmModuleOptions => {
        const nodeEnv = config.get('NODE_ENV');
        const isProduction =
          nodeEnv === 'production' || nodeEnv === 'prod';
        return {
          type: 'postgres' as const,
          host: config.get('DB_HOST', 'localhost'),
          port: config.get('DB_PORT', 5432),
          username:
            config.get('DB_USERNAME') ||
            config.get('DB_USER', 'postgres'),
          password: config.get<string>('DB_PASSWORD'),
          database: config.get('DB_NAME', 'odds_matrix'),
          entities: [
            Sport,
            League,
            Event,
            Market,
            Odds,
            OddsHistory,
            FeedProvider,
          ],
          // SAFETY: Never allow synchronize in production
          synchronize:
            !isProduction && config.get('DB_SYNC') === 'true',
          logging: config.get('NODE_ENV') === 'development',
          ssl:
            config.get('DB_SSL_MODE') === 'require' ||
            config.get('DB_SSL') === 'true'
              ? { rejectUnauthorized: false }
              : false,
        };
      },
    }),

    ScheduleModule.forRoot(),

    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret:
          config.get<string>('JWT_SECRET') ||
          'default-secret-change-in-production',
        signOptions: { expiresIn: '15m' },
      }),
    }),

    AuthModule,
    KafkaModule,
    HealthModule,
    SportsModule,
    EventsModule,
    MarketsModule,
    OddsModule,
    FeedsModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_GUARD,
      useClass: TenantValidationGuard,
    },
  ],
})
export class AppModule {}
