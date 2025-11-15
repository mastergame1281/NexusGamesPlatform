import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { KYCVerification } from './entities/kyc-verification.entity';
import { KYCService } from './services/kyc.service';

@Module({
  imports: [TypeOrmModule.forFeature([KYCVerification])],
  providers: [KYCService],
  exports: [KYCService],
})
export class ComplianceModule {}
