import {
  Controller,
  Get,
  Post,
  Put,
  Param,
  Body,
  Query,
  Req,
  UseGuards,
  Headers,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiResponse,
  ApiQuery,
  ApiHeader,
} from '@nestjs/swagger';
import { Request } from 'express';
import { IsOptional, IsString, IsEnum, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { KycService } from './kyc.service';
import { ServiceOrJwtAuthGuard } from '../../common/guards/service-or-jwt-auth.guard';
import { DocumentType, VerificationStatus } from './entities/kyc-document.entity';

class UpdateKycStatusDto {
  @IsEnum(['APPROVED', 'REJECTED'])
  status: 'APPROVED' | 'REJECTED';

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

class InitializeKycDto {
  @IsString()
  playerId: string;

  @IsEnum(DocumentType)
  documentType: DocumentType;

  @IsOptional()
  @IsString()
  documentUrl?: string;

  @IsOptional()
  @IsString()
  documentNumber?: string;

  @IsOptional()
  @IsString()
  expiryDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

class VerificationsQueryDto {
  @IsOptional()
  @IsEnum(VerificationStatus)
  status?: VerificationStatus;

  @IsOptional()
  @IsString()
  playerId?: string;

  @IsOptional()
  @IsEnum(DocumentType)
  documentType?: DocumentType;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

class PaginationDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  limit?: number = 100;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number = 0;
}

@ApiTags('Compliance - KYC')
@Controller('compliance/kyc')
@ApiBearerAuth()
export class KycController {
  constructor(private kycService: KycService) {}

  @Get('player/:playerId')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Get player KYC documents' })
  @ApiHeader({ name: 'X-Tenant-ID', required: false })
  @ApiResponse({ status: 200, description: 'Player KYC documents' })
  findByPlayer(
    @Param('playerId') playerId: string,
    @Headers('x-tenant-id') tenantId?: string,
    @Req() req?: Request,
  ) {
    const effectiveTenantId = tenantId || (req as any).user?.tenantId;
    return this.kycService.findByPlayer(playerId, effectiveTenantId);
  }

  @Get('player/:playerId/verified')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Get player KYC verification status' })
  @ApiHeader({ name: 'X-Tenant-ID', required: false })
  @ApiResponse({ status: 200, description: 'Player verification status with level' })
  getVerificationStatus(
    @Param('playerId') playerId: string,
    @Headers('x-tenant-id') tenantId?: string,
    @Req() req?: Request,
  ) {
    const effectiveTenantId = tenantId || (req as any).user?.tenantId;
    return this.kycService.getPlayerVerificationStatus(playerId, effectiveTenantId);
  }

  @Get('verifications')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Get paginated list of KYC verifications with filters' })
  @ApiHeader({ name: 'X-Tenant-ID', required: false })
  @ApiQuery({ name: 'status', enum: VerificationStatus, required: false })
  @ApiQuery({ name: 'playerId', required: false })
  @ApiQuery({ name: 'documentType', enum: DocumentType, required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Paginated KYC verifications' })
  findVerifications(
    @Query() query: VerificationsQueryDto,
    @Headers('x-tenant-id') tenantId?: string,
    @Req() req?: Request,
  ) {
    const effectiveTenantId = tenantId || (req as any).user?.tenantId;
    return this.kycService.findVerifications({
      ...query,
      tenantId: effectiveTenantId,
    });
  }

  @Put(':id/status')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Update KYC document status (approve/reject)' })
  @ApiResponse({ status: 200, description: 'KYC document status updated' })
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateKycStatusDto,
    @Req() req: Request,
  ) {
    const reviewedBy = (req as any).user?.id || (req as any).user?.sub || 'system';
    return this.kycService.updateStatus(id, dto.status, reviewedBy, dto.reason, dto.notes);
  }

  @Post('initialize')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Initialize a new KYC verification request' })
  @ApiHeader({ name: 'X-Tenant-ID', required: false })
  @ApiResponse({ status: 201, description: 'KYC verification request created' })
  initialize(
    @Body() dto: InitializeKycDto,
    @Headers('x-tenant-id') tenantId?: string,
    @Req() req?: Request,
  ) {
    const effectiveTenantId = tenantId || (req as any).user?.tenantId;
    return this.kycService.initialize({
      ...dto,
      tenantId: effectiveTenantId,
    });
  }

  // Legacy endpoints

  @Get('pending')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Get pending KYC documents for review' })
  @ApiHeader({ name: 'X-Tenant-ID', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Paginated list of pending KYC documents' })
  findPending(
    @Query() query: PaginationDto,
    @Headers('x-tenant-id') tenantId?: string,
    @Req() req?: Request,
  ) {
    const effectiveTenantId = tenantId || (req as any).user?.tenantId;
    return this.kycService.findPending(query, effectiveTenantId);
  }

  @Put(':id/verify')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Verify KYC document (legacy)' })
  verify(@Param('id') id: string, @Req() req: Request) {
    const verifiedBy = (req as any).user?.id || (req as any).user?.sub || 'system';
    return this.kycService.verify(id, verifiedBy);
  }

  @Put(':id/reject')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Reject KYC document (legacy)' })
  reject(
    @Param('id') id: string,
    @Body('reason') reason: string,
    @Req() req: Request,
  ) {
    const verifiedBy = (req as any).user?.id || (req as any).user?.sub || 'system';
    return this.kycService.reject(id, reason, verifiedBy);
  }
}
