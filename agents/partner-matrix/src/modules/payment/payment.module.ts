import { Module } from '@nestjs/common';
import { PaymentService } from './payment.service';
import { PaymentController } from './payment.controller';
import { PayoutController } from '../payout/payout.controller';

@Module({
  controllers: [PaymentController, PayoutController],
  providers: [PaymentService],
  exports: [PaymentService],
})
export class PaymentModule {}
