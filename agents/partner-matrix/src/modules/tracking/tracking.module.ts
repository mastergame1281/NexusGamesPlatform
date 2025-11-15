import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { TrackingService } from './tracking.service';
import { AttributionService } from './attribution.service';
import { TrackingController } from './tracking.controller';
import { ClickTrackingService } from './click-tracking.service';
import { ImpressionTrackingService } from './impression-tracking.service';

@Module({
  imports: [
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
