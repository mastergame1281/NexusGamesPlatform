import { Module } from '@nestjs/common';
import { AffiliateService } from './affiliate.service';
import { AffiliateController } from './affiliate.controller';
import { KycService } from './kyc.service';
import { HierarchyService } from './hierarchy.service';

@Module({
  controllers: [AffiliateController],
  providers: [AffiliateService, KycService, HierarchyService],
  exports: [AffiliateService, HierarchyService],
})
export class AffiliateModule {}
