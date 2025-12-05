import { IsEnum, IsString, IsNumber, IsOptional, IsBoolean, IsDateString, IsObject, IsArray } from 'class-validator';
import { CampaignType } from '../entities/campaign.entity';

export class CreateCampaignDto {
  @IsString()
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(CampaignType)
  type: CampaignType;

  @IsDateString()
  startDate: Date;

  @IsDateString()
  endDate: Date;

  @IsNumber()
  @IsOptional()
  budget?: number;

  @IsObject()
  targetAudience: {
    countries?: string[];
    playerSegments?: string[];
    vipLevels?: string[];
    minAge?: number;
    maxAge?: number;
    registeredAfter?: Date;
    registeredBefore?: Date;
    lastActivityDays?: number;
  };

  @IsBoolean()
  @IsOptional()
  enableABTesting?: boolean;

  @IsArray()
  @IsOptional()
  variants?: any[];

  @IsObject()
  @IsOptional()
  metadata?: Record<string, any>;
}
