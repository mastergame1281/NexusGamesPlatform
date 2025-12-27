import { Module } from '@nestjs/common';
import { AffiliateService } from './affiliate.service';
import { AffiliateController } from './affiliate.controller';
import { PartnersController } from './partners.controller';
import { KycService } from './kyc.service';
import { HierarchyService } from './hierarchy.service';
import { BankAccountService } from './bank-account.service';
import { ReportingModule } from '../reporting/reporting.module';

@Module({
  imports: [ReportingModule],
  controllers: [AffiliateController, PartnersController],
  providers: [AffiliateService, KycService, HierarchyService, BankAccountService],
  exports: [AffiliateService, HierarchyService],
})
export class AffiliateModule {}
