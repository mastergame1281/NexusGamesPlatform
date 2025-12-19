import { Controller, Get, Post, Body, Param, Query, Req, UseGuards, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { MarketingService } from './marketing.service';
import { BannerService } from './banner.service';
import { LandingPageService } from './landing-page.service';
import { LinkGeneratorService } from './link-generator.service';

interface AuthenticatedRequest extends Request {
  user?: { sub: string; tenantId?: string; };
}

@ApiTags('marketing')
@Controller('marketing')
@UseGuards(JwtAuthGuard)
export class MarketingController {
  constructor(
    private readonly marketingService: MarketingService,
    private readonly bannerService: BannerService,
    private readonly landingPageService: LandingPageService,
    private readonly linkGenerator: LinkGeneratorService,
  ) {}

  private getTenantId(req: AuthenticatedRequest): string {
    const tenantId = req.user?.tenantId;
    if (!tenantId) throw new BadRequestException('Tenant context required');
    return tenantId;
  }

  @Get('materials/:affiliateId')
  @ApiOperation({ summary: 'Get marketing materials' })
  getMaterials(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Query('type') type?: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.marketingService.getMaterials(tenantId, affiliateId, type);
  }

  @Post('banners')
  @ApiOperation({ summary: 'Create banner' })
  createBanner(@Req() req: AuthenticatedRequest, @Body() data: any) {
    const tenantId = this.getTenantId(req);
    return this.bannerService.createBanner(tenantId, data);
  }

  @Post('landing-pages')
  @ApiOperation({ summary: 'Create landing page' })
  createLandingPage(@Req() req: AuthenticatedRequest, @Body() data: any) {
    const tenantId = this.getTenantId(req);
    return this.landingPageService.createLandingPage(tenantId, data);
  }

  @Post('links/generate')
  @ApiOperation({ summary: 'Generate tracking link' })
  generateLink(@Req() req: AuthenticatedRequest, @Body() data: any) {
    const tenantId = this.getTenantId(req);
    return this.linkGenerator.generateTrackingUrl({ ...data, tenantId });
  }

  @Get('materials/:id/performance')
  @ApiOperation({ summary: 'Get material performance' })
  getPerformance(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.marketingService.getMaterialPerformance(tenantId, id);
  }
}
