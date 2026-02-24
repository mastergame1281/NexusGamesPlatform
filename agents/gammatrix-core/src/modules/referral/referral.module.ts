import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Referral } from './entities/referral.entity';
import { ReferralService } from './referral.service';
import { ReferralController } from './referral.controller';
import { Player } from '../player/entities/player.entity';
import { WalletModule } from '../wallet/wallet.module';
import { PlayerModule } from '../player/player.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Referral, Player]),
    WalletModule,
    PlayerModule,
  ],
  controllers: [ReferralController],
  providers: [ReferralService],
  exports: [ReferralService],
})
export class ReferralModule {}
