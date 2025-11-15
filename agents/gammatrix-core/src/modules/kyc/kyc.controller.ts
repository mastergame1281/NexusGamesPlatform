import { Controller, Get, Post, Put, Param, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { KycService } from './kyc.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@ApiTags('kyc')
@Controller('kyc')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class KycController {
  constructor(private kycService: KycService) {}

  @Get('player/:playerId')
  @ApiOperation({ summary: 'Get player KYC documents' })
  findByPlayer(@Param('playerId') playerId: string) {
    return this.kycService.findByPlayer(playerId);
  }

  @Put(':id/verify')
  @ApiOperation({ summary: 'Verify KYC document' })
  verify(@Param('id') id: string, @Body('verifiedBy') verifiedBy: string) {
    return this.kycService.verify(id, verifiedBy);
  }

  @Put(':id/reject')
  @ApiOperation({ summary: 'Reject KYC document' })
  reject(
    @Param('id') id: string,
    @Body('reason') reason: string,
    @Body('verifiedBy') verifiedBy: string,
  ) {
    return this.kycService.reject(id, reason, verifiedBy);
  }
}
