import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiSecurity } from '@nestjs/swagger';
import { InternalApiKeyGuard } from './guards/internal-api-key.guard';
import { InternalService } from './internal.service';
import { CreateAffiliateFromAuthDto } from './dto/create-affiliate.dto';
import { PlayerRegisteredDto } from './dto/player-registered.dto';
import { Public } from '../../common/decorators/public.decorator';

@ApiTags('Internal API')
@ApiSecurity('internal-api-key')
@Controller('internal')
@Public() // Skip global JWT guard - internal routes use API key auth
@UseGuards(InternalApiKeyGuard)
export class InternalController {
  private readonly logger = new Logger(InternalController.name);

  constructor(private readonly internalService: InternalService) {}

  /**
   * Create affiliate from auth-service
   * POST /api/v1/internal/affiliates
   */
  @Post('affiliates')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create affiliate from auth-service',
    description: 'Called by auth-service after user registration to create domain-specific affiliate record',
  })
  @ApiResponse({ status: 201, description: 'Affiliate created successfully' })
  @ApiResponse({ status: 409, description: 'Affiliate already exists' })
  async createAffiliate(@Body() dto: CreateAffiliateFromAuthDto) {
    this.logger.log(`Creating affiliate from auth-service: ${dto.userId} (${dto.email}) for tenant ${dto.tenantId}`);

    const affiliate = await this.internalService.createAffiliateFromAuth(dto.tenantId, dto);

    return {
      success: true,
      affiliateId: affiliate.id,
      code: affiliate.code,
      email: affiliate.email,
      apiKey: affiliate.apiKey,
    };
  }

  /**
   * Get affiliate by ID
   * GET /api/v1/internal/affiliates/:affiliateId?tenantId=xxx
   */
  @Get('affiliates/:affiliateId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get affiliate by ID',
    description: 'Retrieve affiliate domain data for auth-service token enrichment',
  })
  @ApiResponse({ status: 200, description: 'Affiliate found' })
  @ApiResponse({ status: 404, description: 'Affiliate not found' })
  async getAffiliate(
    @Param('affiliateId') affiliateId: string,
    @Query('tenantId') tenantId: string,
  ) {
    this.logger.debug(`Fetching affiliate: ${affiliateId} for tenant ${tenantId}`);

    const affiliate = await this.internalService.getAffiliate(tenantId, affiliateId);

    return {
      id: affiliate.id,
      code: affiliate.code,
      email: affiliate.contactEmail,
      companyName: affiliate.companyName,
      type: affiliate.type,
      status: affiliate.status,
      tenantId: affiliate.tenantId,
      tierLevel: affiliate.tierLevel,
      parent: affiliate.parent,
    };
  }

  /**
   * Get affiliate claims for token enrichment
   * GET /api/v1/internal/affiliates/:affiliateId/claims?tenantId=xxx
   */
  @Get('affiliates/:affiliateId/claims')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get affiliate claims',
    description: 'Get affiliate-specific claims for JWT token enrichment',
  })
  async getAffiliateClaims(
    @Param('affiliateId') affiliateId: string,
    @Query('tenantId') tenantId: string,
  ) {
    const claims = await this.internalService.getAffiliateClaims(tenantId, affiliateId);

    if (!claims) {
      throw new NotFoundException(`Affiliate ${affiliateId} not found`);
    }

    return claims;
  }

  /**
   * Handle player registration for affiliate attribution
   * POST /api/v1/internal/player-registered
   * Called by gammatrix-core when a player registers with an affiliate code
   */
  @Post('player-registered')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Notify partner-matrix of player registration for affiliate attribution',
    description: 'Called by gammatrix-core after a player registers with an affiliate code or click ID',
  })
  @ApiResponse({ status: 200, description: 'Attribution processed' })
  async playerRegistered(@Body() dto: PlayerRegisteredDto) {
    this.logger.log(`Player registration notification: ${dto.playerId} with affiliateCode=${dto.affiliateCode || 'none'}, clickId=${dto.clickId || 'none'}`);
    return this.internalService.handlePlayerRegistered(dto);
  }

  /**
   * Health check
   * GET /api/v1/internal/health
   */
  @Get('health')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Internal API health check' })
  healthCheck() {
    return {
      status: 'ok',
      service: 'partner-matrix',
      timestamp: new Date().toISOString(),
    };
  }
}
