import { IsString, IsOptional, IsNumber } from 'class-validator';
import { InputType, Field } from '@nestjs/graphql';

@InputType()
export class ClaimBonusDto {
  @Field()
  @IsString()
  bonusId: string;

  @Field()
  @IsString()
  playerId: string;

  @Field({ nullable: true })
  @IsString()
  @IsOptional()
  bonusCode?: string;

  @Field({ nullable: true })
  @IsNumber()
  @IsOptional()
  depositAmount?: number;
}
