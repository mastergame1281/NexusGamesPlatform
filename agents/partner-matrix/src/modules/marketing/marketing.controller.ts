import { Controller, Get, Post, Patch, Delete, Body, Param, Query, Req, UseGuards, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { MarketingService } from './marketing.service';
import { BannerService } from './banner.service';
import { LandingPageService } from './landing-page.service';
import { LinkGeneratorService } from './link-generator.service';
import { AffiliateLinkService } from './affiliate-link.service';
import { CreateAffiliateLinkDto, UpdateAffiliateLinkDto, AffiliateLinkQueryDto, LinkStatsQueryDto } from './dto/affiliate-link.dto';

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
    private readonly affiliateLinkService: AffiliateLinkService,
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

  // Affiliate Link endpoints
  @Get('links/:affiliateId')
  @ApiOperation({ summary: 'Get affiliate links' })
  getLinks(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Query() query: AffiliateLinkQueryDto,
  ) {
    const tenantId = this.getTenantId(req);
    return this.affiliateLinkService.findAll(tenantId, affiliateId, query);
  }

  @Post('links/:affiliateId')
  @ApiOperation({ summary: 'Create affiliate link' })
  createLink(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Body() dto: CreateAffiliateLinkDto,
  ) {
    const tenantId = this.getTenantId(req);
    return this.affiliateLinkService.create(tenantId, affiliateId, dto);
  }

  @Patch('links/:affiliateId/:linkId')
  @ApiOperation({ summary: 'Update affiliate link' })
  updateLink(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Param('linkId') linkId: string,
    @Body() dto: UpdateAffiliateLinkDto,
  ) {
    const tenantId = this.getTenantId(req);
    return this.affiliateLinkService.update(tenantId, affiliateId, linkId, dto);
  }

  @Delete('links/:affiliateId/:linkId')
  @ApiOperation({ summary: 'Delete affiliate link' })
  deleteLink(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Param('linkId') linkId: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.affiliateLinkService.delete(tenantId, affiliateId, linkId);
  }

  @Post('links/:affiliateId/:linkId/toggle-status')
  @ApiOperation({ summary: 'Toggle link status' })
  toggleLinkStatus(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Param('linkId') linkId: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.affiliateLinkService.toggleStatus(tenantId, affiliateId, linkId);
  }

  @Get('links/:affiliateId/domains')
  @ApiOperation({ summary: 'Get available domains' })
  getDomains(@Req() req: AuthenticatedRequest, @Param('affiliateId') affiliateId: string) {
    const tenantId = this.getTenantId(req);
    return this.affiliateLinkService.getAvailableDomains(tenantId, affiliateId);
  }

  @Get('links/:affiliateId/available-domains')
  @ApiOperation({ summary: 'Get available domains (alias)' })
  getAvailableDomains(@Req() req: AuthenticatedRequest, @Param('affiliateId') affiliateId: string) {
    const tenantId = this.getTenantId(req);
    return this.affiliateLinkService.getAvailableDomains(tenantId, affiliateId);
  }

  @Get('links/:affiliateId/:linkId/stats')
  @ApiOperation({ summary: 'Get link statistics' })
  getLinkStats(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Param('linkId') linkId: string,
    @Query() query: LinkStatsQueryDto,
  ) {
    const tenantId = this.getTenantId(req);
    return this.affiliateLinkService.getStats(tenantId, affiliateId, linkId, query.period || 'monthly');
  }
}
