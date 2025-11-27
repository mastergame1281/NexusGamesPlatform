import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { BullModule } from '@nestjs/bull';
import { ScheduleModule } from '@nestjs/schedule';

// Modules
import { AffiliateModule } from './modules/affiliate/affiliate.module';
import { AgentModule } from './modules/agent/agent.module';
import { AuthModule } from './modules/auth/auth.module';
import { TrackingModule } from './modules/tracking/tracking.module';
import { CommissionModule } from './modules/commission/commission.module';
import { MarketingModule } from './modules/marketing/marketing.module';
import { ReportingModule } from './modules/reporting/reporting.module';
import { PaymentModule } from './modules/payment/payment.module';
import { CommunicationModule } from './modules/communication/communication.module';
import { FraudModule } from './modules/fraud/fraud.module';
import { IntegrationModule } from './modules/integration/integration.module';
import { PrismaModule } from './prisma/prisma.module';
import { HealthModule } from './modules/health/health.module';
import { AdminModule } from './modules/admin/admin.module';
import { KafkaModule } from './shared/kafka/kafka.module';

@Module({
  imports: [
    // Config
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    // Event Emitter
    EventEmitterModule.forRoot(),

    // Scheduler
    ScheduleModule.forRoot(),

    // Bull Queue
    BullModule.forRoot({
      redis: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379', 10),
        password: process.env.REDIS_PASSWORD,
      },
    }),

    // Database
    PrismaModule,

    // Business Modules
    AuthModule,
    AffiliateModule,
    AgentModule,
    TrackingModule,
    CommissionModule,
    MarketingModule,
    ReportingModule,
    PaymentModule,
    CommunicationModule,
    FraudModule,
    IntegrationModule,
    HealthModule,
    AdminModule,
    KafkaModule,
  ],
})
export class AppModule {}
