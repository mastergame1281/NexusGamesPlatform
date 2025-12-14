import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

// Entities
import {
  RoutingDecision,
  RoutingRule,
  OrchestrationState,
} from './entities';
import { Transaction } from '@modules/transactions/entities/transaction.entity';
import { PaymentProvider } from '@modules/providers/entities/provider.entity';

// Services
import {
  RoutingEngineService,
  FailoverService,
  PaymentOrchestratorService,
  AuditLoggerService,
} from './services';

// Controllers
import { OrchestrationController } from './controllers/orchestration.controller';
import { RoutingRulesController } from './controllers/routing-rules.controller';

// External Modules
import { ProvidersModule } from '@modules/providers/providers.module';
import { ProviderHealthModule } from '@modules/provider-health/provider-health.module';
import { KafkaModule } from '@common/kafka/kafka.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      RoutingDecision,
      RoutingRule,
      OrchestrationState,
      Transaction,
      PaymentProvider,
    ]),
    ProvidersModule,
    ProviderHealthModule,
    KafkaModule,
  ],
  controllers: [
    OrchestrationController,
    RoutingRulesController,
  ],
  providers: [
    RoutingEngineService,
    FailoverService,
    PaymentOrchestratorService,
    AuditLoggerService,
  ],
  exports: [
    PaymentOrchestratorService,
    RoutingEngineService,
    FailoverService,
    AuditLoggerService,
  ],
})
export class PaymentOrchestrationModule {}
