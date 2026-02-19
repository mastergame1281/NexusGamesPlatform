import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { JwtModule } from '@nestjs/jwt';
import { APP_GUARD } from '@nestjs/core';

import { KafkaModule } from './shared/kafka/kafka.module';
import { KafkaListener } from './shared/kafka/kafka.listener';
import { BonusModule } from './modules/bonus/bonus.module';
import { CampaignModule } from './modules/campaign/campaign.module';
import { WageringModule } from './modules/wagering/wagering.module';
import { GamificationModule } from './modules/gamification/gamification.module';
import { LoyaltyModule } from './modules/loyalty/loyalty.module';
import { NotificationModule } from './modules/notification/notification.module';
import { HealthModule } from './modules/health/health.module';
import { AbusePreventionModule } from './modules/abuse-prevention/abuse-prevention.module';
import { AuditModule } from './modules/audit/audit.module';
import { SecurityAuditModule } from './modules/security-audit/security-audit.module';

// Auth - Global module for auth dependencies
import { AuthModule } from './common/auth/auth.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { TenantValidationGuard } from './common/guards/tenant-validation.guard';

// Import all entities
import { Bonus } from './modules/bonus/entities/bonus.entity';
import { PlayerBonus } from './modules/bonus/entities/player-bonus.entity';
import { BonusTemplate } from './modules/bonus/entities/bonus-template.entity';
import { DepositWagering } from './modules/bonus/entities/deposit-wagering.entity';
import { BonusConsumptionLog } from './modules/bonus/entities/bonus-consumption-log.entity';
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
import { AbuseFlag } from './modules/abuse-prevention/entities/abuse-flag.entity';
import { BonusAuditLog } from './modules/audit/entities/audit-log.entity';
import { SecurityAuditLog } from './modules/security-audit/entities/security-audit-log.entity';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const nodeEnv = config.get('NODE_ENV');
        const isProduction = nodeEnv === 'production' || nodeEnv === 'prod';

        const dbHost = config.get('DB_HOST', 'localhost');
        const dbPort = config.get('DB_PORT', 5432);
        const dbUsername = config.get('DB_USERNAME') || config.get('DB_USER', 'postgres');
        const dbPassword = config.get('DB_PASSWORD');
        const dbDatabase = config.get('DB_NAME', 'bonus_engine');
        const sslConfig = config.get('DB_SSL_MODE') === 'require' || config.get('DB_SSL') === 'true'
          ? { rejectUnauthorized: false }
          : false;
        const readHost = config.get('DB_READ_HOST') || dbHost;
        const readPort = config.get('DB_READ_PORT') || dbPort;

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
        entities: [
          Bonus,
          PlayerBonus,
          BonusTemplate,
          DepositWagering,
          BonusConsumptionLog,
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
          AbuseFlag,
          BonusAuditLog,
          SecurityAuditLog,
        ],
        // SAFETY: Never allow synchronize in production
        synchronize: !isProduction && config.get('DB_SYNC') === 'true',
        logging: config.get('NODE_ENV') === 'development',
        ssl: sslConfig,
        extra: sslConfig ? { ssl: sslConfig } : {},
        };
      },
    }),

    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),

    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const jwtSecret = config.get<string>('JWT_SECRET');
        if (!jwtSecret) {
          throw new Error('JWT_SECRET environment variable is required');
        }
        return {
          secret: jwtSecret,
          signOptions: { expiresIn: '15m' },
        };
      },
    }),

    TypeOrmModule.forFeature([DepositWagering]),  // Required by KafkaListener (withdrawal check)
    AuthModule,  // Global module for AuthServiceClient and CircuitBreakerService
    KafkaModule,
    HealthModule,  // Must be first to avoid route conflicts with BonusController's /:id
    AbusePreventionModule,
    BonusModule,
    CampaignModule,
    WageringModule,
    GamificationModule,
    LoyaltyModule,
    NotificationModule,
    AuditModule,
    SecurityAuditModule,
  ],
  providers: [
    KafkaListener,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    // Global Tenant Validation Guard
    {
      provide: APP_GUARD,
      useClass: TenantValidationGuard,
    },
  ],
})
export class AppModule {}
