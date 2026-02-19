import { Module, Global, forwardRef } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { KafkaProducerService } from './kafka-producer.service';
import { KafkaConsumerService } from './kafka-consumer.service';
import { PlayerLimitsModule } from '@modules/player-limits/player-limits.module';
import { WithdrawalApprovalModule } from '@modules/withdrawal-approval/withdrawal-approval.module';

@Global()
@Module({
  imports: [
    ConfigModule,
    forwardRef(() => PlayerLimitsModule),
    forwardRef(() => WithdrawalApprovalModule),
  ],
  providers: [KafkaProducerService, KafkaConsumerService],
  exports: [KafkaProducerService, KafkaConsumerService],
})
export class KafkaModule {}
