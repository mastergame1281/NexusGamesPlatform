import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

// Entities
import { ProviderHealthMetrics } from './entities/provider-health-metrics.entity';
import { CircuitBreakerState } from './entities/circuit-breaker-state.entity';
import { HealthAlert } from './entities/health-alert.entity';
import { PaymentProvider } from '@modules/providers/entities/provider.entity';
import { Transaction } from '@modules/transactions/entities/transaction.entity';

// Services
import { HealthMetricsService } from './services/health-metrics.service';
import { CircuitBreakerService } from './services/circuit-breaker.service';
import { HealthAlertService } from './services/health-alert.service';

// Controllers
import { ProviderHealthController } from './controllers/provider-health.controller';

// Gateway - disabled until websocket deps installed
// import { HealthGateway } from './gateways/health.gateway';

// Common modules
import { KafkaModule } from '@common/kafka/kafka.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ProviderHealthMetrics,
      CircuitBreakerState,
      HealthAlert,
      PaymentProvider,
      Transaction,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    KafkaModule,
  ],
  controllers: [ProviderHealthController],
  providers: [
    HealthMetricsService,
    CircuitBreakerService,
    HealthAlertService,
    // HealthGateway, // Disabled until websocket deps installed
  ],
  exports: [
    HealthMetricsService,
    CircuitBreakerService,
    HealthAlertService,
  ],
})
export class ProviderHealthModule {}
