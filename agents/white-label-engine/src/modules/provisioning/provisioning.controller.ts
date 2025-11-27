import { Controller, Post, Get, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { ProvisioningService } from './provisioning.service';

@Controller('provisioning')
@ApiTags('provisioning')
export class ProvisioningController {
  constructor(private readonly provisioningService: ProvisioningService) {}

  @Post(':tenantId')
  @ApiOperation({ summary: 'Start tenant provisioning' })
  @ApiResponse({ status: 201, description: 'Provisioning started' })
  @ApiResponse({ status: 400, description: 'Invalid tenant state' })
  async provisionTenant(@Param('tenantId') tenantId: string) {
    return this.provisioningService.provisionTenant(tenantId);
  }

  @Get(':tenantId/status')
  @ApiOperation({ summary: 'Get provisioning status' })
  @ApiResponse({ status: 200, description: 'Provisioning status' })
  async getProvisioningStatus(@Param('tenantId') tenantId: string) {
    return this.provisioningService.getProvisioningStatus(tenantId);
  }
}
