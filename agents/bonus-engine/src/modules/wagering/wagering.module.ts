import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WageringService } from './wagering.service';
import { WageringReconciliationService } from './wagering-reconciliation.service';
import { WageringController } from './wagering.controller';
import { WageringTransaction } from './entities/wagering-transaction.entity';
import { PlayerBonus } from '../bonus/entities/player-bonus.entity';
import { Bonus } from '../bonus/entities/bonus.entity';
import { DepositWagering } from '../bonus/entities/deposit-wagering.entity';
import { AbusePreventionModule } from '../abuse-prevention/abuse-prevention.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([WageringTransaction, PlayerBonus, Bonus, DepositWagering]),
    forwardRef(() => AbusePreventionModule),
    AuditModule,
  ],
  controllers: [WageringController],
  providers: [WageringService, WageringReconciliationService],
  exports: [WageringService, WageringReconciliationService],
})
export class WageringModule {}
