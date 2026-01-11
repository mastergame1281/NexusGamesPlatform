import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';

// Entities
import { ApprovalRule, WithdrawalApproval } from './entities';
import { Transaction } from '@modules/transactions/entities/transaction.entity';
import { KYCVerification } from '@modules/compliance/entities/kyc-verification.entity';
import { FraudCheck } from '@modules/fraud/entities/fraud-check.entity';

// Services
import {
  ApprovalEngineService,
  ApprovalQueueService,
  ApprovalStatsService,
  ApprovalActionsService,
} from './services';
import { PlayerContextBuilder } from './services/player-context.builder';
import { WithdrawalRuleEvaluator } from './services/withdrawal-rule.evaluator';
import { RiskAssessmentService } from './services/risk-assessment.service';

// Controllers
import { ApprovalQueueController, ApprovalRulesController } from './controllers';

// Handlers
import { WithdrawalApprovalHandler, SlaMonitorTask } from './handlers';

// External services
import { WalletsModule } from '@modules/wallets/wallets.module';
import { KafkaModule } from '@common/kafka/kafka.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ApprovalRule,
      WithdrawalApproval,
      Transaction,
      KYCVerification,
      FraudCheck,
    ]),
    EventEmitterModule.forRoot(),
    ScheduleModule.forRoot(),
    WalletsModule,
    forwardRef(() => KafkaModule),
  ],
  controllers: [
    ApprovalQueueController,
    ApprovalRulesController,
  ],
  providers: [
    PlayerContextBuilder,
    WithdrawalRuleEvaluator,
    RiskAssessmentService,
    ApprovalStatsService,
    ApprovalActionsService,
    ApprovalEngineService,
    ApprovalQueueService,
    WithdrawalApprovalHandler,
    SlaMonitorTask,
  ],
  exports: [
    ApprovalEngineService,
    ApprovalQueueService,
  ],
})
export class WithdrawalApprovalModule {}
