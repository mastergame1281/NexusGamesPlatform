import { IsString, IsEnum, IsOptional, IsNumber, IsObject, IsDateString, IsArray } from 'class-validator';
import { CampaignType } from '../entities/campaign.entity';

export class CreateCampaignDto {
  @IsString()
  tenantId: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(CampaignType)
  campaignType: CampaignType;

  @IsObject()
  targetAudience: any;

  @IsOptional()
  @IsObject()
  abTestConfig?: any;

  @IsOptional()
  @IsArray()
  bonusTemplates?: string[];

  @IsOptional()
  @IsNumber()
  budget?: number;

  @IsOptional()
  @IsNumber()
  maxParticipants?: number;

  @IsDateString()
  startDate: string;

  @IsDateString()
  endDate: string;

  @IsOptional()
  @IsObject()
  notificationConfig?: any;

  @IsOptional()
  @IsNumber()
  priority?: number;
}
