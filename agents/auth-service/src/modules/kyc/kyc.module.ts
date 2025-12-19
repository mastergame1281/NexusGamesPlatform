import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { KycVerification } from './entities/kyc-verification.entity';
import { KycDocument } from './entities/kyc-document.entity';
import { KycService } from './services/kyc.service';
import { KycController } from './controllers/kyc.controller';
import { KycWebhookController } from './controllers/kyc-webhook.controller';
import { JumioProvider } from './providers/jumio.provider';
import { MockKycProvider } from './providers/mock-kyc.provider';
import { AuditModule } from '../audit/audit.module';

/**
 * KYC Module
 * Handles Know Your Customer verification processes
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([KycVerification, KycDocument]),
    ConfigModule,
    AuditModule,
  ],
  controllers: [KycController, KycWebhookController],
  providers: [
    KycService,
    JumioProvider,
    MockKycProvider,
    {
      provide: 'KYC_PROVIDER',
      useFactory: (
        config: ConfigService,
        jumioProvider: JumioProvider,
        mockProvider: MockKycProvider,
      ) => {
        const providerName = config.get<string>('KYC_PROVIDER', 'mock');

        switch (providerName) {
          case 'jumio':
            if (jumioProvider.isConfigured()) {
              return jumioProvider;
            }
            console.warn('Jumio provider not configured, falling back to Mock');
            return mockProvider;
          case 'onfido':
            // TODO: Implement Onfido provider
            console.warn('Onfido provider not implemented, falling back to Mock');
            return mockProvider;
          case 'shufti-pro':
            // TODO: Implement Shufti Pro provider
            console.warn('Shufti Pro provider not implemented, falling back to Mock');
            return mockProvider;
          case 'mock':
          default:
            return mockProvider;
        }
      },
      inject: [ConfigService, JumioProvider, MockKycProvider],
    },
  ],
  exports: [KycService],
})
export class KycModule {}
