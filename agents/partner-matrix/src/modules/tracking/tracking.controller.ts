import { Controller, Get, Post, Body, Param, Query, Ip, Headers } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { TrackingService } from './tracking.service';
import { AttributionService } from './attribution.service';
import { ClickTrackingService } from './click-tracking.service';

@ApiTags('tracking')
@Controller('tracking')
export class TrackingController {
  constructor(
    private readonly trackingService: TrackingService,
    private readonly attributionService: AttributionService,
    private readonly clickTrackingService: ClickTrackingService,
  ) {}

  @Post('click')
  @ApiOperation({ summary: 'Track affiliate click' })
  async trackClick(
    @Body() data: any,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.trackingService.track({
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
  @ApiOperation({ summary: 'Track impression' })
  async trackImpression(
    @Body() data: any,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.trackingService.track({
      type: 'IMPRESSION',
      affiliateId: data.affiliateId,
      campaignId: data.campaignId,
      ip,
      userAgent,
      data: { materialId: data.materialId },
    });
  }

  @Post('registration')
  @ApiOperation({ summary: 'Track player registration' })
  async trackRegistration(@Body() data: any) {
    return this.trackingService.track({
      type: 'REGISTRATION',
      affiliateId: data.affiliateId,
      playerId: data.playerId,
      clickId: data.clickId,
      ip: data.ip,
      userAgent: data.userAgent,
    });
  }

  @Post('deposit')
  @ApiOperation({ summary: 'Track player deposit' })
  async trackDeposit(@Body() data: any) {
    return this.trackingService.track({
      type: 'DEPOSIT',
      affiliateId: data.affiliateId,
      playerId: data.playerId,
      ip: data.ip,
      userAgent: data.userAgent,
      data: data.depositData,
    });
  }

  @Get('attribution/:playerId')
  @ApiOperation({ summary: 'Get player attribution' })
  async getAttribution(@Param('playerId') playerId: string) {
    return this.attributionService.getPlayerAttribution(playerId);
  }

  @Get('click/:clickId')
  @ApiOperation({ summary: 'Get click details' })
  async getClick(@Param('clickId') clickId: string) {
    return this.clickTrackingService.getClickDetails(clickId);
  }

  @Get('stats/:affiliateId')
  @ApiOperation({ summary: 'Get tracking statistics' })
  async getStats(
    @Param('affiliateId') affiliateId: string,
    @Query('period') period: string = 'month',
  ) {
    return this.clickTrackingService.getClickAnalytics(affiliateId, period);
  }
}
