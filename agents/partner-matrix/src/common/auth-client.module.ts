import { Module, Global } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { HttpModule } from '@nestjs/axios';
import { AuthServiceClient } from '../clients/auth-service.client';
import { CircuitBreakerService } from './resilience/circuit-breaker.service';

@Global()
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
  providers: [AuthServiceClient, CircuitBreakerService],
  exports: [AuthServiceClient, CircuitBreakerService, JwtModule],
})
export class AuthClientModule {}
