import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { Tenant } from './entities/tenant.entity';
import { TenantDomain } from './entities/tenant-domain.entity';
import { TenantTheme } from './entities/tenant-theme.entity';
import { TenantConfig } from './entities/tenant-config.entity';
import { TenantAsset } from './entities/tenant-asset.entity';
import { TenantWebhook } from './entities/tenant-webhook.entity';
import { TenantService } from './tenant.service';
import { TenantDefaultsService } from './services/tenant-defaults.service';
import { TenantProvisioningService } from './services/tenant-provisioning.service';
import { ThemeService } from './theme.service';
import { DomainService } from './domain.service';
import { AssetService } from './asset.service';
import { FeatureGateService } from './feature-gate.service';
import { TenantConfigService } from './tenant-config.service';
import { CurrencyService } from './currency.service';
import { WebhookService } from './webhook.service';
import { TenantController } from './tenant.controller';
import {
  TenantDomainController,
  TenantWebhookController,
  TenantBatchController,
} from './controllers';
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
      TenantWebhook,
    ]),
    HttpModule,
    KafkaModule,
  ],
  controllers: [
    TenantController,
    TenantDomainController,
    TenantWebhookController,
    TenantBatchController,
  ],
  providers: [
    TenantDefaultsService,
    TenantProvisioningService,
    TenantService,
    ThemeService,
    DomainService,
    AssetService,
    FeatureGateService,
    TenantConfigService,
    CurrencyService,
    WebhookService,
    AuthServiceClient,
    CircuitBreakerService,
    RolesGuard,
    PermissionsGuard,
  ],
  exports: [
    TenantService,
    TenantDefaultsService,
    TenantProvisioningService,
    ThemeService,
    DomainService,
    AssetService,
    FeatureGateService,
    TenantConfigService,
    CurrencyService,
    WebhookService,
  ],
})
export class TenantModule {}
