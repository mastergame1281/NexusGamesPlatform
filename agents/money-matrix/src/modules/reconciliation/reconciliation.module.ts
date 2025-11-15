import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Reconciliation } from './entities/reconciliation.entity';
import { Transaction } from '@modules/transactions/entities/transaction.entity';
import { PaymentProvider } from '@modules/providers/entities/provider.entity';
import { ReconciliationService } from './services/reconciliation.service';

@Module({
  imports: [TypeOrmModule.forFeature([Reconciliation, Transaction, PaymentProvider])],
  providers: [ReconciliationService],
  exports: [ReconciliationService],
})
export class ReconciliationModule {}
