import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { SeamlessWalletController } from './seamless-wallet.controller';
import { SeamlessWalletService } from './seamless-wallet.service';
import { PlayerMappingService } from './player-mapping.service';
import { GscCallbackAuthGuard } from './callback-auth.guard';
import { GscTransaction } from '../entities/gsc-transaction.entity';
import { GscPlayerMapping } from '../entities/gsc-player-mapping.entity';
import { AggregatorModule } from '../aggregator/aggregator.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([GscTransaction, GscPlayerMapping]),
    ConfigModule,
    AggregatorModule
  ],
  controllers: [SeamlessWalletController],
  providers: [
    SeamlessWalletService,
    PlayerMappingService,
    GscCallbackAuthGuard
  ],
  exports: [
    SeamlessWalletService,
    PlayerMappingService
  ]
})
export class CallbackModule {}
