import {
  Controller,
  Get,
  Put,
  Post,
  Delete,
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
import { UpdatePostbackConfigDto } from '../dto/postback-config.dto';
import { QueryPostbackLogsDto } from '../dto/query-postback.dto';
import { PrismaService } from '../../../prisma/prisma.service';

/**
 * Admin-only endpoints for postback management across all affiliates
 */
@ApiTags('admin-postback')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@Controller('admin/postback')
export class AdminPostbackController {
  private readonly logger = new Logger(AdminPostbackController.name);

  constructor(
    private postbackSender: PostbackSenderService,
    private prisma: PrismaService,
  ) {}

  @Get('overview')
  @ApiOperation({ summary: 'Get postback overview for all affiliates' })
  @ApiResponse({ status: 200, description: 'Postback overview' })
  async getOverview(@Request() req: any) {
    const tenantId = req.user.tenantId;

    // Get all affiliates with postback enabled
    const affiliates = await this.prisma.affiliate.findMany({
      where: { tenantId },
      select: {
        id: true,
        code: true,
        companyName: true,
        metadata: true,
      },
    });

    const affiliatesWithPostback = affiliates
      .filter((aff) => {
        const metadata = aff.metadata as { postbackConfig?: any } | null;
        return metadata?.postbackConfig?.enabled;
      })
      .map((aff) => ({
        id: aff.id,
        code: aff.code,
        companyName: aff.companyName,
        config: (aff.metadata as any).postbackConfig,
      }));

    // Get aggregate stats
    const [totalLogs, successLogs, failedLogs] = await Promise.all([
      this.prisma.postbackLog.count({ where: { tenantId } }),
      this.prisma.postbackLog.count({ where: { tenantId, status: 'SUCCESS' } }),
      this.prisma.postbackLog.count({ where: { tenantId, status: 'FAILED' } }),
    ]);

    return {
      affiliatesWithPostback: affiliatesWithPostback.length,
      totalAffiliates: affiliates.length,
      affiliates: affiliatesWithPostback,
      stats: {
        total: totalLogs,
        success: successLogs,
        failed: failedLogs,
        successRate: totalLogs > 0 ? (successLogs / totalLogs) * 100 : 0,
      },
    };
  }

  @Get('logs')
  @ApiOperation({ summary: 'Get all postback logs (admin view)' })
  @ApiResponse({ status: 200, description: 'All postback logs' })
  async getAllLogs(@Request() req: any, @Query() query: QueryPostbackLogsDto) {
    const tenantId = req.user.tenantId;

    const where: any = { tenantId };

    if (query.event) {
      where.event = query.event;
    }

    if (query.status) {
      where.status = query.status;
    }

    if (query.startDate || query.endDate) {
      where.createdAt = {};
      if (query.startDate) {
        where.createdAt.gte = new Date(query.startDate);
      }
      if (query.endDate) {
        where.createdAt.lte = new Date(query.endDate);
      }
    }

    const logs = await this.prisma.postbackLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: query.limit || 100,
      skip: query.offset || 0,
    } as any);

    const total = await this.prisma.postbackLog.count({ where });

    return {
      data: logs,
      total,
      limit: query.limit || 100,
      offset: query.offset || 0,
    };
  }

  @Get('failed')
  @ApiOperation({ summary: 'Get all failed postback logs' })
  @ApiResponse({ status: 200, description: 'Failed postback logs' })
  async getFailedLogs(@Request() req: any, @Query() query: QueryPostbackLogsDto) {
    const tenantId = req.user.tenantId;

    const logs = await this.prisma.postbackLog.findMany({
      where: {
        tenantId,
        status: 'FAILED',
      },
      orderBy: { createdAt: 'desc' },
      take: query.limit || 100,
      skip: query.offset || 0,
    } as any);

    const total = await this.prisma.postbackLog.count({
      where: { tenantId, status: 'FAILED' },
    });

    return {
      data: logs,
      total,
      limit: query.limit || 100,
      offset: query.offset || 0,
    };
  }

  @Put('affiliates/:affiliateId/config')
  @ApiOperation({ summary: 'Update affiliate postback config (admin)' })
  @ApiResponse({ status: 200, description: 'Configuration updated' })
  async updateAffiliateConfig(
    @Request() req: any,
    @Param('affiliateId') affiliateId: string,
    @Body() configDto: UpdatePostbackConfigDto,
  ) {
    const tenantId = req.user.tenantId;

    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });

    if (!affiliate) {
      throw new Error('Affiliate not found');
    }

    await this.prisma.affiliate.update({
      where: { id: affiliateId },
      data: {
        metadata: {
          ...(affiliate.metadata as object || {}),
          postbackConfig: configDto as any,
        },
      },
    });

    this.logger.log(`Admin updated postback config for affiliate ${affiliateId}`);

    return { success: true, message: 'Postback configuration updated' };
  }

  @Delete('affiliates/:affiliateId/config')
  @ApiOperation({ summary: 'Disable postback for affiliate (admin)' })
  @ApiResponse({ status: 200, description: 'Postback disabled' })
  async disablePostback(@Request() req: any, @Param('affiliateId') affiliateId: string) {
    const tenantId = req.user.tenantId;

    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });

    if (!affiliate) {
      throw new Error('Affiliate not found');
    }

    const metadata = affiliate.metadata as { postbackConfig?: any } | null;
    if (metadata?.postbackConfig) {
      metadata.postbackConfig.enabled = false;

      await this.prisma.affiliate.update({
        where: { id: affiliateId },
        data: { metadata },
      });
    }

    this.logger.log(`Admin disabled postback for affiliate ${affiliateId}`);

    return { success: true, message: 'Postback disabled' };
  }

  @Get('affiliates/:affiliateId/stats')
  @ApiOperation({ summary: 'Get affiliate postback stats (admin)' })
  @ApiResponse({ status: 200, description: 'Postback statistics' })
  async getAffiliateStats(@Request() req: any, @Param('affiliateId') affiliateId: string) {
    const tenantId = req.user.tenantId;

    return this.postbackSender.getPostbackStats(tenantId, affiliateId);
  }
}
