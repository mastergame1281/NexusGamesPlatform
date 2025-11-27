import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { HttpModule } from '@nestjs/axios';
import { TrackingService } from './tracking.service';
import { AttributionService } from './attribution.service';
import { TrackingController } from './tracking.controller';
import { ClickTrackingService } from './click-tracking.service';
import { ImpressionTrackingService } from './impression-tracking.service';
import { PostbackService } from './postback.service';
import { PrismaModule } from '../../prisma/prisma.module';

@Module({
  imports: [
    PrismaModule,
    HttpModule,
    BullModule.registerQueue({
      name: 'tracking',
    }),
    BullModule.registerQueue({
      name: 'postback',
    }),
  ],
  controllers: [TrackingController],
  providers: [
    TrackingService,
    AttributionService,
    ClickTrackingService,
    ImpressionTrackingService,
    PostbackService,
  ],
  exports: [TrackingService, AttributionService, PostbackService],
})
export class TrackingModule {}
