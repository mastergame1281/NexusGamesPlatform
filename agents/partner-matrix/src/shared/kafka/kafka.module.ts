import { Module, forwardRef } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { KafkaProducerService } from './kafka-producer.service';
import { KafkaConsumerService } from './kafka-consumer.service';
import { PrismaModule } from '../../prisma/prisma.module';
import { TrackingModule } from '../../modules/tracking/tracking.module';
import { CommissionModule } from '../../modules/commission/commission.module';
import { FraudModule } from '../../modules/fraud/fraud.module';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    forwardRef(() => TrackingModule),
    forwardRef(() => CommissionModule),
    forwardRef(() => FraudModule),
  ],
  providers: [KafkaProducerService, KafkaConsumerService],
  exports: [KafkaProducerService, KafkaConsumerService],
})
export class KafkaModule {}
