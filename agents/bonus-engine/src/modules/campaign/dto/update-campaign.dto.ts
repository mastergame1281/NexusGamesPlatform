import { IsEnum, IsString, IsNumber, IsOptional, IsBoolean, IsDateString, IsObject, IsArray } from 'class-validator';
import { CampaignType, CampaignStatus } from '../entities/campaign.entity';

export class UpdateCampaignDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(CampaignType)
  @IsOptional()
  type?: CampaignType;

  @IsEnum(CampaignStatus)
  @IsOptional()
  status?: CampaignStatus;

  @IsDateString()
  @IsOptional()
  startDate?: Date;

  @IsDateString()
  @IsOptional()
  endDate?: Date;

  @IsNumber()
  @IsOptional()
  budget?: number;

  @IsObject()
  @IsOptional()
  targetAudience?: {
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

  @IsObject()
  @IsOptional()
  metadata?: Record<string, any>;
}
