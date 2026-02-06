import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { SmsService } from './sms.service';
import { SmsController } from './sms.controller';
import { TwilioSmsProvider } from './providers/twilio.provider';
import { AwsSnsProvider } from './providers/aws-sns.provider';
import { SmsProviderFactory } from './providers/sms-provider.factory';
import { AuditModule } from '../../audit/audit.module';

@Module({
  imports: [ConfigModule, AuditModule],
  controllers: [SmsController],
  providers: [
    TwilioSmsProvider,
    AwsSnsProvider,
    SmsProviderFactory,
    SmsService,
  ],
  exports: [SmsService, SmsProviderFactory],
})
export class SmsModule {}
