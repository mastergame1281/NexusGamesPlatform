import {
  Controller,
  Get,
  Post,
  Put,
  Param,
  Body,
  Query,
  UseGuards,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { KycService } from './kyc.service';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { TenantId } from '../common/decorators/tenant.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { JwtPayload } from '../common/guards/jwt-auth.guard';
import {
  InitializeKycDto,
  UploadDocumentDto,
  KycFiltersDto,
  ReviewKycDto,
} from './dto/kyc.dto';

@ApiTags('KYC')
@ApiBearerAuth()
@Controller('kyc')
@UseGuards(RolesGuard)
export class KycController {
  constructor(private readonly kycService: KycService) {}

  @Post('initialize')
  @ApiOperation({ summary: 'Initialize KYC verification for a player' })
  @ApiResponse({ status: HttpStatus.CREATED, description: 'KYC verification created' })
  @Roles('admin', 'compliance', 'service')
  async initializeVerification(
    @TenantId() tenantId: string,
    @Body() dto: InitializeKycDto,
  ) {
    return this.kycService.initializeVerification(
      tenantId,
      dto.playerId,
      {
        firstName: dto.firstName,
        lastName: dto.lastName,
        email: dto.email,
        dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
        nationality: dto.nationality,
        address: dto.address,
      },
      {
        jurisdiction: dto.jurisdiction,
        level: dto.level,
        callbackUrl: dto.callbackUrl,
      },
    );
  }

  @Post(':id/document')
  @ApiOperation({ summary: 'Upload document for KYC verification' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Document uploaded' })
  async uploadDocument(
    @Param('id') id: string,
    @Body() dto: UploadDocumentDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.kycService.uploadDocument(id, user.sub, {
      type: dto.type,
      content: dto.content,
      mimeType: dto.mimeType,
      fileName: dto.fileName,
    });
  }

  @Get('verifications')
  @ApiOperation({ summary: 'Get KYC verifications with filters' })
  @ApiResponse({ status: HttpStatus.OK, description: 'List of verifications' })
  @Roles('admin', 'compliance')
  async getVerifications(
    @TenantId() tenantId: string,
    @Query() filters: KycFiltersDto,
  ) {
    return this.kycService.getVerifications(tenantId, filters);
  }

  @Get('verifications/pending-deadline')
  @ApiOperation({ summary: 'Get verifications approaching deadline' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Pending verifications near deadline' })
  @Roles('admin', 'compliance')
  async getPendingNearDeadline(
    @TenantId() tenantId: string,
    @Query('hours') hours = 24,
  ) {
    return this.kycService.getPendingNearDeadline(tenantId, hours);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get KYC verification details' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Verification details' })
  @Roles('admin', 'compliance')
  async getVerification(@Param('id') id: string) {
    return this.kycService.getVerification(id);
  }

  @Get(':id/sync')
  @ApiOperation({ summary: 'Sync verification status from provider' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Updated verification' })
  @Roles('admin', 'compliance', 'service')
  async syncStatus(@Param('id') id: string) {
    return this.kycService.syncVerificationStatus(id);
  }

  @Put(':id/review')
  @ApiOperation({ summary: 'Manually review KYC verification' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Reviewed verification' })
  @Roles('admin', 'compliance')
  async reviewVerification(
    @Param('id') id: string,
    @Body() dto: ReviewKycDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.kycService.reviewVerification(
      id,
      user.sub,
      dto.status,
      dto.notes,
      dto.rejectionReason,
    );
  }

  @Get('player/:playerId')
  @ApiOperation({ summary: 'Get player KYC status' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Player KYC status' })
  @Roles('admin', 'compliance', 'service')
  async getPlayerVerification(
    @TenantId() tenantId: string,
    @Param('playerId') playerId: string,
  ) {
    const verification = await this.kycService.getPlayerVerification(tenantId, playerId);
    const isVerified = await this.kycService.isVerified(tenantId, playerId);

    return {
      isVerified,
      verification,
    };
  }

  @Get('player/:playerId/verified')
  @ApiOperation({ summary: 'Check if player is KYC verified' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Verification status' })
  @Roles('admin', 'compliance', 'service')
  async isPlayerVerified(
    @TenantId() tenantId: string,
    @Param('playerId') playerId: string,
  ) {
    const isVerified = await this.kycService.isVerified(tenantId, playerId);
    return { playerId, isVerified };
  }

  @Post('webhook/:provider')
  @ApiOperation({ summary: 'KYC provider webhook endpoint' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Webhook processed' })
  @Public()
  async handleWebhook(
    @Param('provider') provider: string,
    @Body() payload: any,
  ) {
    const signature = ''; // Would extract from headers
    await this.kycService.handleWebhook(provider, payload, signature);
    return { status: 'ok' };
  }
}
