import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { BullModule } from '@nestjs/bull';
import { ScheduleModule } from '@nestjs/schedule';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { HttpModule } from '@nestjs/axios';
import { APP_GUARD } from '@nestjs/core';

// Modules
import { AffiliateModule } from './modules/affiliate/affiliate.module';
import { AgentModule } from './modules/agent/agent.module';
import { AuthModule } from './modules/auth/auth.module';
import { TrackingModule } from './modules/tracking/tracking.module';
import { PostbackModule } from './modules/postback/postback.module';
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
import { InternalModule } from './modules/internal/internal.module';
import { AuditModule } from './modules/audit/audit.module';
import { TierModule } from './modules/tier/tier.module';
// import { SecurityAuditModule } from './modules/security-audit/security-audit.module'; // TODO: Re-enable after fixing libs path in Dockerfile

// Auth Components
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { AuthServiceClient } from './clients/auth-service.client';
import { CircuitBreakerService } from './common/resilience/circuit-breaker.service';

@Module({
  imports: [
    // Config
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    // JWT Module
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

    // HTTP Module (required for AuthServiceClient)
    HttpModule.register({
      global: true,
      timeout: 5000,
      maxRedirects: 5,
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
    PostbackModule,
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
    InternalModule,
    AuditModule,
    TierModule,
    // SecurityAuditModule, // TODO: Re-enable after fixing libs path in Dockerfile
  ],
  providers: [
    // Auth Infrastructure
    AuthServiceClient,
    CircuitBreakerService,
    // Global Guards
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule {}
