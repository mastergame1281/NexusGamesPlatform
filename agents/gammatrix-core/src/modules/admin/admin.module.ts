import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminController } from './admin.controller';
import { DashboardService } from './dashboard.service';
import { Player } from '../player/entities/player.entity';
import { Transaction } from '../transaction/entities/transaction.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Player, Transaction]),
  ],
  controllers: [AdminController],
  providers: [DashboardService],
  exports: [DashboardService],
})
export class AdminModule {}
