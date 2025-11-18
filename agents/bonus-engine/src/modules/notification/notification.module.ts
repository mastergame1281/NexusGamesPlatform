import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
// import { BullModule } from '@nestjs/bull';
import { NotificationService } from './notification.service';
// import { NotificationProcessor } from './notification.processor';
import { NotificationTemplate } from './entities/notification-template.entity';
import { NotificationLog } from './entities/notification-log.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([NotificationTemplate, NotificationLog]),
    // BullModule.registerQueue({
    //   name: 'notifications',
    // }),
  ],
  providers: [NotificationService], // NotificationProcessor removed temporarily
  exports: [NotificationService],
})
export class NotificationModule {}
