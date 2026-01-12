import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ConsentService } from './consent.service';
import { ConsentController } from './consent.controller';
import { MarketingConsent } from './entities/marketing-consent.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([MarketingConsent]),
    AuditModule,
    forwardRef(() => NotificationsModule),
  ],
  controllers: [ConsentController],
  providers: [ConsentService],
  exports: [ConsentService],
})
export class ConsentModule {}
