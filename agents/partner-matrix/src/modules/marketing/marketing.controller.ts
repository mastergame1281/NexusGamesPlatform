import { Controller, Get, Post, Body, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { MarketingService } from './marketing.service';
import { BannerService } from './banner.service';
import { LandingPageService } from './landing-page.service';
import { LinkGeneratorService } from './link-generator.service';

@ApiTags('marketing')
@Controller('marketing')
export class MarketingController {
  constructor(
    private readonly marketingService: MarketingService,
    private readonly bannerService: BannerService,
    private readonly landingPageService: LandingPageService,
    private readonly linkGenerator: LinkGeneratorService,
  ) {}

  @Get('materials/:affiliateId')
  @ApiOperation({ summary: 'Get marketing materials' })
  getMaterials(
    @Param('affiliateId') affiliateId: string,
    @Query('type') type?: string,
  ) {
    return this.marketingService.getMaterials(affiliateId, type);
  }

  @Post('banners')
  @ApiOperation({ summary: 'Create banner' })
  createBanner(@Body() data: any) {
    return this.bannerService.createBanner(data);
  }

  @Post('landing-pages')
  @ApiOperation({ summary: 'Create landing page' })
  createLandingPage(@Body() data: any) {
    return this.landingPageService.createLandingPage(data);
  }

  @Post('links/generate')
  @ApiOperation({ summary: 'Generate tracking link' })
  generateLink(@Body() data: any) {
    return this.linkGenerator.generateTrackingUrl(data);
  }

  @Get('materials/:id/performance')
  @ApiOperation({ summary: 'Get material performance' })
  getPerformance(@Param('id') id: string) {
    return this.marketingService.getMaterialPerformance(id);
  }
}
