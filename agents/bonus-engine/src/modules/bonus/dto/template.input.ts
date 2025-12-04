import { InputType, Field, Int, Float } from '@nestjs/graphql';
import { IsString, IsNumber, IsOptional, IsBoolean, IsEnum, IsDate, Min } from 'class-validator';
import { GraphQLJSONObject } from 'graphql-type-json';
import { BonusType } from '../entities/bonus.entity';
import { TemplateCategory } from '../entities/bonus-template.entity';

@InputType()
export class TemplateConfigInput {
  @Field(() => Float, { nullable: true })
  @IsOptional()
  @IsNumber()
  percentage?: number;

  @Field(() => Float, { nullable: true })
  @IsOptional()
  @IsNumber()
  amount?: number;

  @Field(() => Float, { nullable: true })
  @IsOptional()
  @IsNumber()
  minDeposit?: number;

  @Field(() => Float, { nullable: true })
  @IsOptional()
  @IsNumber()
  maxBonus?: number;

  @Field(() => Float)
  @IsNumber()
  @Min(1)
  wageringMultiplier: number;

  @Field(() => Int)
  @IsNumber()
  @Min(1)
  validityDays: number;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsNumber()
  freeSpinsCount?: number;

  @Field(() => GraphQLJSONObject, { nullable: true })
  @IsOptional()
  gameContributions?: Record<string, number>;
}

@InputType()
export class CreateTemplateInput {
  @Field()
  @IsString()
  name: string;

  @Field()
  @IsString()
  description: string;

  @Field(() => TemplateCategory)
  @IsEnum(TemplateCategory)
  category: TemplateCategory;

  @Field(() => BonusType)
  @IsEnum(BonusType)
  bonusType: BonusType;

  @Field(() => GraphQLJSONObject)
  defaultConfig: {
    percentage?: number;
    amount?: number;
    minDeposit?: number;
    maxBonus?: number;
    wageringMultiplier: number;
    validityDays: number;
    freeSpinsCount?: number;
    gameContributions?: Record<string, number>;
  };

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  termsTemplate?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  iconUrl?: string;
}

@InputType()
export class UpdateTemplateInput {
  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  name?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  description?: string;

  @Field(() => TemplateCategory, { nullable: true })
  @IsOptional()
  @IsEnum(TemplateCategory)
  category?: TemplateCategory;

  @Field(() => BonusType, { nullable: true })
  @IsOptional()
  @IsEnum(BonusType)
  bonusType?: BonusType;

  @Field(() => GraphQLJSONObject, { nullable: true })
  @IsOptional()
  defaultConfig?: {
    percentage?: number;
    amount?: number;
    minDeposit?: number;
    maxBonus?: number;
    wageringMultiplier: number;
    validityDays: number;
    freeSpinsCount?: number;
    gameContributions?: Record<string, number>;
  };

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  termsTemplate?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  iconUrl?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

@InputType()
export class CreateBonusFromTemplateInput {
  @Field()
  @IsString()
  templateId: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  name?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  description?: string;

  @Field({ nullable: true })
  @IsOptional()
  startDate?: Date;

  @Field({ nullable: true })
  @IsOptional()
  endDate?: Date;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  bonusCode?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  requiresCode?: boolean;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  isAutoClaim?: boolean;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  activateImmediately?: boolean;
}
