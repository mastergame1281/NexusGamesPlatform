import {
  Controller,
  Get,
  Put,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  Logger,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { PostbackSenderService } from '../services/postback-sender.service';
import { UpdatePostbackConfigDto, TestPostbackDto } from '../dto/postback-config.dto';
import { QueryPostbackLogsDto } from '../dto/query-postback.dto';
import { PrismaService } from '../../../prisma/prisma.service';
import { WhiteLabelClient } from '../../../clients/white-label.client';

@ApiTags('postback')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('affiliates/:affiliateId/postback')
export class PostbackController {
  private readonly logger = new Logger(PostbackController.name);

  constructor(
    private postbackSender: PostbackSenderService,
    private prisma: PrismaService,
    private whiteLabelClient: WhiteLabelClient,
  ) {}

  @Get('config')
  @Roles('affiliate', 'admin')
  @ApiOperation({ summary: 'Get postback configuration for affiliate' })
  @ApiResponse({ status: 200, description: 'Postback configuration' })
  async getConfig(@Request() req: any, @Param('affiliateId') affiliateId: string) {
    const tenantId = req.user.tenantId;
    const userType = req.user.type;
    const userId = req.user.sub;
    const roles = req.user.roles || [];

    // SECURITY: Validate access - admins can access any, affiliates only their own
    const isAdmin = userType === 'admin' || roles.includes('admin') || roles.includes('super_admin');
    if (!isAdmin && userId !== affiliateId) {
      this.logger.warn(`Unauthorized postback config access: user ${userId} tried to access affiliate ${affiliateId}`);
      return this.getDefaultPostbackConfig(tenantId);
    }

    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
      select: { metadata: true, tenantId: true, code: true },
    });

    if (!affiliate) {
      this.logger.warn(`Affiliate not found: ${affiliateId} in tenant ${tenantId}`);
      return this.getDefaultPostbackConfig(tenantId);
    }

    // Get tenant config for domain/path settings
    const tenantConfig = await this.prisma.tenantAffiliateConfig.findUnique({
      where: { tenantId },
    });

    // Get actual domain from white-label-engine, with fallback chain
    let playerDomain = tenantConfig?.trackingDomain;
    let affiliateDomain = tenantConfig?.trackingDomain;

    if (!playerDomain) {
      playerDomain = await this.whiteLabelClient.getPlayerDomain(tenantId);
    }
    if (!affiliateDomain) {
      affiliateDomain = await this.whiteLabelClient.getAffiliateDomain(tenantId);
    }

    // Final fallback to staging domain if still not resolved
    const fallbackDomain = process.env.DEFAULT_PLAYER_DOMAIN || 'https://play.staging.nexusgames.xyz';
    playerDomain = playerDomain || fallbackDomain;
    affiliateDomain = affiliateDomain || playerDomain;

    // Return the format expected by frontend
    return {
      playerSignupDomain: playerDomain,
      playerSignupPath: `/register?ref={code}`,
      affiliateReferralDomain: affiliateDomain,
      affiliateReferralPath: `/ref/{code}`,
      // Also include webhook config if exists
      webhookConfig: (affiliate.metadata as any)?.postbackConfig || { enabled: false },
    };
  }

  private async getDefaultPostbackConfig(tenantId: string) {
    const tenantConfig = await this.prisma.tenantAffiliateConfig.findUnique({
      where: { tenantId },
    });

    // Get actual domain from white-label-engine
    let trackingDomain = tenantConfig?.trackingDomain;
    if (!trackingDomain) {
      trackingDomain = await this.whiteLabelClient.getPlayerDomain(tenantId);
    }
    const fallbackDomain = process.env.DEFAULT_PLAYER_DOMAIN || 'https://play.staging.nexusgames.xyz';
    trackingDomain = trackingDomain || fallbackDomain;

    return {
      playerSignupDomain: trackingDomain,
      playerSignupPath: `/register?ref={code}`,
      affiliateReferralDomain: trackingDomain,
      affiliateReferralPath: `/ref/{code}`,
      webhookConfig: { enabled: false },
    };
  }

  @Put('config')
  @Roles('affiliate', 'admin')
  @ApiOperation({ summary: 'Update postback configuration' })
  @ApiResponse({ status: 200, description: 'Configuration updated successfully' })
  async updateConfig(
    @Request() req: any,
    @Param('affiliateId') affiliateId: string,
    @Body() configDto: UpdatePostbackConfigDto,
  ) {
    const tenantId = req.user.tenantId;
    const userType = req.user.type;
    const userId = req.user.sub;
    const roles = req.user.roles || [];

    // SECURITY: Validate access - admins can access any, affiliates only their own
    const isAdmin = userType === 'admin' || roles.includes('admin') || roles.includes('super_admin');
    if (!isAdmin && userId !== affiliateId) {
      throw new Error('Unauthorized access to affiliate postback config');
    }

    // Get existing affiliate
    const existingAffiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });

    if (!existingAffiliate) {
      throw new Error('Affiliate not found');
    }

    // Update affiliate metadata with postback config
    const affiliate = await this.prisma.affiliate.update({
      where: { id: affiliateId },
      data: {
        metadata: {
          ...(existingAffiliate.metadata as object || {}),
          postbackConfig: configDto as any,
        },
      },
    });

    this.logger.log(`Updated postback config for affiliate ${affiliateId}`);

    const metadata = affiliate.metadata as { postbackConfig?: any } | null;
    return metadata?.postbackConfig;
  }

  @Post('test')
  @Roles('affiliate', 'admin')
  @ApiOperation({ summary: 'Test postback configuration' })
  @ApiResponse({ status: 200, description: 'Test postback sent' })
  async testPostback(
    @Request() req: any,
    @Param('affiliateId') affiliateId: string,
    @Body() testDto: TestPostbackDto,
  ) {
    const tenantId = req.user.tenantId;
    const userType = req.user.type;
    const userId = req.user.sub;
    const roles = req.user.roles || [];

    // SECURITY: Validate access - admins can access any, affiliates only their own
    const isAdmin = userType === 'admin' || roles.includes('admin') || roles.includes('super_admin');
    if (!isAdmin && userId !== affiliateId) {
      throw new Error('Unauthorized access to affiliate postback testing');
    }

    // SECURITY: Verify affiliate belongs to user's tenant
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
      select: { tenantId: true },
    });

    if (!affiliate) {
      throw new Error('Affiliate not found');
    }

    this.logger.log(`Testing postback for affiliate ${affiliateId}, event: ${testDto.event}`);

    const result = await this.postbackSender.testPostback(
      tenantId,
      affiliateId,
      testDto.event,
      testDto.testData,
    );

    return {
      success: result.success,
      statusCode: result.statusCode,
      response: result.response,
      error: result.error,
    };
  }

  @Get('logs')
  @Roles('affiliate', 'admin')
  @ApiOperation({ summary: 'Get postback logs for affiliate' })
  @ApiResponse({ status: 200, description: 'Postback logs' })
  async getLogs(
    @Request() req: any,
    @Param('affiliateId') affiliateId: string,
    @Query() query: QueryPostbackLogsDto,
  ) {
    const tenantId = req.user.tenantId;
    const userType = req.user.type;
    const userId = req.user.sub;
    const roles = req.user.roles || [];

    // SECURITY: Validate access - admins can access any, affiliates only their own
    const isAdmin = userType === 'admin' || roles.includes('admin') || roles.includes('super_admin');
    if (!isAdmin && userId !== affiliateId) {
      throw new Error('Unauthorized access to affiliate postback logs');
    }

    // SECURITY: Verify affiliate belongs to user's tenant
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
      select: { tenantId: true },
    });

    if (!affiliate) {
      throw new Error('Affiliate not found');
    }

    const logs = await this.postbackSender.getPostbackLogs(tenantId, affiliateId, {
      event: query.event,
      status: query.status,
      startDate: query.startDate ? new Date(query.startDate) : undefined,
      endDate: query.endDate ? new Date(query.endDate) : undefined,
      limit: query.limit,
      offset: query.offset,
    });

    return {
      data: logs,
      total: logs.length,
      limit: query.limit || 100,
      offset: query.offset || 0,
    };
  }

  @Get('stats')
  @Roles('affiliate', 'admin')
  @ApiOperation({ summary: 'Get postback statistics for affiliate' })
  @ApiResponse({ status: 200, description: 'Postback statistics' })
  async getStats(@Request() req: any, @Param('affiliateId') affiliateId: string) {
    const tenantId = req.user.tenantId;
    const userType = req.user.type;
    const userId = req.user.sub;
    const roles = req.user.roles || [];

    // SECURITY: Validate access - admins can access any, affiliates only their own
    const isAdmin = userType === 'admin' || roles.includes('admin') || roles.includes('super_admin');
    if (!isAdmin && userId !== affiliateId) {
      throw new Error('Unauthorized access to affiliate postback stats');
    }

    // SECURITY: Verify affiliate belongs to user's tenant
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
      select: { tenantId: true },
    });

    if (!affiliate) {
      throw new Error('Affiliate not found');
    }

    return this.postbackSender.getPostbackStats(tenantId, affiliateId);
  }
}
