import { Module, MiddlewareConsumer, NestModule, Inject } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { BullModule } from '@nestjs/bull';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { HttpModule } from '@nestjs/axios';
import { APP_GUARD } from '@nestjs/core';
import { DatabaseModule } from './shared/database/database.module';
import { KafkaModule } from './shared/kafka/kafka.module';
import { HealthModule } from './health/health.module';
import { TenantModule } from './modules/tenant/tenant.module';
import { ApiModule } from './modules/api/api.module';
import { ProvisioningModule } from './modules/provisioning/provisioning.module';
import { BillingModule } from './modules/billing/billing.module';
import { AdminModule } from './modules/admin/admin.module';
import { OnboardingModule } from './modules/onboarding/onboarding.module';
import { TenantResolverMiddleware } from './middleware/tenant-resolver.middleware';

// Auth Components
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { TenantValidationGuard } from './common/guards/tenant-validation.guard';
import { AuthServiceClient } from './clients/auth-service.client';
import { CircuitBreakerService } from './common/resilience/circuit-breaker.service';

@Module({
  imports: [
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
      timeout: 5000,
      maxRedirects: 5,
    }),

    ThrottlerModule.forRoot([{
      ttl: 60000,
      limit: 100,
    }]),
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => ({
        redis: {
          host: config.get('REDIS_HOST', 'localhost'),
          port: config.get('REDIS_PORT', 6379),
          password: config.get('REDIS_PASSWORD'),
        },
      }),
      inject: [ConfigService],
    }),
    DatabaseModule,
    KafkaModule,
    HealthModule,
    TenantModule,
    ApiModule,
    ProvisioningModule,
    BillingModule,
    AdminModule,
    OnboardingModule,
  ],
  providers: [
    // Middleware as provider for manual injection (bytenode compatibility)
    TenantResolverMiddleware,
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
    {
      provide: APP_GUARD,
      useClass: PermissionsGuard,
    },
    // Global Tenant Validation Guard
    {
      provide: APP_GUARD,
      useClass: TenantValidationGuard,
    },
  ],
})
export class AppModule implements NestModule {
  @Inject() private readonly tenantResolver: TenantResolverMiddleware;

  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply((req: any, res: any, next: any) => this.tenantResolver.use(req, res, next))
      .forRoutes('*');
  }
}
