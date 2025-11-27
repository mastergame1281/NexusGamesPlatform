import { Module } from '@nestjs/common';
import { AffiliateService } from './affiliate.service';
import { AffiliateController } from './affiliate.controller';
import { PartnersController } from './partners.controller';
import { KycService } from './kyc.service';
import { HierarchyService } from './hierarchy.service';

@Module({
  controllers: [AffiliateController, PartnersController],
  providers: [AffiliateService, KycService, HierarchyService],
  exports: [AffiliateService, HierarchyService],
})
export class AffiliateModule {}
