import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BonusService } from './bonus.service';
import { BonusResolver } from './bonus.resolver';
import { BonusSchedulerService } from './bonus-scheduler.service';
import { BonusTemplateService } from './bonus-template.service';
import { BonusTemplateResolver } from './bonus-template.resolver';
import { Bonus } from './entities/bonus.entity';
import { PlayerBonus } from './entities/player-bonus.entity';
import { BonusTemplate } from './entities/bonus-template.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Bonus, PlayerBonus, BonusTemplate])],
  providers: [
    BonusService,
    BonusResolver,
    BonusSchedulerService,
    BonusTemplateService,
    BonusTemplateResolver,
  ],
  exports: [BonusService, BonusTemplateService],
})
export class BonusModule {}
