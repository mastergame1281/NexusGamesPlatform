import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';

// Entities
import { Reconciliation } from './entities/reconciliation.entity';
import { ReconciliationBatch } from './entities/reconciliation-batch.entity';
import { ReconciliationRecord } from './entities/reconciliation-record.entity';
import { Discrepancy } from './entities/discrepancy.entity';
import { Transaction } from '@modules/transactions/entities/transaction.entity';
import { PaymentProvider } from '@modules/providers/entities/provider.entity';

// Services
import { ReconciliationService } from './services/reconciliation.service';
import { ReconciliationBatchService } from './services/reconciliation-batch.service';
import { MatchingService } from './services/matching.service';
import { MatchConfidenceCalculator } from './services/match-confidence.service';
import { DiscrepancyService } from './services/discrepancy.service';
import { DiscrepancyFactory } from './services/discrepancy-factory.service';
import { StuckFundsService } from './services/stuck-funds.service';

// Schedulers
import { StuckFundsReconciliationScheduler } from './schedulers/stuck-funds-reconciliation.scheduler';

// Parsers
import { ParserFactory } from './parsers/parser-factory';

// Controllers
import { ReconciliationController } from './controllers/reconciliation.controller';
import { StuckFundsAdminController } from './controllers/stuck-funds-admin.controller';

// External modules
import { KafkaModule } from '@common/kafka/kafka.module';
import { ProvidersModule } from '@modules/providers/providers.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Reconciliation,
      ReconciliationBatch,
      ReconciliationRecord,
      Discrepancy,
      Transaction,
      PaymentProvider,
    ]),
    EventEmitterModule.forRoot(),
    ScheduleModule.forRoot(),
    KafkaModule,
    ProvidersModule,
  ],
  controllers: [ReconciliationController, StuckFundsAdminController],
  providers: [
    MatchConfidenceCalculator,
    DiscrepancyFactory,
    ReconciliationService,
    ReconciliationBatchService,
    MatchingService,
    DiscrepancyService,
    ParserFactory,
    StuckFundsService,
    StuckFundsReconciliationScheduler,
  ],
  exports: [
    ReconciliationService,
    ReconciliationBatchService,
    MatchingService,
    DiscrepancyService,
    ParserFactory,
    StuckFundsService,
  ],
})
export class ReconciliationModule {}
