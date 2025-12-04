import { InputType, Field, Int } from '@nestjs/graphql';
import { IsString, IsNumber, IsOptional, Min, IsBoolean, IsEnum } from 'class-validator';
import { GraphQLJSONObject } from 'graphql-type-json';
import { AchievementType, AchievementRarity } from '../entities/achievement.entity';

@InputType()
export class AchievementCriteriaInput {
  @Field()
  @IsString()
  metric: string;

  @Field(() => Int)
  @IsNumber()
  @Min(1)
  threshold: number;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  gameId?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  timeframe?: string;
}

@InputType()
export class CreateAchievementInput {
  @Field()
  @IsString()
  name: string;

  @Field()
  @IsString()
  description: string;

  @Field(() => AchievementType)
  @IsEnum(AchievementType)
  type: AchievementType;

  @Field(() => AchievementRarity, { nullable: true })
  @IsOptional()
  @IsEnum(AchievementRarity)
  rarity?: AchievementRarity;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  iconUrl?: string;

  @Field(() => Int)
  @IsNumber()
  @Min(0)
  pointsReward: number;

  @Field(() => GraphQLJSONObject)
  criteria: { metric: string; threshold: number; gameId?: string; timeframe?: string };

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

@InputType()
export class UpdateAchievementInput {
  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  name?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  description?: string;

  @Field(() => AchievementType, { nullable: true })
  @IsOptional()
  @IsEnum(AchievementType)
  type?: AchievementType;

  @Field(() => AchievementRarity, { nullable: true })
  @IsOptional()
  @IsEnum(AchievementRarity)
  rarity?: AchievementRarity;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  iconUrl?: string;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsNumber()
  @Min(0)
  pointsReward?: number;

  @Field(() => GraphQLJSONObject, { nullable: true })
  @IsOptional()
  criteria?: { metric: string; threshold: number; gameId?: string; timeframe?: string };

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
