import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Tenant } from './entities/tenant.entity';
import { TenantDomain } from './entities/tenant-domain.entity';
import { TenantTheme } from './entities/tenant-theme.entity';
import { TenantConfig } from './entities/tenant-config.entity';
import { TenantAsset } from './entities/tenant-asset.entity';
import { TenantService } from './tenant.service';
import { ThemeService } from './theme.service';
import { DomainService } from './domain.service';
import { AssetService } from './asset.service';
import { FeatureGateService } from './feature-gate.service';
import { TenantController } from './tenant.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Tenant,
      TenantDomain,
      TenantTheme,
      TenantConfig,
      TenantAsset,
    ]),
  ],
  controllers: [TenantController],
  providers: [TenantService, ThemeService, DomainService, AssetService, FeatureGateService],
  exports: [TenantService, ThemeService, DomainService, AssetService, FeatureGateService],
})
export class TenantModule {}
