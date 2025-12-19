import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AbusePreventionService } from './abuse-prevention.service';
import { AbuseFlag } from './entities/abuse-flag.entity';
import { PlayerBonus } from '../bonus/entities/player-bonus.entity';
import { Bonus } from '../bonus/entities/bonus.entity';
import { WageringTransaction } from '../wagering/entities/wagering-transaction.entity';
import { BonusModule } from '../bonus/bonus.module';
import { WageringModule } from '../wagering/wagering.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AbuseFlag,
      PlayerBonus,
      Bonus,
      WageringTransaction,
    ]),
    forwardRef(() => BonusModule),
    forwardRef(() => WageringModule),
  ],
  providers: [AbusePreventionService],
  exports: [AbusePreventionService],
})
export class AbusePreventionModule {}
