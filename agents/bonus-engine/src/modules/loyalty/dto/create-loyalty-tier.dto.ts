import { IsString, IsNumber, IsOptional, IsObject, Min, Max } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateLoyaltyTierDto {
  @ApiProperty({ example: 'Gold', description: 'Name of the loyalty tier' })
  @IsString()
  name: string;

  @ApiProperty({ example: 3, description: 'Tier level (1 is lowest)' })
  @IsNumber()
  @Min(1)
  level: number;

  @ApiProperty({ example: 10000, description: 'Points required to reach this tier' })
  @IsNumber()
  @Min(0)
  pointsRequired: number;

  @ApiProperty({ example: 1.5, description: 'Points multiplier for this tier' })
  @IsNumber()
  @Min(1)
  @Max(10)
  pointsMultiplier: number;

  @ApiProperty({ example: 2.5, description: 'Cashback rate percentage' })
  @IsNumber()
  @Min(0)
  @Max(100)
  cashbackRate: number;

  @ApiProperty({
    example: { monthlyBonus: 100, birthdayBonus: 500, prioritySupport: true },
    description: 'Additional tier benefits',
    required: false,
  })
  @IsObject()
  @IsOptional()
  benefits?: {
    monthlyBonus?: number;
    birthdayBonus?: number;
    prioritySupport?: boolean;
    fasterWithdrawals?: boolean;
    exclusiveGames?: boolean;
  };
}
