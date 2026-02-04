import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Put,
  Query,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Req,
  BadRequestException,
  Delete,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiConsumes, ApiBody } from '@nestjs/swagger';
import { AffiliateService } from './affiliate.service';
import { KycService } from './kyc.service';
import { HierarchyService } from './hierarchy.service';
import { BankAccountService } from './bank-account.service';
import { DealService } from '../commission/deal.service';
import { CreateAffiliateDto } from './dto/create-affiliate.dto';
import { UpdateAffiliateDto } from './dto/update-affiliate.dto';
import { AssignTierDto } from './dto/assign-tier.dto';
import { CreateBankAccountDto, UpdateBankAccountDto } from './dto/bank-account.dto';
import { CreateMFSAccountDto, UpdateMFSAccountDto } from './dto/mfs-account.dto';
import { MFSAccountService } from './mfs-account.service';
import { DownlineListQueryDto } from './dto/downline-list.dto';
import { UploadKycDto } from './dto/upload-kyc.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';

interface AuthenticatedRequest extends Request {
  user?: {
    sub: string;
    email: string;
    type?: string;
    tenantId?: string;
    roles?: string[];
  };
}

@ApiTags('affiliates')
@Controller('affiliates')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class AffiliateController {
  constructor(
    private readonly affiliateService: AffiliateService,
    private readonly kycService: KycService,
    private readonly hierarchyService: HierarchyService,
    private readonly bankAccountService: BankAccountService,
    private readonly mfsAccountService: MFSAccountService,
    private readonly dealService: DealService,
  ) {}

  /**
   * Extract tenantId from authenticated request
   */
  private getTenantId(req: AuthenticatedRequest): string {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Tenant context required');
    }
    return tenantId;
  }

  /**
   * Check if user is super admin (can access any tenant)
   */
  private isSuperAdmin(req: AuthenticatedRequest): boolean {
    const roles = req.user?.roles || [];
    return roles.includes('SUPER_ADMIN') || roles.includes('super_admin');
  }

  @Post()
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Register new affiliate' })
  create(@Req() req: AuthenticatedRequest, @Body() createAffiliateDto: CreateAffiliateDto) {
    const tenantId = this.getTenantId(req);
    return this.affiliateService.create(tenantId, createAffiliateDto);
  }

  @Get()
  @Roles('admin', 'operator', 'support')
  @ApiOperation({ summary: 'Get all affiliates' })
  findAll(
    @Req() req: AuthenticatedRequest,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('parentId') parentId?: string,
    @Query('search') search?: string,
    @Query('tenantId') queryTenantId?: string,
  ) {
    // Super admin can optionally filter by tenant or see all
    if (this.isSuperAdmin(req) && queryTenantId) {
      return this.affiliateService.findAll(queryTenantId, { status, type, parentId, search });
    }

    const tenantId = this.getTenantId(req);
    return this.affiliateService.findAll(tenantId, { status, type, parentId, search });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get affiliate by ID' })
  findOne(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.affiliateService.findOne(tenantId, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update affiliate' })
  update(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() updateAffiliateDto: UpdateAffiliateDto,
  ) {
    const tenantId = this.getTenantId(req);
    const userId = req.user?.sub;
    const userType = req.user?.type;
    const userRoles = req.user?.roles || [];

    // Admins and operators can update any affiliate
    const isAdminOrOperator = userRoles.includes('admin') || userRoles.includes('operator') ||
                              userRoles.includes('ADMIN') || userRoles.includes('OPERATOR');

    // Affiliates can only update their own profile
    if (!isAdminOrOperator && userType !== 'admin' && userId !== id) {
      throw new BadRequestException('Insufficient permissions: affiliates can only update their own profile');
    }

    return this.affiliateService.update(tenantId, id, updateAffiliateDto);
  }

  @Post(':id/activate')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Activate affiliate' })
  activate(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.affiliateService.activate(tenantId, id);
  }

  @Post(':id/suspend')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Suspend affiliate' })
  suspend(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body('reason') reason?: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.affiliateService.suspend(tenantId, id, reason);
  }

  @Post(':id/terminate')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Terminate affiliate' })
  terminate(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body('reason') reason?: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.affiliateService.terminate(tenantId, id, reason);
  }

  @Post(':id/regenerate-api-key')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Regenerate API key' })
  regenerateApiKey(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.affiliateService.regenerateApiKey(tenantId, id);
  }

  @Put(':id/tier')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Assign affiliate to tier' })
  assignTier(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: AssignTierDto,
  ) {
    const tenantId = this.getTenantId(req);
    return this.affiliateService.assignTier(tenantId, id, dto.tierId);
  }

  // KYC endpoints
  @Post(':id/kyc/submit')
  @ApiOperation({ summary: 'Submit KYC documents' })
  submitKyc(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() kycData: any,
  ) {
    const tenantId = this.getTenantId(req);
    return this.kycService.submitKyc(tenantId, id, kycData);
  }

  @Post(':id/kyc/approve')
  @Roles('admin', 'compliance')
  @ApiOperation({ summary: 'Approve KYC' })
  approveKyc(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body('reviewerId') reviewerId: string,
    @Body('notes') notes?: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.kycService.approveKyc(tenantId, id, reviewerId, notes);
  }

  @Post(':id/kyc/reject')
  @Roles('admin', 'compliance')
  @ApiOperation({ summary: 'Reject KYC' })
  rejectKyc(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body('reviewerId') reviewerId: string,
    @Body('reason') reason: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.kycService.rejectKyc(tenantId, id, reviewerId, reason);
  }

  @Get(':id/kyc/status')
  @ApiOperation({ summary: 'Get KYC status' })
  getKycStatus(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.kycService.getKycStatus(tenantId, id);
  }

  @Post(':id/kyc/upload')
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: 'Upload KYC document' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'KYC document file (JPEG, PNG, GIF, or PDF, max 10MB)',
        },
        documentType: {
          type: 'string',
          enum: [
            'PASSPORT',
            'NATIONAL_ID',
            'DRIVERS_LICENSE',
            'UTILITY_BILL',
            'BANK_STATEMENT',
            'COMPANY_REGISTRATION',
            'TAX_CERTIFICATE',
            'PROOF_OF_ADDRESS',
            'OTHER',
          ],
          description: 'Type of KYC document',
        },
      },
      required: ['file', 'documentType'],
    },
  })
  async uploadKycDocument(
    @Req() req: AuthenticatedRequest,
    @Param('id') affiliateId: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: UploadKycDto,
  ) {
    const tenantId = this.getTenantId(req);
    return this.kycService.uploadDocument(tenantId, affiliateId, file, body.documentType);
  }

  // Hierarchy endpoints
  @Get(':id/hierarchy')
  @ApiOperation({ summary: 'Get affiliate hierarchy' })
  getHierarchy(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.hierarchyService.getHierarchy(tenantId, id);
  }

  @Get(':id/upline')
  @ApiOperation({ summary: 'Get upline affiliates' })
  getUpline(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.hierarchyService.getUpline(tenantId, id);
  }

  @Get(':id/downline')
  @ApiOperation({ summary: 'Get downline tree of sub-affiliates' })
  getDownlineTree(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Query('depth') depth?: string,
  ) {
    const tenantId = this.getTenantId(req);
    const depthNum = Math.min(depth ? parseInt(depth, 10) : 3, 5); // Max 5 levels
    return this.hierarchyService.getDownlineTree(tenantId, id, depthNum);
  }

  @Get(':id/downline/list')
  @ApiOperation({ summary: 'Get paginated list of sub-affiliates' })
  getDownlineList(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Query() query: DownlineListQueryDto,
  ) {
    const tenantId = this.getTenantId(req);
    return this.hierarchyService.getDownlineList(tenantId, id, query);
  }

  @Get(':id/network-stats')
  @ApiOperation({ summary: 'Get network statistics' })
  getNetworkStats(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.hierarchyService.getNetworkStats(tenantId, id);
  }

  // Bank Account endpoints
  @Get(':id/bank-accounts')
  @ApiOperation({ summary: 'Get bank accounts for affiliate' })
  getBankAccounts(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Query('status') status?: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.bankAccountService.findAll(tenantId, id, status);
  }

  @Post(':id/bank-accounts')
  @ApiOperation({ summary: 'Add bank account' })
  createBankAccount(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: CreateBankAccountDto,
  ) {
    const tenantId = this.getTenantId(req);
    return this.bankAccountService.create(tenantId, id, dto);
  }

  @Patch(':id/bank-accounts/:accountId')
  @ApiOperation({ summary: 'Update bank account' })
  updateBankAccount(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('accountId') accountId: string,
    @Body() dto: UpdateBankAccountDto,
  ) {
    const tenantId = this.getTenantId(req);
    return this.bankAccountService.update(tenantId, id, accountId, dto);
  }

  @Delete(':id/bank-accounts/:accountId')
  @ApiOperation({ summary: 'Delete bank account' })
  deleteBankAccount(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('accountId') accountId: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.bankAccountService.delete(tenantId, id, accountId);
  }

  @Post(':id/bank-accounts/:accountId/set-primary')
  @ApiOperation({ summary: 'Set bank account as primary' })
  setPrimaryBankAccount(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('accountId') accountId: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.bankAccountService.setPrimary(tenantId, id, accountId);
  }

  // MFS (Mobile Financial Services) Account endpoints
  @Get(':id/mfs-accounts')
  @ApiOperation({ summary: 'Get MFS accounts for affiliate' })
  getMFSAccounts(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.mfsAccountService.findByAffiliate(tenantId, id);
  }

  @Get(':id/mfs-accounts/:accountId')
  @ApiOperation({ summary: 'Get a specific MFS account' })
  getMFSAccount(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('accountId') accountId: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.mfsAccountService.findOne(tenantId, id, accountId);
  }

  @Post(':id/mfs-accounts')
  @ApiOperation({ summary: 'Create MFS account for affiliate' })
  createMFSAccount(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: CreateMFSAccountDto,
  ) {
    const tenantId = this.getTenantId(req);
    return this.mfsAccountService.create(tenantId, id, dto);
  }

  @Patch(':id/mfs-accounts/:accountId')
  @ApiOperation({ summary: 'Update MFS account' })
  updateMFSAccount(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('accountId') accountId: string,
    @Body() dto: UpdateMFSAccountDto,
  ) {
    const tenantId = this.getTenantId(req);
    return this.mfsAccountService.update(tenantId, id, accountId, dto);
  }

  @Delete(':id/mfs-accounts/:accountId')
  @ApiOperation({ summary: 'Delete MFS account' })
  async deleteMFSAccount(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('accountId') accountId: string,
  ) {
    const tenantId = this.getTenantId(req);
    await this.mfsAccountService.delete(tenantId, id, accountId);
    return { success: true };
  }

  @Post(':id/mfs-accounts/:accountId/set-primary')
  @ApiOperation({ summary: 'Set MFS account as primary' })
  setPrimaryMFSAccount(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('accountId') accountId: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.mfsAccountService.setPrimary(tenantId, id, accountId);
  }

  // Address KYC Verification endpoints
  @Post(':id/kyc/address/submit')
  @ApiOperation({ summary: 'Submit address verification' })
  submitAddressVerification(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() data: {
      documentType: string;
      address: string;
      city: string;
      state: string;
      country: string;
      postalCode: string;
    },
  ) {
    const tenantId = this.getTenantId(req);
    return this.kycService.submitAddressVerification(tenantId, id, data);
  }

  @Get(':id/kyc/address/status')
  @ApiOperation({ summary: 'Get address verification status' })
  getAddressVerificationStatus(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.kycService.getAddressVerificationStatus(tenantId, id);
  }

  // Profile Enhancement endpoints
  @Patch(':id/social-media')
  @ApiOperation({ summary: 'Update social media links' })
  updateSocialMedia(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() socialMedia: {
      facebook?: string;
      twitter?: string;
      instagram?: string;
      linkedin?: string;
      youtube?: string;
      tiktok?: string;
    },
  ) {
    const tenantId = this.getTenantId(req);
    return this.affiliateService.updateSocialMedia(tenantId, id, socialMedia);
  }

  @Get(':id/earnings')
  @ApiOperation({ summary: 'Get earnings by currency' })
  getEarnings(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Query('period') period?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.affiliateService.getEarnings(tenantId, id, period || 'thisMonth', startDate, endDate);
  }

  // Effective Deal endpoints (Tier System)

  @Get(':id/effective-deal')
  @ApiOperation({ summary: 'Get effective deal for affiliate (custom override or tier-based)' })
  getEffectiveDeal(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.dealService.getEffectiveDeal(tenantId, id);
  }

  @Delete(':id/custom-deal')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Remove custom deal for affiliate (revert to tier-based deal)' })
  removeCustomDeal(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.dealService.removeCustomDeal(tenantId, id);
  }
}
