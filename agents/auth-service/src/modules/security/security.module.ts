import { Module, Global } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_INTERCEPTOR, APP_GUARD } from '@nestjs/core';

// Services
import { EncryptionService } from './services/encryption.service';
import { HashingService } from './services/hashing.service';
import { TokenBlacklistService } from './services/token-blacklist.service';

// Guards
import { RateLimitGuard } from './guards/rate-limit.guard';

// Interceptors
import { SecurityHeadersInterceptor } from './interceptors/security-headers.interceptor';

/**
 * Security Module
 *
 * Implements ISO 27001 and PCI DSS security controls:
 * - ISO 27001 A.9: Access Control
 * - ISO 27001 A.10: Cryptography
 * - ISO 27001 A.12: Operations Security
 * - ISO 27001 A.14: System Security
 * - PCI DSS Requirement 3: Protect stored cardholder data
 * - PCI DSS Requirement 4: Encrypt transmission of cardholder data
 * - PCI DSS Requirement 6: Develop secure systems
 * - PCI DSS Requirement 10: Track and monitor access
 *
 * @Global - Makes security services available throughout the application
 */
@Global()
@Module({
  imports: [ConfigModule],
  providers: [
    // Core security services
    EncryptionService,
    HashingService,
    TokenBlacklistService,

    // Guards
    RateLimitGuard,
    {
      provide: APP_GUARD,
      useClass: RateLimitGuard,
    },

    // Interceptors
    SecurityHeadersInterceptor,
    {
      provide: APP_INTERCEPTOR,
      useClass: SecurityHeadersInterceptor,
    },
  ],
  exports: [
    EncryptionService,
    HashingService,
    TokenBlacklistService,
    RateLimitGuard,
    SecurityHeadersInterceptor,
  ],
})
export class SecurityModule {}
