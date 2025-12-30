import { IsString, IsEnum, IsNumber, IsOptional, IsBoolean, ValidateNested, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AchievementType, AchievementRarity } from '../entities/achievement.entity';

class AchievementCriteriaDto {
  @ApiProperty({ description: 'Metric to track (e.g., total_bets, total_wins)' })
  @IsString()
  metric: string;

  @ApiProperty({ description: 'Threshold value to unlock achievement' })
  @IsNumber()
  @Min(1)
  threshold: number;

  @ApiPropertyOptional({ description: 'Specific game ID if game-specific achievement' })
  @IsOptional()
  @IsString()
  gameId?: string;

  @ApiPropertyOptional({ description: 'Timeframe (e.g., daily, weekly, all_time)' })
  @IsOptional()
  @IsString()
  timeframe?: string;
}

export class CreateAchievementDto {
  @ApiProperty({ description: 'Achievement name' })
  @IsString()
  name: string;

  @ApiProperty({ description: 'Achievement description' })
  @IsString()
  description: string;

  @ApiProperty({ enum: AchievementType, description: 'Achievement type' })
  @IsEnum(AchievementType)
  type: AchievementType;

  @ApiPropertyOptional({ enum: AchievementRarity, default: AchievementRarity.COMMON })
  @IsOptional()
  @IsEnum(AchievementRarity)
  rarity?: AchievementRarity;

  @ApiPropertyOptional({ description: 'URL to achievement icon' })
  @IsOptional()
  @IsString()
  iconUrl?: string;

  @ApiProperty({ description: 'Points awarded when achievement is unlocked' })
  @IsNumber()
  @Min(0)
  pointsReward: number;

  @ApiProperty({ type: AchievementCriteriaDto, description: 'Criteria to unlock achievement' })
  @ValidateNested()
  @Type(() => AchievementCriteriaDto)
  criteria: AchievementCriteriaDto;

  @ApiPropertyOptional({ description: 'Whether achievement is active', default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
