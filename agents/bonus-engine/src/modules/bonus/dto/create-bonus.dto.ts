import { IsEnum, IsString, IsNumber, IsOptional, IsBoolean, IsDateString, IsObject, Min, Max } from 'class-validator';
import { InputType, Field } from '@nestjs/graphql';
import { BonusType } from '../entities/bonus.entity';

@InputType()
export class CreateBonusDto {
  @Field()
  @IsString()
  name: string;

  @Field({ nullable: true })
  @IsString()
  @IsOptional()
  description?: string;

  @Field(() => BonusType)
  @IsEnum(BonusType)
  type: BonusType;

  @Field({ nullable: true })
  @IsNumber()
  @IsOptional()
  amount?: number;

  @Field({ nullable: true })
  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  percentage?: number;

  @Field({ nullable: true })
  @IsNumber()
  @IsOptional()
  minDeposit?: number;

  @Field({ nullable: true })
  @IsNumber()
  @IsOptional()
  maxBonus?: number;

  @Field()
  @IsNumber()
  @Min(1)
  wageringMultiplier: number;

  @Field()
  @IsNumber()
  @Min(1)
  validityDays: number;

  @Field({ nullable: true })
  @IsNumber()
  @IsOptional()
  freeSpinsCount?: number;

  @Field({ nullable: true })
  @IsString()
  @IsOptional()
  freeSpinsGame?: string;

  @Field({ nullable: true })
  @IsNumber()
  @IsOptional()
  freeBetAmount?: number;

  @Field(() => String, { nullable: true })
  @IsObject()
  @IsOptional()
  eligibilityCriteria?: Record<string, any>;

  @Field(() => String, { nullable: true })
  @IsObject()
  @IsOptional()
  gameContributions?: Record<string, number>;

  @Field(() => String, { nullable: true })
  @IsObject()
  @IsOptional()
  termsAndConditions?: Record<string, any>;

  @Field({ nullable: true })
  @IsNumber()
  @IsOptional()
  priority?: number;

  @Field({ nullable: true })
  @IsBoolean()
  @IsOptional()
  isAutoClaim?: boolean;

  @Field({ nullable: true })
  @IsBoolean()
  @IsOptional()
  requiresCode?: boolean;

  @Field({ nullable: true })
  @IsString()
  @IsOptional()
  bonusCode?: string;

  @Field({ nullable: true })
  @IsDateString()
  @IsOptional()
  startDate?: Date;

  @Field({ nullable: true })
  @IsDateString()
  @IsOptional()
  endDate?: Date;

  @Field({ nullable: true })
  @IsString()
  @IsOptional()
  campaignId?: string;
}
