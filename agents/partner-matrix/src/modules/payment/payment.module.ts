import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { PaymentService } from './payment.service';
import { PaymentController } from './payment.controller';
import { PayoutController } from '../payout/payout.controller';
import { PayoutService } from './payout.service';
import { PayoutScheduler } from './payout.scheduler';
import { PayoutProcessor } from './payout.processor';

@Module({
  imports: [
    BullModule.registerQueue({
      name: 'payout-processing',
    }),
  ],
  controllers: [PaymentController, PayoutController],
  providers: [PaymentService, PayoutService, PayoutScheduler, PayoutProcessor],
  exports: [PaymentService, PayoutService],
})
export class PaymentModule {}
