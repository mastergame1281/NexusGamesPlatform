import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CampaignService } from './campaign.service';
import { Campaign } from './entities/campaign.entity';
import { CampaignVariant } from './entities/campaign-variant.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Campaign, CampaignVariant])],
  providers: [CampaignService],
  exports: [CampaignService],
})
export class CampaignModule {}
