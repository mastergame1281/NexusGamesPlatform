import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { HttpModule } from '@nestjs/axios';
import { PrismaModule } from '../../prisma/prisma.module';
import { PostbackSenderService } from './services/postback-sender.service';
import { PostbackConfigService } from './services/postback-config.service';
import { PostbackProcessor } from './processors/postback.processor';
import { ConversionEventListener } from './listeners/conversion-event.listener';
import { PostbackController } from './controllers/postback.controller';
import { AdminPostbackController } from './controllers/admin-postback.controller';
import { WhiteLabelClient } from '../../clients/white-label.client';

@Module({
  imports: [
    PrismaModule,
    HttpModule,
    BullModule.registerQueue({
      name: 'postback',
    }),
  ],
  controllers: [PostbackController, AdminPostbackController],
  providers: [
    PostbackSenderService,
    PostbackConfigService,
    PostbackProcessor,
    ConversionEventListener,
    WhiteLabelClient,
  ],
  exports: [PostbackSenderService, PostbackConfigService],
})
export class PostbackModule {}
