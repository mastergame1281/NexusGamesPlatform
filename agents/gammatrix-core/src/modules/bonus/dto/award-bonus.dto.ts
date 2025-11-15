import { IsString, IsOptional, IsNumber, IsObject } from 'class-validator';

export class AwardBonusDto {
  @IsString()
  playerId: string;

  @IsString()
  bonusTemplateId: string;

  @IsOptional()
  @IsNumber()
  depositAmount?: number;

  @IsOptional()
  @IsString()
  campaignId?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}
