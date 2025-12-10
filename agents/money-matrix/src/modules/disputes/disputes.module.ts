import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

// Entities
import { Dispute } from './entities/dispute.entity';
import { DisputeEvidence } from './entities/dispute-evidence.entity';
import { DisputeComment } from './entities/dispute-comment.entity';
import { DisputeTimeline } from './entities/dispute-timeline.entity';
import { Transaction } from '@modules/transactions/entities/transaction.entity';

// Services
import { DisputeService } from './services/dispute.service';
import { EvidenceService } from './services/evidence.service';
import { CommentService } from './services/comment.service';
import { SlaMonitorService } from './services/sla-monitor.service';

// Controllers
import { DisputeController } from './controllers/dispute.controller';

// Common modules
import { KafkaModule } from '@common/kafka/kafka.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Dispute,
      DisputeEvidence,
      DisputeComment,
      DisputeTimeline,
      Transaction,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    KafkaModule,
  ],
  controllers: [DisputeController],
  providers: [
    DisputeService,
    EvidenceService,
    CommentService,
    SlaMonitorService,
  ],
  exports: [
    DisputeService,
    EvidenceService,
    CommentService,
    SlaMonitorService,
  ],
})
export class DisputesModule {}
