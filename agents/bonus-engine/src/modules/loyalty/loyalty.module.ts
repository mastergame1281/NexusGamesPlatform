import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LoyaltyService } from './loyalty.service';
import { LoyaltyController } from './loyalty.controller';
import { LoyaltyTier } from './entities/loyalty-tier.entity';
import { PlayerLoyalty } from './entities/player-loyalty.entity';

@Module({
  imports: [TypeOrmModule.forFeature([LoyaltyTier, PlayerLoyalty])],
  controllers: [LoyaltyController],
  providers: [LoyaltyService],
  exports: [LoyaltyService],
})
export class LoyaltyModule {}
