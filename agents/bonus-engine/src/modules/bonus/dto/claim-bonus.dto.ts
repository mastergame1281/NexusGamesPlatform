import { IsString, IsOptional, IsNumber } from 'class-validator';

export class ClaimBonusDto {
  @IsString()
  bonusId: string;

  @IsString()
  playerId: string;

  @IsString()
  @IsOptional()
  bonusCode?: string;

  @IsNumber()
  @IsOptional()
  depositAmount?: number;
}
