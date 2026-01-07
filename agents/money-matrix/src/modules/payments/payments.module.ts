import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './services/payments.service';
import { Pay2LocalStatusScheduler } from './services/pay2local-status.scheduler';
import { APayStatusScheduler } from './services/apay-status.scheduler';
import { TransactionsModule } from '@modules/transactions/transactions.module';
import { ProvidersModule } from '@modules/providers/providers.module';
import { WalletsModule } from '@modules/wallets/wallets.module';
import { KafkaModule } from '@common/kafka/kafka.module';
import { Transaction } from '@modules/transactions/entities/transaction.entity';
import { ClientsModule } from '@clients/clients.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Transaction]),
    ScheduleModule.forRoot(),
    TransactionsModule,
    ProvidersModule,
    WalletsModule,
    KafkaModule,
    ClientsModule,
  ],
  controllers: [PaymentsController],
  providers: [PaymentsService, Pay2LocalStatusScheduler, APayStatusScheduler],
  exports: [PaymentsService],
})
export class PaymentsModule {}
