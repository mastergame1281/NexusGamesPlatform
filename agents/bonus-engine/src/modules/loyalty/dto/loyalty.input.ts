import { InputType, Field, Int, Float } from '@nestjs/graphql';
import { IsString, IsNumber, IsOptional, Min } from 'class-validator';
import { GraphQLJSONObject } from 'graphql-type-json';

@InputType()
export class CreateLoyaltyTierInput {
  @Field()
  @IsString()
  name: string;

  @Field(() => Int)
  @IsNumber()
  @Min(1)
  level: number;

  @Field(() => Int)
  @IsNumber()
  @Min(0)
  pointsRequired: number;

  @Field(() => Float)
  @IsNumber()
  @Min(0)
  pointsMultiplier: number;

  @Field(() => Float)
  @IsNumber()
  @Min(0)
  cashbackRate: number;

  @Field(() => GraphQLJSONObject, { nullable: true })
  @IsOptional()
  benefits?: Record<string, unknown>;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  color?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  iconUrl?: string;
}

@InputType()
export class UpdateLoyaltyTierInput {
  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  name?: string;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsNumber()
  @Min(0)
  pointsRequired?: number;

  @Field(() => Float, { nullable: true })
  @IsOptional()
  @IsNumber()
  @Min(0)
  pointsMultiplier?: number;

  @Field(() => Float, { nullable: true })
  @IsOptional()
  @IsNumber()
  @Min(0)
  cashbackRate?: number;

  @Field(() => GraphQLJSONObject, { nullable: true })
  @IsOptional()
  benefits?: Record<string, unknown>;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  color?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  iconUrl?: string;
}

@InputType()
export class AwardPointsInput {
  @Field()
  @IsString()
  playerId: string;

  @Field(() => Int)
  @IsNumber()
  @Min(1)
  points: number;

  @Field()
  @IsString()
  reason: string;
}
