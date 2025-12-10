import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { HttpModule } from '@nestjs/axios';
import { ReportingService } from './reporting.service';
import { DashboardService } from './dashboard.service';
import { AnalyticsService } from './analytics.service';
import { ReportingController } from './reporting.controller';
import { AnalyticsController } from './analytics.controller';
import { AuthServiceClient } from '../../clients/auth-service.client';
import { CircuitBreakerService } from '../../common/resilience/circuit-breaker.service';

@Module({
  imports: [
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get('JWT_SECRET', 'nexusgames-secret-key-2024'),
        signOptions: { expiresIn: '15m' },
      }),
    }),
    HttpModule.register({
      timeout: 5000,
      maxRedirects: 5,
    }),
  ],
  controllers: [ReportingController, AnalyticsController],
  providers: [ReportingService, DashboardService, AnalyticsService, AuthServiceClient, CircuitBreakerService],
  exports: [ReportingService, DashboardService, AnalyticsService],
})
export class ReportingModule {}
