import { Module, forwardRef } from '@nestjs/common';
import { AffiliateService } from './affiliate.service';
import { AffiliateController } from './affiliate.controller';
import { PartnersController } from './partners.controller';
import { TenantAffiliateConfigController } from './tenant-affiliate-config.controller';
import { KycService } from './kyc.service';
import { HierarchyService } from './hierarchy.service';
import { BankAccountService } from './bank-account.service';
import { MFSAccountService } from './mfs-account.service';
import { TenantAffiliateConfigService } from './tenant-affiliate-config.service';
import { ReportingModule } from '../reporting/reporting.module';
import { CommissionModule } from '../commission/commission.module';

@Module({
  imports: [ReportingModule, forwardRef(() => CommissionModule)],
  controllers: [AffiliateController, PartnersController, TenantAffiliateConfigController],
  providers: [
    AffiliateService,
    KycService,
    HierarchyService,
    BankAccountService,
    MFSAccountService,
    TenantAffiliateConfigService,
  ],
  exports: [AffiliateService, HierarchyService, TenantAffiliateConfigService],
})
export class AffiliateModule {}
