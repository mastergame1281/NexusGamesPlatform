import { Module } from '@nestjs/common';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './services/payments.service';
import { TransactionsModule } from '@modules/transactions/transactions.module';
import { ProvidersModule } from '@modules/providers/providers.module';
import { WalletsModule } from '@modules/wallets/wallets.module';
import { KafkaModule } from '@common/kafka/kafka.module';

@Module({
  imports: [TransactionsModule, ProvidersModule, WalletsModule, KafkaModule],
  controllers: [PaymentsController],
  providers: [PaymentsService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
