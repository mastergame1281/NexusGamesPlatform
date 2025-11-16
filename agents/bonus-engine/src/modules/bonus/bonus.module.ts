import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BonusService } from './bonus.service';
import { BonusResolver } from './bonus.resolver';
import { Bonus } from './entities/bonus.entity';
import { PlayerBonus } from './entities/player-bonus.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Bonus, PlayerBonus])],
  providers: [BonusService, BonusResolver],
  exports: [BonusService],
})
export class BonusModule {}
