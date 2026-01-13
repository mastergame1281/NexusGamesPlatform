import { Module, Global } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { KafkaService } from './kafka.service';
import { TransactionEventsHandler } from './handlers/transaction-events.handler';
import { AmlModule } from '../aml/aml.module';
import { RgModule } from '../responsible-gaming/rg.module';

@Global()
@Module({
  imports: [ConfigModule, AmlModule, RgModule],
  providers: [KafkaService, TransactionEventsHandler],
  exports: [KafkaService],
})
export class KafkaModule {}
