import { Controller, Get, Post, Body, Param, Query, Ip, Headers, Req, UseGuards, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Public } from '../../common/decorators/public.decorator';
import { TrackingService } from './tracking.service';
import { AttributionService } from './attribution.service';
import { ClickTrackingService } from './click-tracking.service';
import { TrackClickDto, TrackImpressionDto, TrackRegistrationDto, TrackDepositDto } from './dto/tracking.dto';

interface AuthenticatedRequest extends Request {
  user?: { sub: string; tenantId?: string; };
}

@ApiTags('tracking')
@Controller('tracking')
export class TrackingController {
  constructor(
    private readonly trackingService: TrackingService,
    private readonly attributionService: AttributionService,
    private readonly clickTrackingService: ClickTrackingService,
  ) {}

  private getTenantId(req: AuthenticatedRequest): string {
    const tenantId = req.user?.tenantId;
    if (!tenantId) throw new BadRequestException('Tenant context required');
    return tenantId;
  }

  @Post('click')
  @Public()
  @ApiOperation({ summary: 'Track affiliate click' })
  async trackClick(
    @Body() data: TrackClickDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
    @Headers('x-tenant-id') tenantId: string,
  ) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required in X-Tenant-ID header');
    }
    return this.trackingService.track(tenantId, {
      type: 'CLICK',
      affiliateId: data.affiliateId,
      campaignId: data.campaignId,
      ip,
      userAgent,
      referrer: data.referrer,
      landingPage: data.landingPage,
      data: data.utmParams,
    });
  }

  @Post('impression')
  @Public()
  @ApiOperation({ summary: 'Track impression' })
  async trackImpression(
    @Body() data: TrackImpressionDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
    @Headers('x-tenant-id') tenantId: string,
  ) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required in X-Tenant-ID header');
    }
    return this.trackingService.track(tenantId, {
      type: 'IMPRESSION',
      affiliateId: data.affiliateId,
      campaignId: data.campaignId,
      ip,
      userAgent,
      data: { materialId: data.materialId },
    });
  }

  @Post('registration')
  @Public()
  @ApiOperation({ summary: 'Track player registration' })
  async trackRegistration(@Body() data: TrackRegistrationDto, @Headers('x-tenant-id') tenantId: string) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required in X-Tenant-ID header');
    }
    return this.trackingService.track(tenantId, {
      type: 'REGISTRATION',
      affiliateId: data.affiliateId,
      playerId: data.playerId,
      clickId: data.clickId,
      ip: data.ip || '',
      userAgent: data.userAgent || '',
    });
  }

  @Post('deposit')
  @Public()
  @ApiOperation({ summary: 'Track player deposit' })
  async trackDeposit(@Body() data: TrackDepositDto, @Headers('x-tenant-id') tenantId: string) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required in X-Tenant-ID header');
    }
    return this.trackingService.track(tenantId, {
      type: 'DEPOSIT',
      affiliateId: data.affiliateId,
      playerId: data.playerId,
      ip: data.ip || '',
      userAgent: data.userAgent || '',
      data: data.depositData,
    });
  }

  @Get('attribution/:playerId')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Get player attribution' })
  async getAttribution(@Req() req: AuthenticatedRequest, @Param('playerId') playerId: string) {
    const tenantId = this.getTenantId(req);
    return this.attributionService.getPlayerAttribution(tenantId, playerId);
  }

  @Get('click/:clickId')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Get click details' })
  async getClick(@Req() req: AuthenticatedRequest, @Param('clickId') clickId: string) {
    const tenantId = this.getTenantId(req);
    return this.clickTrackingService.getClickDetails(tenantId, clickId);
  }

  @Get('stats/:affiliateId')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Get tracking statistics' })
  async getStats(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Query('period') period: string = 'month',
  ) {
    const tenantId = this.getTenantId(req);
    return this.clickTrackingService.getClickAnalytics(tenantId, affiliateId, period);
  }
}
