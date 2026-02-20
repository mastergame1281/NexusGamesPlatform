import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PlayerService } from './player.service';
import { PlayerController } from './player.controller';
import { Player } from './entities/player.entity';
import { Wallet } from '../wallet/entities/wallet.entity';
import { Transaction } from '../transaction/entities/transaction.entity';
import { GuardModule } from '../auth/guards/guard.module';
import { PlayerAccessGuard } from '../../common/guards/player-access.guard';
import { SessionModule } from '../session/session.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Player, Wallet, Transaction]),
    GuardModule,
    SessionModule,
  ],
  providers: [PlayerService, PlayerAccessGuard],
  controllers: [PlayerController],
  exports: [PlayerService, PlayerAccessGuard],
})
export class PlayerModule {}
