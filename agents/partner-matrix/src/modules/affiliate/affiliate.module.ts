import { Module } from '@nestjs/common';
import { AffiliateService } from './affiliate.service';
import { AffiliateController } from './affiliate.controller';
import { PartnersController } from './partners.controller';
import { TenantAffiliateConfigController } from './tenant-affiliate-config.controller';
import { KycService } from './kyc.service';
import { HierarchyService } from './hierarchy.service';
import { BankAccountService } from './bank-account.service';
import { TenantAffiliateConfigService } from './tenant-affiliate-config.service';
import { ReportingModule } from '../reporting/reporting.module';

@Module({
  imports: [ReportingModule],
  controllers: [AffiliateController, PartnersController, TenantAffiliateConfigController],
  providers: [
    AffiliateService,
    KycService,
    HierarchyService,
    BankAccountService,
    TenantAffiliateConfigService,
  ],
  exports: [AffiliateService, HierarchyService, TenantAffiliateConfigService],
})
export class AffiliateModule {}
