import { Controller, Get, Post, Put, Param, Body, Query, UseGuards, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { Request } from 'express';
import { Type } from 'class-transformer';
import { IsOptional, IsInt, Min, Max } from 'class-validator';
import { KycService } from './kyc.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

// DTO for status update
class UpdateKycStatusDto {
  status: 'APPROVED' | 'REJECTED';
  reason?: string;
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
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class KycController {
  constructor(private kycService: KycService) {}

  @Get('pending')
  @ApiOperation({ summary: 'Get pending KYC documents for review' })
  @ApiQuery({ name: 'limit', required: false, type: Number, description: 'Number of results per page (default: 100)' })
  @ApiQuery({ name: 'offset', required: false, type: Number, description: 'Number of results to skip (default: 0)' })
  @ApiResponse({ status: 200, description: 'Paginated list of pending KYC documents' })
  findPending(@Query() query: PaginationDto) {
    return this.kycService.findPending(query);
  }

  @Put(':id/status')
  @ApiOperation({ summary: 'Update KYC document status (approve/reject)' })
  @ApiResponse({ status: 200, description: 'KYC document status updated' })
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateKycStatusDto,
    @Req() req: Request,
  ) {
    const verifiedBy = (req as any).user?.id || (req as any).user?.sub || 'system';
    return this.kycService.updateStatus(id, dto.status, verifiedBy, dto.reason);
  }

  @Get('player/:playerId')
  @ApiOperation({ summary: 'Get player KYC documents' })
  findByPlayer(@Param('playerId') playerId: string) {
    return this.kycService.findByPlayer(playerId);
  }

  @Put(':id/verify')
  @ApiOperation({ summary: 'Verify KYC document (legacy)' })
  verify(@Param('id') id: string, @Body('verifiedBy') verifiedBy: string) {
    return this.kycService.verify(id, verifiedBy);
  }

  @Put(':id/reject')
  @ApiOperation({ summary: 'Reject KYC document (legacy)' })
  reject(
    @Param('id') id: string,
    @Body('reason') reason: string,
    @Body('verifiedBy') verifiedBy: string,
  ) {
    return this.kycService.reject(id, reason, verifiedBy);
  }
}
