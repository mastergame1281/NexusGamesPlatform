import { InputType, Field } from '@nestjs/graphql';
import { IsString, IsOptional, IsIn } from 'class-validator';

@InputType()
export class BonusFiltersInput {
  @Field(() => String, { nullable: true })
  @IsString()
  @IsOptional()
  @IsIn(['ACTIVE', 'INACTIVE', 'EXPIRED', 'DRAFT'])
  status?: string;

  @Field(() => String, { nullable: true })
  @IsString()
  @IsOptional()
  @IsIn(['WELCOME', 'DEPOSIT', 'NO_DEPOSIT', 'FREE_SPINS', 'FREE_BETS', 'CASHBACK', 'RELOAD', 'VIP', 'REFERRAL', 'LOYALTY'])
  type?: string;
}
