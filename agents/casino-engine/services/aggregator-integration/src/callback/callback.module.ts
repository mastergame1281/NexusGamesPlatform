import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { HttpModule } from '@nestjs/axios';
import { SeamlessWalletController } from './seamless-wallet.controller';
import { SeamlessWalletService } from './seamless-wallet.service';
import { PlayerMappingService } from './player-mapping.service';
import { GscCallbackAuthGuard } from './callback-auth.guard';
import { GscTransactionValidator } from './gsc-transaction.validator';
import { WalletLockService } from './wallet-lock.service';
import { GscTransaction } from '../entities/gsc-transaction.entity';
import { GscPlayerMapping } from '../entities/gsc-player-mapping.entity';
import { AggregatorModule } from '../aggregator/aggregator.module';
import { SessionModule } from '../session/session.module';
import { BettingClient } from '../clients/betting.client';
import { GscWalletClient } from '../clients/gsc-wallet.client';

@Module({
  imports: [
    TypeOrmModule.forFeature([GscTransaction, GscPlayerMapping]),
    ConfigModule,
    HttpModule,
    SessionModule,
    AggregatorModule
  ],
  controllers: [SeamlessWalletController],
  providers: [
    SeamlessWalletService,
    PlayerMappingService,
    GscCallbackAuthGuard,
    GscWalletClient,
    GscTransactionValidator,
    WalletLockService,
    BettingClient
  ],
  exports: [
    SeamlessWalletService,
    PlayerMappingService,
    GscWalletClient,
    GscTransactionValidator,
    BettingClient
  ]
})
export class CallbackModule {}
