import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GamificationService } from './gamification.service';
import { GamificationResolver } from './gamification.resolver';
import { Achievement } from './entities/achievement.entity';
import { PlayerAchievement } from './entities/player-achievement.entity';
import { PlayerLevel } from './entities/player-level.entity';
import { Leaderboard } from './entities/leaderboard.entity';
import { LeaderboardEntry } from './entities/leaderboard-entry.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Achievement,
      PlayerAchievement,
      PlayerLevel,
      Leaderboard,
      LeaderboardEntry,
    ]),
  ],
  providers: [GamificationService, GamificationResolver],
  exports: [GamificationService],
})
export class GamificationModule {}
