import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FraudCheck } from './entities/fraud-check.entity';
import { Transaction } from '@modules/transactions/entities/transaction.entity';
import { FraudService } from './services/fraud.service';

@Module({
  imports: [TypeOrmModule.forFeature([FraudCheck, Transaction])],
  providers: [FraudService],
  exports: [FraudService],
})
export class FraudModule {}
