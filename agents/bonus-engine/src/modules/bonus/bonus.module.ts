import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BonusService } from './bonus.service';
import { BonusSchedulerService } from './bonus-scheduler.service';
import { BonusTemplateService } from './bonus-template.service';
import { BonusController } from './bonus.controller';
import { PlayerEventsHandler } from './handlers/player-events.handler';
import { Bonus } from './entities/bonus.entity';
import { PlayerBonus } from './entities/player-bonus.entity';
import { BonusTemplate } from './entities/bonus-template.entity';
import { DepositWagering } from './entities/deposit-wagering.entity';
import { BonusConsumptionLog } from './entities/bonus-consumption-log.entity';
import { AbusePreventionModule } from '../abuse-prevention/abuse-prevention.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Bonus, PlayerBonus, BonusTemplate, DepositWagering, BonusConsumptionLog]),
    forwardRef(() => AbusePreventionModule),
    AuditModule,
  ],
  controllers: [BonusController],
  providers: [
    BonusService,
    BonusSchedulerService,
    BonusTemplateService,
    PlayerEventsHandler,
  ],
  exports: [BonusService, BonusTemplateService],
})
export class BonusModule {}
