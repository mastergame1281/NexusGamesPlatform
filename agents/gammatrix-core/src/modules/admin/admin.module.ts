import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { DashboardService } from './dashboard.service';
import { Player } from '../player/entities/player.entity';
import { Wallet } from '../wallet/entities/wallet.entity';
import { Transaction } from '../transaction/entities/transaction.entity';
import { Admin } from '../auth/entities/admin.entity';
import { AuditLog } from '../audit/entities/audit-log.entity';
import { WalletModule } from '../wallet/wallet.module';
import { GuardModule } from '../auth/guards/guard.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Player, Wallet, Transaction, Admin, AuditLog]),
    forwardRef(() => WalletModule),
    GuardModule,
  ],
  controllers: [AdminController],
  providers: [AdminService, DashboardService],
  exports: [AdminService, DashboardService],
})
export class AdminModule {}
