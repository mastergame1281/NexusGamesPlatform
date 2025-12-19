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

@ApiTags('postback')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('affiliates/:affiliateId/postback')
export class PostbackController {
  private readonly logger = new Logger(PostbackController.name);

  constructor(
    private postbackSender: PostbackSenderService,
    private prisma: PrismaService,
  ) {}

  @Get('config')
  @Roles('affiliate', 'admin')
  @ApiOperation({ summary: 'Get postback configuration for affiliate' })
  @ApiResponse({ status: 200, description: 'Postback configuration' })
  async getConfig(@Request() req: any, @Param('affiliateId') affiliateId: string) {
    const tenantId = req.user.tenantId;

    // SECURITY: Validate access - check both affiliateId AND tenantId
    if (req.user.role !== 'admin' && req.user.affiliateId !== affiliateId) {
      throw new Error('Unauthorized access to affiliate postback config');
    }

    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
      select: { metadata: true, tenantId: true },
    });

    if (!affiliate) {
      throw new Error('Affiliate not found');
    }

    // SECURITY: Explicit tenant validation to prevent cross-tenant access
    if (affiliate.tenantId !== tenantId) {
      throw new Error('Unauthorized: Tenant mismatch');
    }

    const metadata = affiliate.metadata as { postbackConfig?: any } | null;
    return metadata?.postbackConfig || { enabled: false };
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

    // SECURITY: Validate access - check both affiliateId AND tenantId
    if (req.user.role !== 'admin' && req.user.affiliateId !== affiliateId) {
      throw new Error('Unauthorized access to affiliate postback config');
    }

    // Get existing affiliate
    const existingAffiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });

    if (!existingAffiliate) {
      throw new Error('Affiliate not found');
    }

    // SECURITY: Explicit tenant validation to prevent cross-tenant access
    if (existingAffiliate.tenantId !== tenantId) {
      throw new Error('Unauthorized: Tenant mismatch');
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

    // SECURITY: Validate access - check both affiliateId AND tenantId
    if (req.user.role !== 'admin' && req.user.affiliateId !== affiliateId) {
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

    if (affiliate.tenantId !== tenantId) {
      throw new Error('Unauthorized: Tenant mismatch');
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

    // SECURITY: Validate access - check both affiliateId AND tenantId
    if (req.user.role !== 'admin' && req.user.affiliateId !== affiliateId) {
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

    if (affiliate.tenantId !== tenantId) {
      throw new Error('Unauthorized: Tenant mismatch');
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

    // SECURITY: Validate access - check both affiliateId AND tenantId
    if (req.user.role !== 'admin' && req.user.affiliateId !== affiliateId) {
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

    if (affiliate.tenantId !== tenantId) {
      throw new Error('Unauthorized: Tenant mismatch');
    }

    return this.postbackSender.getPostbackStats(tenantId, affiliateId);
  }
}
