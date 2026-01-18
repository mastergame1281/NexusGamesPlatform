import { Module, Global, forwardRef } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { KafkaService } from './kafka.service';
import { BonusEventHandler } from './bonus-event.handler';
import { Player } from '../../modules/player/entities/player.entity';
import { WalletModule } from '../../modules/wallet/wallet.module';

@Global()
@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([Player]),
    forwardRef(() => WalletModule),
  ],
  providers: [KafkaService, BonusEventHandler],
  exports: [KafkaService],
})
export class KafkaModule {}
