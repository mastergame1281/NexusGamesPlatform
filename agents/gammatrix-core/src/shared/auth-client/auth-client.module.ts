import { Global, Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { AuthServiceClient } from '../../clients/auth-service.client';
import { CircuitBreakerService } from '../../common/resilience/circuit-breaker.service';

/**
 * Global module that provides AuthServiceClient and CircuitBreakerService
 * to all modules in the application.
 *
 * This is required because:
 * 1. JwtAuthCentralizedGuard is registered as a global APP_GUARD
 * 2. JwtAuthCentralizedGuard depends on AuthServiceClient
 * 3. When NestJS instantiates the guard for each module context,
 *    it needs AuthServiceClient to be available in that context
 *
 * By making this module @Global(), AuthServiceClient is available everywhere.
 */
@Global()
@Module({
  imports: [
    HttpModule.register({
      timeout: 15000,
      maxRedirects: 5,
    }),
  ],
  providers: [
    AuthServiceClient,
    CircuitBreakerService,
  ],
  exports: [
    AuthServiceClient,
    CircuitBreakerService,
    HttpModule,
  ],
})
export class AuthClientModule {}
