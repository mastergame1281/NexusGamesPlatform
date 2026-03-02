import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { JwtModule } from '@nestjs/jwt';

import { TransactionsModule } from './modules/transactions/transactions.module';
import { ProvidersModule } from './modules/providers/providers.module';
import { FraudModule } from './modules/fraud/fraud.module';
import { RoutingModule } from './modules/routing/routing.module';
import { ComplianceModule } from './modules/compliance/compliance.module';
import { ReconciliationModule } from './modules/reconciliation/reconciliation.module';
import { HealthModule } from './modules/health/health.module';
import { WebhooksModule } from './modules/webhooks/webhooks.module';
import { WalletsModule } from './modules/wallets/wallets.module';
import { WalletModule } from './modules/wallet/wallet.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { WithdrawalApprovalModule } from './modules/withdrawal-approval/withdrawal-approval.module';
import { ProviderHealthModule } from './modules/provider-health/provider-health.module';
import { DisputesModule } from './modules/disputes/disputes.module';
import { PlayerLimitsModule } from './modules/player-limits/player-limits.module';
import { AMLModule } from './modules/aml/aml.module';
import { PaymentOrchestrationModule } from './modules/payment-orchestration/payment-orchestration.module';
import { PCIComplianceModule } from './modules/pci-compliance/pci-compliance.module';
import { SecurityAuditModule } from './modules/security-audit/security-audit.module';
import { ReportsModule } from './modules/reports/reports.module';
import { AdapterModule } from './modules/adapter/adapter.module';
import { ClientsModule } from './clients/clients.module';
import { KafkaModule } from './common/kafka/kafka.module';
import { ResilienceModule } from './common/resilience/resilience.module';
import { JwtAuthGuard, RolesGuard } from './common/guards';
import { TenantValidationGuard } from './common/guards/tenant-validation.guard';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const nodeEnv = configService.get('NODE_ENV');
        const isProduction = nodeEnv === 'production' || nodeEnv === 'prod';

        const dbHost = configService.get('DB_HOST');
        const dbPort = configService.get('DB_PORT');
        const dbUsername = configService.get('DB_USERNAME');
        const dbPassword = configService.get('DB_PASSWORD');
        const dbDatabase = configService.get('DB_DATABASE');
        const sslConfig = configService.get('DB_SSL') === 'true' ? { rejectUnauthorized: false } : false;
        const readHost = configService.get('DB_READ_HOST') || dbHost;
        const readPort = configService.get('DB_READ_PORT') || dbPort;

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
          autoLoadEntities: true,
          // SAFETY: Never allow synchronize or dropSchema in production
          synchronize: !isProduction && configService.get('DB_SYNC') === 'true',
          dropSchema: !isProduction && configService.get('DB_DROP_SCHEMA') === 'true',
          logging: configService.get('NODE_ENV') === 'development',
          ssl: sslConfig,
          extra: sslConfig ? { ssl: sslConfig } : {},
        };
      },
    }),
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        redis: {
          host: configService.get('REDIS_HOST'),
          port: configService.get('REDIS_PORT'),
          password: configService.get('REDIS_PASSWORD'),
        },
      }),
    }),
    EventEmitterModule.forRoot(),
    ScheduleModule.forRoot(),
    JwtModule.registerAsync({
      global: true,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET', 'default-secret-change-me'),
        signOptions: {
          expiresIn: configService.get<string>('JWT_EXPIRES_IN', '24h') as any,
        },
      }),
    }),
    ClientsModule,
    PlayerLimitsModule,
    KafkaModule,
    ResilienceModule,
    TransactionsModule,
    ProvidersModule,
    FraudModule,
    RoutingModule,
    ComplianceModule,
    ReconciliationModule,
    HealthModule,
    WebhooksModule,
    WalletsModule,
    WalletModule,
    PaymentsModule,
    WithdrawalApprovalModule,
    ProviderHealthModule,
    DisputesModule,
    AMLModule,
    PaymentOrchestrationModule,
    PCIComplianceModule,
    SecurityAuditModule,
    ReportsModule,
    AdapterModule,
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
    // Global Tenant Validation Guard
    {
      provide: APP_GUARD,
      useClass: TenantValidationGuard,
    },
  ],
})
export class AppModule {}
