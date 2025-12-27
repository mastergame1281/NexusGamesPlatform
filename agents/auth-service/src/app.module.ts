import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';

// Guards
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { TenantValidationGuard } from './common/guards/tenant-validation.guard';

// Modules
import { IdentityModule } from './modules/identity/identity.module';
import { TokenModule } from './modules/token/token.module';
import { SessionModule } from './modules/session/session.module';
import { RbacModule } from './modules/rbac/rbac.module';
import { ProvidersModule } from './modules/providers/providers.module';
import { OauthModule } from './modules/oauth/oauth.module';
import { MfaModule } from './modules/mfa/mfa.module';
import { TenantModule } from './modules/tenant/tenant.module';
import { AuditModule } from './modules/audit/audit.module';
import { InternalModule } from './modules/internal/internal.module';
import { AdminModule } from './modules/admin/admin.module';
import { ReconciliationModule } from './modules/reconciliation/reconciliation.module';
import { KycModule } from './modules/kyc/kyc.module';
import { SecurityModule } from './modules/security/security.module';
import { SecurityAuditModule } from './modules/security-audit/security-audit.module';

// Config
import { databaseConfig } from './config/database.config';
import { redisConfig } from './config/redis.config';

// Controllers
import { HealthController } from './health.controller';

@Module({
  imports: [
    // Configuration
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
    }),

    // Database
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: databaseConfig,
    }),

    // JWT
    JwtModule.registerAsync({
      global: true,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: config.get<string>('JWT_ACCESS_EXPIRY', '15m'),
        },
      }),
    }),

    // Passport
    PassportModule.register({ defaultStrategy: 'jwt' }),

    // Security module (must be first for global guards/interceptors)
    SecurityModule,

    // Feature modules
    IdentityModule,
    TokenModule,
    SessionModule,
    RbacModule,
    ProvidersModule,
    OauthModule.forRoot(),
    MfaModule,
    TenantModule,
    AuditModule,
    InternalModule,
    AdminModule,
    ReconciliationModule,
    KycModule,
    SecurityAuditModule,
  ],
  controllers: [HealthController],
  providers: [
    // Global JWT Authentication Guard (must run first to populate request.user)
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    // Global Tenant Validation Guard (runs after JWT auth, requires request.user)
    {
      provide: APP_GUARD,
      useClass: TenantValidationGuard,
    },
  ],
})
export class AppModule {}
