import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { ReconciliationController } from './reconciliation.controller';
import { ReconciliationService } from './reconciliation.service';
import { ReconciliationScheduler } from './reconciliation.scheduler';
import { GscTransaction } from '../entities/gsc-transaction.entity';
import { AggregatorModule } from '../aggregator/aggregator.module';
import { CallbackModule } from '../callback/callback.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([GscTransaction]),
    ConfigModule,
    AggregatorModule,
    forwardRef(() => CallbackModule),
  ],
  controllers: [ReconciliationController],
  providers: [
    ReconciliationService,
    ReconciliationScheduler
  ],
  exports: [
    ReconciliationService,
    ReconciliationScheduler
  ]
})
export class ReconciliationModule {}
