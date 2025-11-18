import { InputType, Field } from '@nestjs/graphql';
import { IsIn, IsOptional, IsString } from 'class-validator';

@InputType()
export class PlayerBonusFiltersInput {
  @Field(() => String)
  @IsString()
  playerId: string;

  @Field(() => String, { nullable: true })
  @IsString()
  @IsOptional()
  @IsIn(['PENDING', 'ACTIVE', 'WAGERING', 'COMPLETED', 'EXPIRED', 'FORFEITED', 'CANCELLED'])
  status?: string;
}
