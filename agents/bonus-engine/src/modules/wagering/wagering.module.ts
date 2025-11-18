import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WageringService } from './wagering.service';
import { WageringTransaction } from './entities/wagering-transaction.entity';
import { PlayerBonus } from '../bonus/entities/player-bonus.entity';
import { Bonus } from '../bonus/entities/bonus.entity';

@Module({
  imports: [TypeOrmModule.forFeature([WageringTransaction, PlayerBonus, Bonus])],
  providers: [WageringService],
  exports: [WageringService],
})
export class WageringModule {}
