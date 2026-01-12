import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';

// Controllers
import { KycController } from './kyc.controller';

// Services
import { KycService } from './kyc.service';

// Providers
import { MockKycProvider } from './providers/mock-kyc.provider';

// Entities
import { KycVerification } from './entities/kyc-verification.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([KycVerification]),
    HttpModule.register({
      timeout: 30000,
      maxRedirects: 5,
    }),
  ],
  controllers: [KycController],
  providers: [
    KycService,
    MockKycProvider,
    // Additional providers would be added here
  ],
  exports: [KycService],
})
export class KycModule {}
