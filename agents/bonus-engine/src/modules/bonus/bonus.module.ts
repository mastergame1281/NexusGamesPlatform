import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BonusService } from './bonus.service';
import { BonusSchedulerService } from './bonus-scheduler.service';
import { BonusTemplateService } from './bonus-template.service';
import { BonusController } from './bonus.controller';
import { PlayerEventsHandler } from './handlers/player-events.handler';
import { Bonus } from './entities/bonus.entity';
import { PlayerBonus } from './entities/player-bonus.entity';
import { BonusTemplate } from './entities/bonus-template.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Bonus, PlayerBonus, BonusTemplate])],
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
