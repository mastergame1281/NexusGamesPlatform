import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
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
import { TenantConfigService } from './tenant-config.service';
import { CurrencyService } from './currency.service';
import { TenantController } from './tenant.controller';
import { AuthServiceClient } from '../../clients/auth-service.client';
import { CircuitBreakerService } from '../../common/resilience/circuit-breaker.service';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { KafkaModule } from '../../shared/kafka/kafka.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Tenant,
      TenantDomain,
      TenantTheme,
      TenantConfig,
      TenantAsset,
    ]),
    HttpModule,
    KafkaModule,
  ],
  controllers: [TenantController],
  providers: [
    TenantService,
    ThemeService,
    DomainService,
    AssetService,
    FeatureGateService,
    TenantConfigService,
    CurrencyService,
    AuthServiceClient,
    CircuitBreakerService,
    RolesGuard,
    PermissionsGuard,
  ],
  exports: [
    TenantService,
    ThemeService,
    DomainService,
    AssetService,
    FeatureGateService,
    TenantConfigService,
    CurrencyService,
  ],
})
export class TenantModule {}
