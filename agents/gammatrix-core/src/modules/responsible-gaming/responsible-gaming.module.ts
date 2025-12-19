import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { ResponsibleGamingController } from './responsible-gaming.controller';
import { GamstopController } from './controllers/gamstop.controller';
import { RealityCheckController } from './controllers/reality-check.controller';
import { PlayerLimitsController } from './controllers/player-limits.controller';
import { SelfExclusionController } from './controllers/self-exclusion.controller';
import { ActivityStatementService } from './services/activity-statement.service';
import { GamstopService } from './services/gamstop.service';
import { RealityCheckService } from './services/reality-check.service';
import { PlayerLimitsService } from './services/player-limits.service';
import { SelfExclusionService } from './services/self-exclusion.service';
import { GamstopMockProvider } from './providers/gamstop-mock.provider';
import { GamstopApiProvider } from './providers/gamstop-api.provider';
import { Transaction } from '../transaction/entities/transaction.entity';
import { GameRound } from '../betting/entities/game-round.entity';
import { Session } from '../session/entities/session.entity';
import { Player } from '../player/entities/player.entity';
import { Wallet } from '../wallet/entities/wallet.entity';
import { GamstopCheck } from './entities/gamstop-check.entity';
import { PlayerSession } from './entities/player-session.entity';
import { RealityCheck } from './entities/reality-check.entity';
import { PlayerLimit } from './entities/player-limit.entity';
import { LimitChangeRequest } from './entities/limit-change-request.entity';
import { SelfExclusion } from './entities/self-exclusion.entity';
import { ExclusionReversalRequest } from './entities/exclusion-reversal-request.entity';
import { AuditModule } from '../audit/audit.module';
import { GuardModule } from '../auth/guards/guard.module';
import { PlayerAccessGuard } from '../../common/guards/player-access.guard';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Transaction,
      GameRound,
      Session,
      Player,
      Wallet,
      GamstopCheck,
      PlayerSession,
      RealityCheck,
      PlayerLimit,
      LimitChangeRequest,
      SelfExclusion,
      ExclusionReversalRequest,
    ]),
    HttpModule,
    AuditModule,
    GuardModule,
  ],
  controllers: [
    ResponsibleGamingController,
    GamstopController,
    RealityCheckController,
    PlayerLimitsController,
    SelfExclusionController,
  ],
  providers: [
    ActivityStatementService,
    GamstopService,
    RealityCheckService,
    PlayerLimitsService,
    SelfExclusionService,
    GamstopMockProvider,
    GamstopApiProvider,
    PlayerAccessGuard,
  ],
  exports: [
    ActivityStatementService,
    GamstopService,
    RealityCheckService,
    PlayerLimitsService,
    SelfExclusionService,
  ],
})
export class ResponsibleGamingModule {}
