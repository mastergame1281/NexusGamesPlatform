import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Transaction } from './entities/transaction.entity';
import { TransactionService } from './services/transaction.service';
import { TransactionsController, WithdrawalsController } from './transactions.controller';
import { FraudModule } from '@modules/fraud/fraud.module';
import { RoutingModule } from '@modules/routing/routing.module';
import { ProvidersModule } from '@modules/providers/providers.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Transaction]),
    FraudModule,
    RoutingModule,
    ProvidersModule,
  ],
  controllers: [TransactionsController, WithdrawalsController],
  providers: [TransactionService],
  exports: [TransactionService],
})
export class TransactionsModule {}
