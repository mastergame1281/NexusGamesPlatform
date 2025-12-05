import { IsEnum, IsOptional } from 'class-validator';
import { CampaignStatus } from '../entities/campaign.entity';

export class CampaignFiltersDto {
  @IsEnum(CampaignStatus)
  @IsOptional()
  status?: CampaignStatus;
}
