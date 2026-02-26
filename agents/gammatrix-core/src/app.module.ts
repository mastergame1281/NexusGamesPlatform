import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR, APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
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
import { InternalModule } from './modules/internal/internal.module';
import { ReferralModule } from './modules/referral/referral.module';
import { ResponsibleGamingModule } from './modules/responsible-gaming/responsible-gaming.module';

// Shared
import { DatabaseModule } from './shared/database/database.module';
import { RedisModule } from './shared/redis/redis.module';
import { KafkaModule } from './shared/kafka/kafka.module';
import { AuthClientModule } from './shared/auth-client/auth-client.module';

// Entities (explicitly imported for webpack builds)
import { Player } from './modules/player/entities/player.entity';
import { Wallet } from './modules/wallet/entities/wallet.entity';
import { Transaction } from './modules/transaction/entities/transaction.entity';
import { Session } from './modules/session/entities/session.entity';
import { AuditLog } from './modules/audit/entities/audit-log.entity';
import { KycDocument } from './modules/kyc/entities/kyc-document.entity';
// Bonus entities removed - now managed by bonus-engine microservice
import { Admin } from './modules/auth/entities/admin.entity';
import { GameRound } from './modules/betting/entities/game-round.entity';
import { Bet } from './modules/betting/entities/bet.entity';
import { Referral } from './modules/referral/entities/referral.entity';
import { GamstopCheck } from './modules/responsible-gaming/entities/gamstop-check.entity';
import { PlayerSession } from './modules/responsible-gaming/entities/player-session.entity';
import { RealityCheck } from './modules/responsible-gaming/entities/reality-check.entity';
import { PlayerLimit } from './modules/responsible-gaming/entities/player-limit.entity';
import { LimitChangeRequest } from './modules/responsible-gaming/entities/limit-change-request.entity';
import { AuditLogInterceptor } from './modules/audit/audit-log.interceptor';

// Centralized Auth Components
import { JwtAuthCentralizedGuard } from './common/guards/jwt-auth-centralized.guard';
import { RolesCentralizedGuard } from './common/guards/roles-centralized.guard';
import { TenantValidationGuard } from './common/guards/tenant-validation.guard';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    // JWT Module for centralized auth
    JwtModule.registerAsync({
      global: true,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET') || 'default-secret',
        signOptions: { expiresIn: '15m' },
      }),
    }),

    // Passport Module
    PassportModule.register({ defaultStrategy: 'jwt' }),

    // Global AuthClient Module (provides AuthServiceClient, CircuitBreakerService globally)
    AuthClientModule,

    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const nodeEnv = config.get('NODE_ENV');
        const isProduction = nodeEnv === 'production' || nodeEnv === 'prod';
        const forceSynchronize = config.get('DB_FORCE_SYNCHRONIZE') === 'true';
        if (forceSynchronize && isProduction) {
          console.warn('[TypeORM] WARNING: DB_FORCE_SYNCHRONIZE enabled in production - disable after initial setup');
        }

        const dbHost = config.get('DB_HOST');
        const dbPort = config.get('DB_PORT');
        const dbUsername = config.get('DB_USERNAME');
        const dbPassword = config.get('DB_PASSWORD');
        const dbDatabase = config.get('DB_DATABASE');
        const dbSchema = config.get('DB_SCHEMA');
        const sslConfig = config.get('DB_SSL') === 'true' ? { rejectUnauthorized: false } : false;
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
          schema: dbSchema,
          // Explicitly list entities instead of glob pattern (required for webpack builds)
          entities: [
            Player,
            Wallet,
            Transaction,
            Session,
            AuditLog,
            KycDocument,
            // Bonus entities removed - now managed by bonus-engine microservice
            Admin,
            GameRound,
            Bet,
            Referral,
            GamstopCheck,
            PlayerSession,
            RealityCheck,
            PlayerLimit,
            LimitChangeRequest,
          ],
          // SAFETY: dropSchema never allowed in production, synchronize via DB_FORCE_SYNCHRONIZE
          dropSchema: !isProduction && config.get('DB_DROP_SCHEMA') === 'true',
          synchronize: forceSynchronize || (!isProduction && (config.get('DB_SYNC') === 'true' || config.get('DB_SYNC') === true)),
          logging: config.get('DB_LOGGING') === 'true' || config.get('DB_LOGGING') === true,
          ssl: sslConfig,
          extra: sslConfig ? { ssl: sslConfig } : {},
          migrations: [__dirname + '/migrations/**/*{.ts,.js,.jsc}'],
          migrationsRun: config.get('DB_MIGRATIONS_RUN') === 'true',
        };
      },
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
    InternalModule,
    ReferralModule,
    ResponsibleGamingModule,
  ],
  providers: [
    // AuthServiceClient & CircuitBreakerService are now provided by AuthClientModule (global)

    // Global Guards - Centralized Auth
    {
      provide: APP_GUARD,
      useClass: JwtAuthCentralizedGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesCentralizedGuard,
    },
    // Global Tenant Validation Guard
    {
      provide: APP_GUARD,
      useClass: TenantValidationGuard,
    },

    // Global audit log interceptor - auto-captures all POST/PUT/DELETE operations
    {
      provide: APP_INTERCEPTOR,
      useClass: AuditLogInterceptor,
    },
  ],
})
export class AppModule {}
