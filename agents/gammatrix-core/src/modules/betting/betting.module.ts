import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BettingController } from './betting.controller';
import { BettingService } from './betting.service';
import { GameRound } from './entities/game-round.entity';
import { Bet } from './entities/bet.entity';
import { WalletModule } from '../wallet/wallet.module';
import { KafkaModule } from '../../shared/kafka/kafka.module';
import { GuardModule } from '../auth/guards/guard.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([GameRound, Bet]),
    WalletModule,
    KafkaModule,
    GuardModule,
  ],
  controllers: [BettingController],
  providers: [BettingService],
  exports: [BettingService],
})
export class BettingModule {}
