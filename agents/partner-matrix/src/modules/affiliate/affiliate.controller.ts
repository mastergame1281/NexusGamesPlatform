import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AffiliateService } from './affiliate.service';
import { KycService } from './kyc.service';
import { HierarchyService } from './hierarchy.service';
import { CreateAffiliateDto } from './dto/create-affiliate.dto';
import { UpdateAffiliateDto } from './dto/update-affiliate.dto';

@ApiTags('affiliates')
@Controller('affiliates')
export class AffiliateController {
  constructor(
    private readonly affiliateService: AffiliateService,
    private readonly kycService: KycService,
    private readonly hierarchyService: HierarchyService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Register new affiliate' })
  create(@Body() createAffiliateDto: CreateAffiliateDto) {
    return this.affiliateService.create(createAffiliateDto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all affiliates' })
  findAll(
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('parentId') parentId?: string,
  ) {
    return this.affiliateService.findAll({ status, type, parentId });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get affiliate by ID' })
  findOne(@Param('id') id: string) {
    return this.affiliateService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update affiliate' })
  update(@Param('id') id: string, @Body() updateAffiliateDto: UpdateAffiliateDto) {
    return this.affiliateService.update(id, updateAffiliateDto);
  }

  @Post(':id/activate')
  @ApiOperation({ summary: 'Activate affiliate' })
  activate(@Param('id') id: string) {
    return this.affiliateService.activate(id);
  }

  @Post(':id/suspend')
  @ApiOperation({ summary: 'Suspend affiliate' })
  suspend(@Param('id') id: string, @Body('reason') reason?: string) {
    return this.affiliateService.suspend(id, reason);
  }

  @Post(':id/terminate')
  @ApiOperation({ summary: 'Terminate affiliate' })
  terminate(@Param('id') id: string, @Body('reason') reason?: string) {
    return this.affiliateService.terminate(id, reason);
  }

  @Post(':id/regenerate-api-key')
  @ApiOperation({ summary: 'Regenerate API key' })
  regenerateApiKey(@Param('id') id: string) {
    return this.affiliateService.regenerateApiKey(id);
  }

  // KYC endpoints
  @Post(':id/kyc/submit')
  @ApiOperation({ summary: 'Submit KYC documents' })
  submitKyc(@Param('id') id: string, @Body() kycData: any) {
    return this.kycService.submitKyc(id, kycData);
  }

  @Post(':id/kyc/approve')
  @ApiOperation({ summary: 'Approve KYC' })
  approveKyc(
    @Param('id') id: string,
    @Body('reviewerId') reviewerId: string,
    @Body('notes') notes?: string,
  ) {
    return this.kycService.approveKyc(id, reviewerId, notes);
  }

  @Post(':id/kyc/reject')
  @ApiOperation({ summary: 'Reject KYC' })
  rejectKyc(
    @Param('id') id: string,
    @Body('reviewerId') reviewerId: string,
    @Body('reason') reason: string,
  ) {
    return this.kycService.rejectKyc(id, reviewerId, reason);
  }

  @Get(':id/kyc/status')
  @ApiOperation({ summary: 'Get KYC status' })
  getKycStatus(@Param('id') id: string) {
    return this.kycService.getKycStatus(id);
  }

  // Hierarchy endpoints
  @Get(':id/hierarchy')
  @ApiOperation({ summary: 'Get affiliate hierarchy' })
  getHierarchy(@Param('id') id: string) {
    return this.hierarchyService.getHierarchy(id);
  }

  @Get(':id/upline')
  @ApiOperation({ summary: 'Get upline affiliates' })
  getUpline(@Param('id') id: string) {
    return this.hierarchyService.getUpline(id);
  }

  @Get(':id/downline')
  @ApiOperation({ summary: 'Get downline affiliates' })
  getDownline(@Param('id') id: string, @Query('depth') depth?: string) {
    return this.hierarchyService.getDownline(id, depth ? parseInt(depth) : 3);
  }

  @Get(':id/network-stats')
  @ApiOperation({ summary: 'Get network statistics' })
  getNetworkStats(@Param('id') id: string) {
    return this.hierarchyService.getNetworkStats(id);
  }
}
