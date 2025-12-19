import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotificationService } from './notification.service';
import { NotificationTemplate } from './entities/notification-template.entity';
import { NotificationLog } from './entities/notification-log.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([NotificationTemplate, NotificationLog]),
  ],
  providers: [NotificationService],
  exports: [NotificationService],
})
export class NotificationModule {}
