import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Game } from '../game/game.entity';
import { RecommendationService } from './recommendation.service';
import { RecommendationController } from './recommendation.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Game])],
  controllers: [RecommendationController],
  providers: [RecommendationService],
  exports: [RecommendationService]
})
export class RecommendationModule {}
