import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { HttpModule } from '@nestjs/axios';
import { TrackingService } from './tracking.service';
import { AttributionService } from './attribution.service';
import { TrackingController } from './tracking.controller';
import { ClickTrackingService } from './click-tracking.service';
import { ImpressionTrackingService } from './impression-tracking.service';
import { PrismaModule } from '../../prisma/prisma.module';

@Module({
  imports: [
    PrismaModule,
    HttpModule,
    BullModule.registerQueue({
      name: 'tracking',
    }),
  ],
  controllers: [TrackingController],
  providers: [
    TrackingService,
    AttributionService,
    ClickTrackingService,
    ImpressionTrackingService,
  ],
  exports: [TrackingService, AttributionService],
})
export class TrackingModule {}
