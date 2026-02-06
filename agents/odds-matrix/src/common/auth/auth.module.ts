import { Global, Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { AuthServiceClient } from '../../clients/auth-service.client';
import { CircuitBreakerService } from '../resilience/circuit-breaker.service';

@Global()
@Module({
  imports: [
    HttpModule.register({
      timeout: 15000,
      maxRedirects: 5,
    }),
  ],
  providers: [AuthServiceClient, CircuitBreakerService],
  exports: [AuthServiceClient, CircuitBreakerService],
})
export class AuthModule {}
