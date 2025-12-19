import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';

// Entities
import { PlayerLimit } from './entities/player-limit.entity';
import { PlayerFraudProfile } from './entities/player-fraud-profile.entity';
import { Transaction } from '@modules/transactions/entities/transaction.entity';

// Services
import { PlayerLimitsService } from './services/player-limits.service';
import { PlayerFraudProfileService } from './services/player-fraud-profile.service';
import { TransactionManagementService } from './services/transaction-management.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PlayerLimit,
      PlayerFraudProfile,
      Transaction,
    ]),
    EventEmitterModule.forRoot(),
  ],
  providers: [
    PlayerLimitsService,
    PlayerFraudProfileService,
    TransactionManagementService,
  ],
  exports: [
    PlayerLimitsService,
    PlayerFraudProfileService,
    TransactionManagementService,
  ],
})
export class PlayerLimitsModule {}
