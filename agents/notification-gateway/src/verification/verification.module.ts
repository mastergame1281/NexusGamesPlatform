import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

import { VerificationService } from './verification.service';
import { TwilioVerifyService } from './twilio-verify.service';
import { VerificationController } from './verification.controller';
import { VerificationAttempt } from './entities/verification-attempt.entity';
import { VerifiedContact } from './entities/verified-contact.entity';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([VerificationAttempt, VerifiedContact]),
    AuditModule,
  ],
  controllers: [VerificationController],
  providers: [VerificationService, TwilioVerifyService],
  exports: [VerificationService],
})
export class VerificationModule {}
