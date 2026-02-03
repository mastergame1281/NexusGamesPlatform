import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { MarketingService } from './marketing.service';
import { BannerService } from './banner.service';
import { LandingPageService } from './landing-page.service';
import { LinkGeneratorService } from './link-generator.service';
import { AffiliateLinkService } from './affiliate-link.service';
import { MarketingController } from './marketing.controller';
import { WhiteLabelClient } from '../../clients/white-label.client';

@Module({
  imports: [HttpModule],
  controllers: [MarketingController],
  providers: [
    MarketingService,
    BannerService,
    LandingPageService,
    LinkGeneratorService,
    AffiliateLinkService,
    WhiteLabelClient,
  ],
  exports: [MarketingService],
})
export class MarketingModule {}
