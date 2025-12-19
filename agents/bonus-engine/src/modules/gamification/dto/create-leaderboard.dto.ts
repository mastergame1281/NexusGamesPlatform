import { IsString, IsEnum, IsDateString, IsArray, ValidateNested, IsBoolean, IsOptional } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { LeaderboardType, LeaderboardMetric } from '../entities/leaderboard.entity';

class LeaderboardPrizeDto {
  @ApiProperty({ example: 1, description: 'Rank position' })
  rank: number;

  @ApiProperty({ example: 'cash', description: 'Type of reward' })
  reward: string;

  @ApiProperty({ example: 1000, description: 'Reward amount' })
  amount: number;
}

export class CreateLeaderboardDto {
  @ApiProperty({ example: 'Weekly Wagering Contest', description: 'Name of the leaderboard' })
  @IsString()
  name: string;

  @ApiProperty({
    enum: LeaderboardType,
    example: LeaderboardType.WEEKLY,
    description: 'Type of leaderboard (DAILY, WEEKLY, MONTHLY, ALL_TIME)'
  })
  @IsEnum(LeaderboardType)
  type: LeaderboardType;

  @ApiProperty({
    enum: LeaderboardMetric,
    example: LeaderboardMetric.WAGERING,
    description: 'Metric to track (WAGERING, WINS, POINTS, ACHIEVEMENTS)'
  })
  @IsEnum(LeaderboardMetric)
  metric: LeaderboardMetric;

  @ApiProperty({ example: '2025-W01', description: 'Period identifier (e.g., 2025-W01 for weekly)' })
  @IsString()
  period: string;

  @ApiProperty({ example: '2025-01-01T00:00:00Z', description: 'Start date of the leaderboard' })
  @IsDateString()
  startDate: string;

  @ApiProperty({ example: '2025-01-07T23:59:59Z', description: 'End date of the leaderboard' })
  @IsDateString()
  endDate: string;

  @ApiProperty({
    type: [LeaderboardPrizeDto],
    example: [
      { rank: 1, reward: 'cash', amount: 1000 },
      { rank: 2, reward: 'cash', amount: 500 },
      { rank: 3, reward: 'cash', amount: 250 }
    ],
    description: 'Prize structure for the leaderboard'
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LeaderboardPrizeDto)
  prizes: LeaderboardPrizeDto[];

  @ApiProperty({ example: true, description: 'Whether the leaderboard is active', required: false })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
