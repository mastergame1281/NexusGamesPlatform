import { Module } from '@nestjs/common';
import { MarketingService } from './marketing.service';
import { BannerService } from './banner.service';
import { LandingPageService } from './landing-page.service';
import { LinkGeneratorService } from './link-generator.service';
import { AffiliateLinkService } from './affiliate-link.service';
import { MarketingController } from './marketing.controller';

@Module({
  controllers: [MarketingController],
  providers: [
    MarketingService,
    BannerService,
    LandingPageService,
    LinkGeneratorService,
    AffiliateLinkService,
  ],
  exports: [MarketingService],
})
export class MarketingModule {}
