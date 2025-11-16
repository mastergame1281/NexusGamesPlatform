import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LoyaltyService } from './loyalty.service';
import { LoyaltyTier } from './entities/loyalty-tier.entity';
import { PlayerLoyalty } from './entities/player-loyalty.entity';

@Module({
  imports: [TypeOrmModule.forFeature([LoyaltyTier, PlayerLoyalty])],
  providers: [LoyaltyService],
  exports: [LoyaltyService],
})
export class LoyaltyModule {}
