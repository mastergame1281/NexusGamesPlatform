import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GraphQLModule } from '@nestjs/graphql';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { join } from 'path';
import { BullModule } from '@nestjs/bull';
import { CacheModule } from '@nestjs/cache-manager';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { KafkaModule } from './shared/kafka/kafka.module';
import { KafkaListener } from './shared/kafka/kafka.listener';
import { BonusModule } from './modules/bonus/bonus.module';
import { CampaignModule } from './modules/campaign/campaign.module';
import { WageringModule } from './modules/wagering/wagering.module';
import { GamificationModule } from './modules/gamification/gamification.module';
import { LoyaltyModule } from './modules/loyalty/loyalty.module';
import { NotificationModule } from './modules/notification/notification.module';
import { HealthModule } from './modules/health/health.module';
import { JSONScalar } from './common/scalars/json.scalar';

// Import all entities
import { Bonus } from './modules/bonus/entities/bonus.entity';
import { PlayerBonus } from './modules/bonus/entities/player-bonus.entity';
import { BonusTemplate } from './modules/bonus/entities/bonus-template.entity';
import { Campaign } from './modules/campaign/entities/campaign.entity';
import { CampaignVariant } from './modules/campaign/entities/campaign-variant.entity';
import { Achievement } from './modules/gamification/entities/achievement.entity';
import { LeaderboardEntry } from './modules/gamification/entities/leaderboard-entry.entity';
import { Leaderboard } from './modules/gamification/entities/leaderboard.entity';
import { PlayerAchievement } from './modules/gamification/entities/player-achievement.entity';
import { PlayerLevel } from './modules/gamification/entities/player-level.entity';
import { LoyaltyTier } from './modules/loyalty/entities/loyalty-tier.entity';
import { PlayerLoyalty } from './modules/loyalty/entities/player-loyalty.entity';
import { NotificationLog } from './modules/notification/entities/notification-log.entity';
import { NotificationTemplate } from './modules/notification/entities/notification-template.entity';
import { WageringTransaction } from './modules/wagering/entities/wagering-transaction.entity';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.get('DB_HOST', 'localhost'),
        port: config.get('DB_PORT', 5432),
        username: config.get('DB_USER', 'postgres'),
        password: config.get('DB_PASSWORD'),
        database: config.get('DB_NAME', 'bonus_engine'),
        entities: [
          Bonus,
          PlayerBonus,
          BonusTemplate,
          Campaign,
          CampaignVariant,
          Achievement,
          LeaderboardEntry,
          Leaderboard,
          PlayerAchievement,
          PlayerLevel,
          LoyaltyTier,
          PlayerLoyalty,
          NotificationLog,
          NotificationTemplate,
          WageringTransaction,
        ],
        synchronize: config.get('NODE_ENV') !== 'production',
        logging: config.get('NODE_ENV') === 'development',
        ssl: config.get('DB_SSL') === 'true' ? { rejectUnauthorized: false } : false,
      }),
    }),

    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      autoSchemaFile: true,
      playground: true,
      buildSchemaOptions: {
        numberScalarMode: 'integer',
      },
    }),

    // CacheModule.register({
    //   isGlobal: true,
    //   ttl: 300,
    // }),

    // BullModule.forRootAsync({
    //   inject: [ConfigService],
    //   useFactory: (config: ConfigService) => ({
    //     redis: {
    //       host: config.get('REDIS_HOST', 'localhost'),
    //       port: config.get('REDIS_PORT', 6379),
    //     },
    //   }),
    // }),

    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),

    KafkaModule,
    BonusModule,
    CampaignModule,
    WageringModule,
    GamificationModule,
    LoyaltyModule,
    NotificationModule,
    HealthModule,
  ],
  providers: [JSONScalar, KafkaListener],
})
export class AppModule {}
