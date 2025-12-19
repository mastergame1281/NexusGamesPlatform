import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WageringService } from './wagering.service';
import { WageringTransaction } from './entities/wagering-transaction.entity';
import { PlayerBonus } from '../bonus/entities/player-bonus.entity';
import { Bonus } from '../bonus/entities/bonus.entity';
import { AbusePreventionModule } from '../abuse-prevention/abuse-prevention.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([WageringTransaction, PlayerBonus, Bonus]),
    forwardRef(() => AbusePreventionModule),
  ],
  providers: [WageringService],
  exports: [WageringService],
})
export class WageringModule {}
