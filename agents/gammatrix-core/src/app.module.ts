import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
// import { GraphQLModule } from '@nestjs/graphql';
// import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
// import { ApolloServerPluginLandingPageLocalDefault } from '@apollo/server/plugin/landingPage/default';

// Modules
import { PlayerModule } from './modules/player/player.module';
import { WalletModule } from './modules/wallet/wallet.module';
import { TransactionModule } from './modules/transaction/transaction.module';
import { SessionModule } from './modules/session/session.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { KycModule } from './modules/kyc/kyc.module';
import { BonusModule } from './modules/bonus/bonus.module';
import { HealthModule } from './modules/health/health.module';
import { AdminModule } from './modules/admin/admin.module';
import { BettingModule } from './modules/betting/betting.module';

// Shared
import { DatabaseModule } from './shared/database/database.module';
import { RedisModule } from './shared/redis/redis.module';
import { KafkaModule } from './shared/kafka/kafka.module';

// Entities (explicitly imported for webpack builds)
import { Player } from './modules/player/entities/player.entity';
import { Wallet } from './modules/wallet/entities/wallet.entity';
import { Transaction } from './modules/transaction/entities/transaction.entity';
import { Session } from './modules/session/entities/session.entity';
import { AuditLog } from './modules/audit/entities/audit-log.entity';
import { KycDocument } from './modules/kyc/entities/kyc-document.entity';
import { BonusTemplate } from './modules/bonus/entities/bonus-template.entity';
import { PlayerBonus } from './modules/bonus/entities/player-bonus.entity';
import { Campaign } from './modules/bonus/entities/campaign.entity';
import { WageringProgress } from './modules/bonus/entities/wagering-progress.entity';
import { Achievement } from './modules/bonus/entities/achievement.entity';
import { LoyaltyTier } from './modules/bonus/entities/loyalty-tier.entity';
import { PlayerAchievement } from './modules/bonus/entities/player-achievement.entity';
import { Leaderboard } from './modules/bonus/entities/leaderboard.entity';
import { PlayerLoyalty } from './modules/bonus/entities/player-loyalty.entity';
import { Mission } from './modules/bonus/entities/mission.entity';
import { PlayerMission } from './modules/bonus/entities/player-mission.entity';
import { Notification } from './modules/bonus/entities/notification.entity';
import { Admin } from './modules/auth/entities/admin.entity';
import { GameRound } from './modules/betting/entities/game-round.entity';
import { Bet } from './modules/betting/entities/bet.entity';
import { AuditLogInterceptor } from './modules/audit/audit-log.interceptor';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.get('DB_HOST'),
        port: config.get('DB_PORT'),
        username: config.get('DB_USERNAME'),
        password: config.get('DB_PASSWORD'),
        database: config.get('DB_DATABASE'),
        schema: config.get('DB_SCHEMA'),
        // Explicitly list entities instead of glob pattern (required for webpack builds)
        entities: [
          Player,
          Wallet,
          Transaction,
          Session,
          AuditLog,
          KycDocument,
          BonusTemplate,
          PlayerBonus,
          Campaign,
          WageringProgress,
          Achievement,
          LoyaltyTier,
          PlayerAchievement,
          Leaderboard,
          PlayerLoyalty,
          Mission,
          PlayerMission,
          Notification,
          Admin,
          GameRound,
          Bet,
        ],
        dropSchema: config.get('DB_DROP_SCHEMA') === 'true',
        synchronize: config.get('DB_SYNC') === 'true' || config.get('DB_SYNC') === true,
        logging: config.get('DB_LOGGING') === 'true' || config.get('DB_LOGGING') === true,
        ssl: config.get('DB_SSL') === 'true' ? { rejectUnauthorized: false } : false,
        migrations: [__dirname + '/migrations/**/*{.ts,.js}'],
        migrationsRun: false,
      }),
    }),
    // GraphQLModule.forRoot<ApolloDriverConfig>({
    //   driver: ApolloDriver,
    //   autoSchemaFile: 'schema.gql',
    //   sortSchema: true,
    //   playground: false,
    //   plugins: [ApolloServerPluginLandingPageLocalDefault()],
    //   context: ({ req }) => ({ req }),
    // }),
    DatabaseModule,
    // RedisModule,  // Disabled for local dev
    KafkaModule,
    HealthModule,
    AuthModule,
    PlayerModule,
    WalletModule,
    TransactionModule,
    SessionModule,
    AuditModule,
    KycModule,
    BonusModule,
    AdminModule,
    BettingModule,
  ],
  providers: [
    // Global audit log interceptor - auto-captures all POST/PUT/DELETE operations
    {
      provide: APP_INTERCEPTOR,
      useClass: AuditLogInterceptor,
    },
  ],
})
export class AppModule {}
