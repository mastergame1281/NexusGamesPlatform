# Tenant Creation Wizard Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a 6-step tenant onboarding wizard and full-page tenant detail editor for the admin portal.

**Architecture:** Multi-step React wizard with context-based state management. Backend changes span 3 services: white-label-engine (domains), money-matrix (bulk providers), partner-matrix (affiliate config). Frontend uses existing component patterns with new wizard components.

**Tech Stack:** NestJS (backend), React 18 + MUI + React Hook Form + Zod (frontend), TypeORM (database), React Query (data fetching)

**Design Doc:** `docs/plans/2025-12-30-tenant-creation-wizard-design.md`

---

## Phase 1: Backend Foundation

### Task 1: Add portalType to TenantDomain Entity

**Files:**
- Modify: `agents/white-label-engine/src/modules/tenant/entities/tenant-domain.entity.ts`
- Create: `agents/white-label-engine/src/migrations/1735570000000-AddPortalTypeToDomain.ts`

**Step 1: Add portalType enum and field to entity**

```typescript
// In tenant-domain.entity.ts, add after SslStatus enum:

export enum PortalType {
  PLAYER = 'player',
  AFFILIATE = 'affiliate',
  ADMIN = 'admin',
}

// Add to TenantDomain class after isSubdomain field:
  @Column({
    type: 'enum',
    enum: PortalType,
    default: PortalType.PLAYER,
  })
  portalType: PortalType;
```

**Step 2: Create migration**

```typescript
// 1735570000000-AddPortalTypeToDomain.ts
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPortalTypeToDomain1735570000000 implements MigrationInterface {
  name = 'AddPortalTypeToDomain1735570000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "public"."tenant_domain_portaltype_enum" AS ENUM('player', 'affiliate', 'admin')
    `);
    await queryRunner.query(`
      ALTER TABLE "tenant_domain" ADD "portalType" "public"."tenant_domain_portaltype_enum" NOT NULL DEFAULT 'player'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "tenant_domain" DROP COLUMN "portalType"`);
    await queryRunner.query(`DROP TYPE "public"."tenant_domain_portaltype_enum"`);
  }
}
```

**Step 3: Verify build**

Run: `cd agents/white-label-engine && npm run build`
Expected: Build succeeds

**Step 4: Commit**

```bash
git add agents/white-label-engine/src/modules/tenant/entities/tenant-domain.entity.ts
git add agents/white-label-engine/src/migrations/1735570000000-AddPortalTypeToDomain.ts
git commit -m "feat(white-label): add portalType field to TenantDomain entity"
```

---

### Task 2: Update DomainService to Support portalType

**Files:**
- Modify: `agents/white-label-engine/src/modules/tenant/domain.service.ts`
- Modify: `agents/white-label-engine/src/modules/tenant/controllers/tenant-domain.controller.ts`

**Step 1: Update create method signature**

```typescript
// In domain.service.ts, update create method:
async create(
  tenantId: string,
  domain: string,
  isPrimary: boolean = false,
  portalType: PortalType = PortalType.PLAYER,
): Promise<TenantDomain> {
  // ... existing validation ...

  const tenantDomain = this.domainRepository.create({
    tenantId,
    domain,
    isPrimary,
    isSubdomain,
    portalType, // Add this line
    status: DomainStatus.PENDING,
    sslStatus: SslStatus.NONE,
    dnsVerified: false,
    dnsRecords: this.generateDnsRecords(domain, isSubdomain),
  });

  return this.domainRepository.save(tenantDomain);
}
```

**Step 2: Add findByPortalType method**

```typescript
// In domain.service.ts, add new method:
async findByTenantIdAndPortalType(tenantId: string, portalType: PortalType): Promise<TenantDomain[]> {
  return this.domainRepository.find({
    where: { tenantId, portalType },
    order: { isPrimary: 'DESC', createdAt: 'DESC' },
  });
}
```

**Step 3: Update controller to accept portalType**

```typescript
// In tenant-domain.controller.ts, update addDomain:
@Post(':id/domains')
@Permissions(['tenant:update:global', 'tenant:update:tenant'], false)
@Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN, DEFAULT_ROLES.TENANT_ADMIN], true)
@ApiOperation({ summary: 'Add domain to tenant' })
async addDomain(
  @Param('id') id: string,
  @Body() body: { domain: string; isPrimary?: boolean; portalType?: PortalType },
) {
  return this.domainService.create(id, body.domain, body.isPrimary, body.portalType);
}
```

**Step 4: Add import for PortalType**

```typescript
// At top of tenant-domain.controller.ts:
import { PortalType } from '../entities/tenant-domain.entity';
```

**Step 5: Verify build**

Run: `cd agents/white-label-engine && npm run build`
Expected: Build succeeds

**Step 6: Commit**

```bash
git add agents/white-label-engine/src/modules/tenant/domain.service.ts
git add agents/white-label-engine/src/modules/tenant/controllers/tenant-domain.controller.ts
git commit -m "feat(white-label): support portalType in domain creation"
```

---

### Task 3: Auto-create Default Domains on Tenant Creation

**Files:**
- Modify: `agents/white-label-engine/src/modules/tenant/services/tenant-provisioning.service.ts`

**Step 1: Add auto-domain creation after tenant creation**

```typescript
// In tenant-provisioning.service.ts, find createTenant method
// After tenant is saved, add:

// Auto-create default domains for all portals
const defaultDomains = [
  { portalType: PortalType.PLAYER, subdomain: `${tenant.slug}.play.nexusgames.xyz` },
  { portalType: PortalType.AFFILIATE, subdomain: `${tenant.slug}.affiliate.nexusgames.xyz` },
  { portalType: PortalType.ADMIN, subdomain: `${tenant.slug}.admin.nexusgames.xyz` },
];

for (const domainConfig of defaultDomains) {
  const domain = this.domainRepository.create({
    tenantId: savedTenant.id,
    domain: domainConfig.subdomain,
    isPrimary: false,
    isSubdomain: true,
    portalType: domainConfig.portalType,
    status: DomainStatus.ACTIVE, // Default subdomains are auto-verified
    sslStatus: SslStatus.ACTIVE, // Wildcard SSL covers subdomains
    dnsVerified: true,
    dnsRecords: [],
  });
  await this.domainRepository.save(domain);
}
```

**Step 2: Add imports**

```typescript
// At top of tenant-provisioning.service.ts:
import { PortalType, DomainStatus, SslStatus } from '../entities/tenant-domain.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { TenantDomain } from '../entities/tenant-domain.entity';

// In constructor, add:
@InjectRepository(TenantDomain)
private domainRepository: Repository<TenantDomain>,
```

**Step 3: Verify build**

Run: `cd agents/white-label-engine && npm run build`
Expected: Build succeeds

**Step 4: Commit**

```bash
git add agents/white-label-engine/src/modules/tenant/services/tenant-provisioning.service.ts
git commit -m "feat(white-label): auto-create default portal domains on tenant creation"
```

---

### Task 4: Create TenantAffiliateConfig Entity (partner-matrix)

**Files:**
- Create: `agents/partner-matrix/src/modules/affiliate/entities/tenant-affiliate-config.entity.ts`
- Create: `agents/partner-matrix/src/migrations/1735570100000-CreateTenantAffiliateConfig.ts`

**Step 1: Create entity file**

```typescript
// tenant-affiliate-config.entity.ts
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum CommissionType {
  REVENUE_SHARE = 'REVENUE_SHARE',
  CPA = 'CPA',
  HYBRID = 'HYBRID',
}

export enum PaymentFrequency {
  WEEKLY = 'WEEKLY',
  BIWEEKLY = 'BIWEEKLY',
  MONTHLY = 'MONTHLY',
}

@Entity('tenant_affiliate_config')
@Index(['tenantId'], { unique: true })
export class TenantAffiliateConfig {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  @Index()
  tenantId: string;

  @Column({
    type: 'enum',
    enum: CommissionType,
    default: CommissionType.REVENUE_SHARE,
  })
  commissionType: CommissionType;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 25.0 })
  revenueSharePercent: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 50.0 })
  cpaAmount: number;

  @Column({ nullable: true })
  trackingDomain: string;

  @Column({ type: 'int', default: 30 })
  cookieDurationDays: number;

  @Column({ type: 'jsonb', default: {} })
  postbackUrls: {
    registration?: string;
    firstDeposit?: string;
    deposit?: string;
    custom?: { event: string; url: string }[];
  };

  @Column({ type: 'jsonb', default: {} })
  defaultDealTemplate: {
    name: string;
    minPayout: number;
    paymentFrequency: PaymentFrequency;
    negativeCarryover: boolean;
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
```

**Step 2: Create migration**

```typescript
// 1735570100000-CreateTenantAffiliateConfig.ts
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateTenantAffiliateConfig1735570100000 implements MigrationInterface {
  name = 'CreateTenantAffiliateConfig1735570100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "public"."tenant_affiliate_config_commissiontype_enum" AS ENUM('REVENUE_SHARE', 'CPA', 'HYBRID')
    `);
    await queryRunner.query(`
      CREATE TABLE "tenant_affiliate_config" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "tenantId" character varying NOT NULL,
        "commissionType" "public"."tenant_affiliate_config_commissiontype_enum" NOT NULL DEFAULT 'REVENUE_SHARE',
        "revenueSharePercent" numeric(5,2) NOT NULL DEFAULT '25.0',
        "cpaAmount" numeric(10,2) NOT NULL DEFAULT '50.0',
        "trackingDomain" character varying,
        "cookieDurationDays" integer NOT NULL DEFAULT '30',
        "postbackUrls" jsonb NOT NULL DEFAULT '{}',
        "defaultDealTemplate" jsonb NOT NULL DEFAULT '{}',
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_tenant_affiliate_config" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_tenant_affiliate_config_tenantId" ON "tenant_affiliate_config" ("tenantId")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_tenant_affiliate_config_tenantId"`);
    await queryRunner.query(`DROP TABLE "tenant_affiliate_config"`);
    await queryRunner.query(`DROP TYPE "public"."tenant_affiliate_config_commissiontype_enum"`);
  }
}
```

**Step 3: Verify build**

Run: `cd agents/partner-matrix && npm run build`
Expected: Build succeeds

**Step 4: Commit**

```bash
git add agents/partner-matrix/src/modules/affiliate/entities/tenant-affiliate-config.entity.ts
git add agents/partner-matrix/src/migrations/1735570100000-CreateTenantAffiliateConfig.ts
git commit -m "feat(partner-matrix): add TenantAffiliateConfig entity"
```

---

### Task 5: Create Affiliate Config Service and Controller

**Files:**
- Create: `agents/partner-matrix/src/modules/affiliate/tenant-affiliate-config.service.ts`
- Create: `agents/partner-matrix/src/modules/affiliate/tenant-affiliate-config.controller.ts`
- Create: `agents/partner-matrix/src/modules/affiliate/dto/tenant-affiliate-config.dto.ts`
- Modify: `agents/partner-matrix/src/modules/affiliate/affiliate.module.ts`

**Step 1: Create DTO**

```typescript
// dto/tenant-affiliate-config.dto.ts
import { IsEnum, IsNumber, IsOptional, IsString, IsObject, Min, Max } from 'class-validator';
import { CommissionType, PaymentFrequency } from '../entities/tenant-affiliate-config.entity';

export class CreateTenantAffiliateConfigDto {
  @IsEnum(CommissionType)
  commissionType: CommissionType;

  @IsNumber()
  @Min(0)
  @Max(100)
  revenueSharePercent: number;

  @IsNumber()
  @Min(0)
  cpaAmount: number;

  @IsString()
  @IsOptional()
  trackingDomain?: string;

  @IsNumber()
  @Min(1)
  @Max(365)
  cookieDurationDays: number;

  @IsObject()
  postbackUrls: {
    registration?: string;
    firstDeposit?: string;
    deposit?: string;
    custom?: { event: string; url: string }[];
  };

  @IsObject()
  defaultDealTemplate: {
    name: string;
    minPayout: number;
    paymentFrequency: PaymentFrequency;
    negativeCarryover: boolean;
  };
}

export class UpdateTenantAffiliateConfigDto extends CreateTenantAffiliateConfigDto {}
```

**Step 2: Create service**

```typescript
// tenant-affiliate-config.service.ts
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantAffiliateConfig } from './entities/tenant-affiliate-config.entity';
import { CreateTenantAffiliateConfigDto, UpdateTenantAffiliateConfigDto } from './dto/tenant-affiliate-config.dto';

@Injectable()
export class TenantAffiliateConfigService {
  constructor(
    @InjectRepository(TenantAffiliateConfig)
    private configRepository: Repository<TenantAffiliateConfig>,
  ) {}

  async create(tenantId: string, dto: CreateTenantAffiliateConfigDto): Promise<TenantAffiliateConfig> {
    const existing = await this.configRepository.findOne({ where: { tenantId } });
    if (existing) {
      return this.update(tenantId, dto);
    }

    const config = this.configRepository.create({
      tenantId,
      ...dto,
    });
    return this.configRepository.save(config);
  }

  async findByTenantId(tenantId: string): Promise<TenantAffiliateConfig> {
    const config = await this.configRepository.findOne({ where: { tenantId } });
    if (!config) {
      throw new NotFoundException(`Affiliate config not found for tenant ${tenantId}`);
    }
    return config;
  }

  async update(tenantId: string, dto: UpdateTenantAffiliateConfigDto): Promise<TenantAffiliateConfig> {
    const config = await this.findByTenantId(tenantId);
    Object.assign(config, dto);
    return this.configRepository.save(config);
  }

  async delete(tenantId: string): Promise<void> {
    const config = await this.findByTenantId(tenantId);
    await this.configRepository.remove(config);
  }
}
```

**Step 3: Create controller**

```typescript
// tenant-affiliate-config.controller.ts
import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard, Roles } from '../../common/guards/roles.guard';
import { TenantAffiliateConfigService } from './tenant-affiliate-config.service';
import { CreateTenantAffiliateConfigDto, UpdateTenantAffiliateConfigDto } from './dto/tenant-affiliate-config.dto';

@ApiTags('tenant-affiliate-config')
@Controller('tenants/:tenantId/affiliate-config')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class TenantAffiliateConfigController {
  constructor(private readonly configService: TenantAffiliateConfigService) {}

  @Post()
  @Roles('admin', 'super_admin')
  @ApiOperation({ summary: 'Create affiliate config for tenant' })
  async create(
    @Param('tenantId') tenantId: string,
    @Body() dto: CreateTenantAffiliateConfigDto,
  ) {
    return this.configService.create(tenantId, dto);
  }

  @Get()
  @Roles('admin', 'super_admin', 'tenant_admin')
  @ApiOperation({ summary: 'Get affiliate config for tenant' })
  async findOne(@Param('tenantId') tenantId: string) {
    return this.configService.findByTenantId(tenantId);
  }

  @Put()
  @Roles('admin', 'super_admin')
  @ApiOperation({ summary: 'Update affiliate config for tenant' })
  async update(
    @Param('tenantId') tenantId: string,
    @Body() dto: UpdateTenantAffiliateConfigDto,
  ) {
    return this.configService.update(tenantId, dto);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles('admin', 'super_admin')
  @ApiOperation({ summary: 'Delete affiliate config for tenant' })
  async delete(@Param('tenantId') tenantId: string) {
    return this.configService.delete(tenantId);
  }
}
```

**Step 4: Update affiliate.module.ts**

```typescript
// Add to imports array:
import { TenantAffiliateConfig } from './entities/tenant-affiliate-config.entity';
import { TenantAffiliateConfigService } from './tenant-affiliate-config.service';
import { TenantAffiliateConfigController } from './tenant-affiliate-config.controller';

// In @Module decorator:
// Add TenantAffiliateConfig to TypeOrmModule.forFeature([...])
// Add TenantAffiliateConfigService to providers
// Add TenantAffiliateConfigController to controllers
```

**Step 5: Verify build**

Run: `cd agents/partner-matrix && npm run build`
Expected: Build succeeds

**Step 6: Commit**

```bash
git add agents/partner-matrix/src/modules/affiliate/
git commit -m "feat(partner-matrix): add tenant affiliate config service and controller"
```

---

### Task 6: Add Bulk Provider Endpoint (money-matrix)

**Files:**
- Modify: `agents/money-matrix/src/modules/providers/controllers/tenant-provider.controller.ts`
- Modify: `agents/money-matrix/src/modules/providers/services/tenant-provider.service.ts`
- Create: `agents/money-matrix/src/modules/providers/dto/bulk-enable-providers.dto.ts`

**Step 1: Create bulk DTO**

```typescript
// dto/bulk-enable-providers.dto.ts
import { IsArray, ValidateNested, IsString, IsBoolean, IsOptional, IsObject } from 'class-validator';
import { Type } from 'class-transformer';

export class ProviderConfigItem {
  @IsString()
  providerId: string;

  @IsObject()
  credentials: Record<string, string>;

  @IsObject()
  @IsOptional()
  config?: Record<string, any>;

  @IsBoolean()
  @IsOptional()
  isDefault?: boolean;
}

export class BulkEnableProvidersDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProviderConfigItem)
  providers: ProviderConfigItem[];
}
```

**Step 2: Add bulk method to service**

```typescript
// In tenant-provider.service.ts, add method:
async bulkEnableProviders(
  tenantId: string,
  configs: ProviderConfigItem[],
): Promise<TenantProvider[]> {
  const results: TenantProvider[] = [];

  for (const config of configs) {
    const provider = await this.enableProvider(tenantId, config.providerId, {
      credentials: config.credentials,
      config: config.config,
    });

    if (config.isDefault) {
      await this.setDefaultProvider(tenantId, config.providerId);
    }

    results.push(provider);
  }

  return results;
}
```

**Step 3: Add bulk endpoint to controller**

```typescript
// In tenant-provider.controller.ts, add:
import { BulkEnableProvidersDto } from '../dto/bulk-enable-providers.dto';

@Post('bulk')
@Roles('admin')
@ApiOperation({ summary: 'Bulk enable and configure payment providers for tenant' })
@HttpCode(HttpStatus.CREATED)
async bulkEnableProviders(
  @Req() req: AuthenticatedRequest,
  @Body() dto: BulkEnableProvidersDto,
) {
  const tenantId = this.getTenantId(req);
  const providers = await this.tenantProviderService.bulkEnableProviders(tenantId, dto.providers);

  this.logger.log(`Bulk enabled ${providers.length} providers for tenant ${tenantId} by ${req.user?.email}`);

  return {
    success: true,
    message: `${providers.length} providers configured`,
    data: providers.map((p) => ({
      ...p,
      credentials: undefined,
    })),
  };
}
```

**Step 4: Verify build**

Run: `cd agents/money-matrix && npm run build`
Expected: Build succeeds

**Step 5: Commit**

```bash
git add agents/money-matrix/src/modules/providers/
git commit -m "feat(money-matrix): add bulk provider enable endpoint"
```

---

## Phase 2: Frontend Wizard

### Task 7: Create Wizard Context and Types

**Files:**
- Create: `G:/nexdev/NexusGamesFrontend/nexus-admin-portal/src/components/tenants/wizard/WizardContext.tsx`
- Modify: `G:/nexdev/NexusGamesFrontend/nexus-admin-portal/src/types/index.ts`

**Step 1: Add new types**

```typescript
// In types/index.ts, add:

export type PortalType = 'player' | 'affiliate' | 'admin';

export type CommissionType = 'REVENUE_SHARE' | 'CPA' | 'HYBRID';

export type PaymentFrequency = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';

export interface TenantAffiliateConfig {
  commissionType: CommissionType;
  revenueSharePercent: number;
  cpaAmount: number;
  trackingDomain?: string;
  cookieDurationDays: number;
  postbackUrls: {
    registration?: string;
    firstDeposit?: string;
    deposit?: string;
    custom?: { event: string; url: string }[];
  };
  defaultDealTemplate: {
    name: string;
    minPayout: number;
    paymentFrequency: PaymentFrequency;
    negativeCarryover: boolean;
  };
}

export interface WizardDomainConfig {
  player?: { customDomain?: string };
  affiliate?: { customDomain?: string };
}

export interface WizardProviderConfig {
  providerId: string;
  providerName: string;
  credentials: Record<string, string>;
  isDefault: boolean;
}

export interface TenantWizardData {
  // Step 1: Basic Info
  basicInfo: {
    name: string;
    slug: string;
    subdomain: string;
    ownerName: string;
    ownerEmail: string;
    ownerPhone?: string;
    companyName: string;
    companyRegistration?: string;
    taxId?: string;
    country: string;
    tier: TenantTier;
    description?: string;
  };
  // Step 2: Domains
  domains: WizardDomainConfig;
  // Step 3: Payment Providers
  providers: WizardProviderConfig[];
  // Step 4: Affiliate Settings
  affiliate: TenantAffiliateConfig;
  // Step 5: Branding
  branding: {
    logoUrl?: string;
    logoDarkUrl?: string;
    faviconUrl?: string;
    colors: {
      primary: string;
      secondary: string;
      accent: string;
      background: string;
      text: string;
      error: string;
    };
    fontFamily: string;
    borderRadius: string;
  };
}
```

**Step 2: Create WizardContext**

```typescript
// WizardContext.tsx
import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';
import type { TenantWizardData, TenantTier } from '../../../types';

interface WizardContextType {
  currentStep: number;
  data: TenantWizardData;
  setStep: (step: number) => void;
  nextStep: () => void;
  prevStep: () => void;
  updateData: <K extends keyof TenantWizardData>(key: K, value: TenantWizardData[K]) => void;
  resetWizard: () => void;
  isStepValid: (step: number) => boolean;
}

const defaultData: TenantWizardData = {
  basicInfo: {
    name: '',
    slug: '',
    subdomain: '',
    ownerName: '',
    ownerEmail: '',
    companyName: '',
    country: '',
    tier: 'STARTER' as TenantTier,
  },
  domains: {},
  providers: [],
  affiliate: {
    commissionType: 'REVENUE_SHARE',
    revenueSharePercent: 25,
    cpaAmount: 50,
    cookieDurationDays: 30,
    postbackUrls: {},
    defaultDealTemplate: {
      name: 'Standard Partner Deal',
      minPayout: 100,
      paymentFrequency: 'MONTHLY',
      negativeCarryover: true,
    },
  },
  branding: {
    colors: {
      primary: '#1976d2',
      secondary: '#dc004e',
      accent: '#ff9800',
      background: '#ffffff',
      text: '#212121',
      error: '#f44336',
    },
    fontFamily: 'Inter',
    borderRadius: '8px',
  },
};

const WizardContext = createContext<WizardContextType | undefined>(undefined);

export const WizardProvider = ({ children }: { children: ReactNode }) => {
  const [currentStep, setCurrentStep] = useState(0);
  const [data, setData] = useState<TenantWizardData>(defaultData);

  const setStep = useCallback((step: number) => {
    if (step >= 0 && step <= 5) {
      setCurrentStep(step);
    }
  }, []);

  const nextStep = useCallback(() => {
    setCurrentStep((prev) => Math.min(prev + 1, 5));
  }, []);

  const prevStep = useCallback(() => {
    setCurrentStep((prev) => Math.max(prev - 1, 0));
  }, []);

  const updateData = useCallback(<K extends keyof TenantWizardData>(key: K, value: TenantWizardData[K]) => {
    setData((prev) => ({ ...prev, [key]: value }));
  }, []);

  const resetWizard = useCallback(() => {
    setCurrentStep(0);
    setData(defaultData);
  }, []);

  const isStepValid = useCallback((step: number): boolean => {
    switch (step) {
      case 0: // Basic Info
        const { name, slug, ownerName, ownerEmail, companyName, country } = data.basicInfo;
        return !!(name && slug && ownerName && ownerEmail && companyName && country);
      case 1: // Domains - always valid (custom domains optional)
        return true;
      case 2: // Providers
        return data.providers.length > 0 && data.providers.some((p) => p.isDefault);
      case 3: // Affiliate
        return data.affiliate.commissionType !== undefined;
      case 4: // Branding
        return !!data.branding.colors.primary;
      case 5: // Review
        return true;
      default:
        return false;
    }
  }, [data]);

  return (
    <WizardContext.Provider value={{ currentStep, data, setStep, nextStep, prevStep, updateData, resetWizard, isStepValid }}>
      {children}
    </WizardContext.Provider>
  );
};

export const useWizard = () => {
  const context = useContext(WizardContext);
  if (!context) {
    throw new Error('useWizard must be used within WizardProvider');
  }
  return context;
};

export default WizardContext;
```

**Step 3: Verify frontend build**

Run: `cd /g/nexdev/NexusGamesFrontend/nexus-admin-portal && npm run build`
Expected: Build succeeds

**Step 4: Commit**

```bash
cd /g/nexdev/NexusGamesFrontend/nexus-admin-portal
git add src/components/tenants/wizard/WizardContext.tsx src/types/index.ts
git commit -m "feat(admin-portal): add tenant wizard context and types"
```

---

### Task 8: Create TenantWizard Container Component

**Files:**
- Create: `G:/nexdev/NexusGamesFrontend/nexus-admin-portal/src/components/tenants/wizard/TenantWizard.tsx`
- Create: `G:/nexdev/NexusGamesFrontend/nexus-admin-portal/src/components/tenants/wizard/WizardStepper.tsx`
- Create: `G:/nexdev/NexusGamesFrontend/nexus-admin-portal/src/components/tenants/wizard/index.ts`

**Step 1: Create WizardStepper**

```typescript
// WizardStepper.tsx
import { type FC } from 'react';
import { Stepper, Step, StepLabel, Box } from '@mui/material';
import { useWizard } from './WizardContext';

const steps = [
  'Basic Info',
  'Domains',
  'Payments',
  'Affiliate',
  'Branding',
  'Review',
];

export const WizardStepper: FC = () => {
  const { currentStep, setStep, isStepValid } = useWizard();

  return (
    <Box sx={{ width: '100%', mb: 4 }}>
      <Stepper activeStep={currentStep} alternativeLabel>
        {steps.map((label, index) => (
          <Step
            key={label}
            completed={index < currentStep}
            sx={{ cursor: index < currentStep ? 'pointer' : 'default' }}
            onClick={() => index < currentStep && setStep(index)}
          >
            <StepLabel>{label}</StepLabel>
          </Step>
        ))}
      </Stepper>
    </Box>
  );
};

export default WizardStepper;
```

**Step 2: Create TenantWizard container**

```typescript
// TenantWizard.tsx
import { type FC } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  IconButton,
} from '@mui/material';
import { Close as CloseIcon } from '@mui/icons-material';
import { WizardProvider, useWizard } from './WizardContext';
import { WizardStepper } from './WizardStepper';
import { BasicInfoStep } from './BasicInfoStep';
import { DomainsStep } from './DomainsStep';
import { PaymentProvidersStep } from './PaymentProvidersStep';
import { AffiliateSettingsStep } from './AffiliateSettingsStep';
import { BrandingStep } from './BrandingStep';
import { ReviewStep } from './ReviewStep';

interface TenantWizardProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (tenantId: string) => void;
}

const WizardContent: FC<{ onClose: () => void; onSuccess: (tenantId: string) => void }> = ({ onClose, onSuccess }) => {
  const { currentStep, nextStep, prevStep, isStepValid, data, resetWizard } = useWizard();

  const handleClose = () => {
    resetWizard();
    onClose();
  };

  const renderStep = () => {
    switch (currentStep) {
      case 0:
        return <BasicInfoStep />;
      case 1:
        return <DomainsStep />;
      case 2:
        return <PaymentProvidersStep />;
      case 3:
        return <AffiliateSettingsStep />;
      case 4:
        return <BrandingStep />;
      case 5:
        return <ReviewStep onSuccess={onSuccess} />;
      default:
        return null;
    }
  };

  return (
    <>
      <DialogTitle>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="h6">Create New Tenant</Typography>
          <IconButton onClick={handleClose} size="small">
            <CloseIcon />
          </IconButton>
        </Box>
      </DialogTitle>
      <DialogContent>
        <WizardStepper />
        <Box sx={{ minHeight: 400 }}>{renderStep()}</Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={handleClose}>Cancel</Button>
        {currentStep > 0 && (
          <Button onClick={prevStep} variant="outlined">
            Back
          </Button>
        )}
        {currentStep < 5 && (
          <Button onClick={nextStep} variant="contained" disabled={!isStepValid(currentStep)}>
            Next
          </Button>
        )}
      </DialogActions>
    </>
  );
};

export const TenantWizard: FC<TenantWizardProps> = ({ open, onClose, onSuccess }) => {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <WizardProvider>
        <WizardContent onClose={onClose} onSuccess={onSuccess} />
      </WizardProvider>
    </Dialog>
  );
};

export default TenantWizard;
```

**Step 3: Create index export**

```typescript
// index.ts
export { TenantWizard } from './TenantWizard';
export { WizardProvider, useWizard } from './WizardContext';
export { WizardStepper } from './WizardStepper';
```

**Step 4: Create placeholder step components**

Create placeholder files for each step (will be implemented in subsequent tasks):
- `BasicInfoStep.tsx`
- `DomainsStep.tsx`
- `PaymentProvidersStep.tsx`
- `AffiliateSettingsStep.tsx`
- `BrandingStep.tsx`
- `ReviewStep.tsx`

Each with basic structure:

```typescript
// Example: BasicInfoStep.tsx (placeholder)
import { type FC } from 'react';
import { Box, Typography } from '@mui/material';

export const BasicInfoStep: FC = () => {
  return (
    <Box>
      <Typography variant="h6" gutterBottom>Basic Information</Typography>
      <Typography color="text.secondary">Step implementation pending</Typography>
    </Box>
  );
};

export default BasicInfoStep;
```

**Step 5: Commit**

```bash
cd /g/nexdev/NexusGamesFrontend/nexus-admin-portal
git add src/components/tenants/wizard/
git commit -m "feat(admin-portal): add tenant wizard container and stepper"
```

---

### Task 9: Implement BasicInfoStep

**Files:**
- Modify: `G:/nexdev/NexusGamesFrontend/nexus-admin-portal/src/components/tenants/wizard/BasicInfoStep.tsx`

**Step 1: Implement full BasicInfoStep**

```typescript
// BasicInfoStep.tsx
import { type FC, useEffect } from 'react';
import { Box, Grid, TextField, FormControl, InputLabel, Select, MenuItem, Typography } from '@mui/material';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useWizard } from './WizardContext';
import type { TenantTier } from '../../../types';

const basicInfoSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(100),
  slug: z.string().min(2).max(50).regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens'),
  subdomain: z.string().min(2).max(50).regex(/^[a-z0-9-]+$/, 'Subdomain must be lowercase alphanumeric with hyphens'),
  ownerName: z.string().min(2, 'Owner name required').max(100),
  ownerEmail: z.string().email('Valid email required'),
  ownerPhone: z.string().optional(),
  companyName: z.string().min(2, 'Company name required').max(100),
  companyRegistration: z.string().optional(),
  taxId: z.string().optional(),
  country: z.string().min(2, 'Country required'),
  tier: z.enum(['STARTER', 'PROFESSIONAL', 'ENTERPRISE']),
  description: z.string().optional(),
});

type BasicInfoFormData = z.infer<typeof basicInfoSchema>;

const countries = [
  { code: 'US', name: 'United States' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'BR', name: 'Brazil' },
  { code: 'DE', name: 'Germany' },
  { code: 'FR', name: 'France' },
  // Add more as needed
];

const tiers: TenantTier[] = ['STARTER', 'PROFESSIONAL', 'ENTERPRISE'];

export const BasicInfoStep: FC = () => {
  const { data, updateData } = useWizard();

  const { control, watch, setValue, formState: { errors } } = useForm<BasicInfoFormData>({
    resolver: zodResolver(basicInfoSchema),
    defaultValues: data.basicInfo,
    mode: 'onChange',
  });

  const name = watch('name');

  // Auto-generate slug from name
  useEffect(() => {
    if (name) {
      const generatedSlug = name
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .slice(0, 50);
      setValue('slug', generatedSlug);
      setValue('subdomain', generatedSlug);
    }
  }, [name, setValue]);

  // Sync form changes to wizard context
  const watchAll = watch();
  useEffect(() => {
    updateData('basicInfo', watchAll as typeof data.basicInfo);
  }, [watchAll, updateData]);

  return (
    <Box>
      <Typography variant="subtitle1" color="text.secondary" sx={{ mb: 3 }}>
        Enter the basic information for the new tenant
      </Typography>

      <Grid container spacing={2}>
        <Grid item xs={12} sm={6}>
          <Controller
            name="name"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                label="Tenant Name"
                fullWidth
                required
                error={!!errors.name}
                helperText={errors.name?.message}
              />
            )}
          />
        </Grid>
        <Grid item xs={12} sm={3}>
          <Controller
            name="slug"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                label="Slug"
                fullWidth
                required
                error={!!errors.slug}
                helperText={errors.slug?.message || 'Auto-generated from name'}
              />
            )}
          />
        </Grid>
        <Grid item xs={12} sm={3}>
          <Controller
            name="subdomain"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                label="Subdomain"
                fullWidth
                required
                error={!!errors.subdomain}
                helperText={errors.subdomain?.message}
              />
            )}
          />
        </Grid>

        <Grid item xs={12}>
          <Typography variant="subtitle2" sx={{ mt: 2, mb: 1 }}>Owner Details</Typography>
        </Grid>

        <Grid item xs={12} sm={4}>
          <Controller
            name="ownerName"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                label="Owner Name"
                fullWidth
                required
                error={!!errors.ownerName}
                helperText={errors.ownerName?.message}
              />
            )}
          />
        </Grid>
        <Grid item xs={12} sm={4}>
          <Controller
            name="ownerEmail"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                label="Owner Email"
                type="email"
                fullWidth
                required
                error={!!errors.ownerEmail}
                helperText={errors.ownerEmail?.message}
              />
            )}
          />
        </Grid>
        <Grid item xs={12} sm={4}>
          <Controller
            name="ownerPhone"
            control={control}
            render={({ field }) => (
              <TextField {...field} label="Owner Phone" fullWidth />
            )}
          />
        </Grid>

        <Grid item xs={12}>
          <Typography variant="subtitle2" sx={{ mt: 2, mb: 1 }}>Company Details</Typography>
        </Grid>

        <Grid item xs={12} sm={4}>
          <Controller
            name="companyName"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                label="Company Name"
                fullWidth
                required
                error={!!errors.companyName}
                helperText={errors.companyName?.message}
              />
            )}
          />
        </Grid>
        <Grid item xs={12} sm={4}>
          <Controller
            name="companyRegistration"
            control={control}
            render={({ field }) => (
              <TextField {...field} label="Company Registration" fullWidth />
            )}
          />
        </Grid>
        <Grid item xs={12} sm={4}>
          <Controller
            name="taxId"
            control={control}
            render={({ field }) => (
              <TextField {...field} label="Tax ID / VAT" fullWidth />
            )}
          />
        </Grid>

        <Grid item xs={12} sm={4}>
          <Controller
            name="country"
            control={control}
            render={({ field }) => (
              <FormControl fullWidth required error={!!errors.country}>
                <InputLabel>Country</InputLabel>
                <Select {...field} label="Country">
                  {countries.map((c) => (
                    <MenuItem key={c.code} value={c.code}>{c.name}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}
          />
        </Grid>
        <Grid item xs={12} sm={4}>
          <Controller
            name="tier"
            control={control}
            render={({ field }) => (
              <FormControl fullWidth required>
                <InputLabel>Tier</InputLabel>
                <Select {...field} label="Tier">
                  {tiers.map((t) => (
                    <MenuItem key={t} value={t}>{t}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}
          />
        </Grid>

        <Grid item xs={12}>
          <Controller
            name="description"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                label="Description"
                fullWidth
                multiline
                rows={2}
                helperText="Internal notes about this tenant"
              />
            )}
          />
        </Grid>
      </Grid>
    </Box>
  );
};

export default BasicInfoStep;
```

**Step 2: Commit**

```bash
cd /g/nexdev/NexusGamesFrontend/nexus-admin-portal
git add src/components/tenants/wizard/BasicInfoStep.tsx
git commit -m "feat(admin-portal): implement BasicInfoStep with auto-slug generation"
```

---

### Task 10-14: Implement Remaining Steps

*Note: Tasks 10-14 follow the same pattern as Task 9. Each step implementation includes:*

- **Task 10: DomainsStep** - Player/Affiliate custom domain inputs with default subdomain display
- **Task 11: PaymentProvidersStep** - Provider selection with expandable credential forms
- **Task 12: AffiliateSettingsStep** - Commission, tracking, postback configuration
- **Task 13: BrandingStep** - Reuse existing TenantBrandingForm component
- **Task 14: ReviewStep** - Summary display with edit buttons and create mutation

*Each task should be committed separately.*

---

## Phase 3: Detail Page

### Task 15: Create TenantDetailPage Route

**Files:**
- Create: `G:/nexdev/NexusGamesFrontend/nexus-admin-portal/src/pages/TenantDetailPage.tsx`
- Modify: `G:/nexdev/NexusGamesFrontend/nexus-admin-portal/src/App.tsx`

**Step 1: Create TenantDetailPage**

```typescript
// TenantDetailPage.tsx
import { useState, type FC } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  Tabs,
  Tab,
  Button,
  Chip,
  IconButton,
  Paper,
} from '@mui/material';
import { ArrowBack as BackIcon } from '@mui/icons-material';
import { useTenantQuery } from '../hooks/useWhiteLabel';
import {
  TenantConfigEditor,
  TenantBrandingForm,
  TenantUsageStats,
  TenantDomainsManager,
  TenantWebhooksManager,
} from '../components/tenants';
import { TenantBasicInfoForm } from '../components/tenants/TenantBasicInfoForm';
import { TenantPaymentProviders } from '../components/tenants/TenantPaymentProviders';
import { TenantAffiliateSettings } from '../components/tenants/TenantAffiliateSettings';

const tabs = [
  'Overview',
  'Basic Info',
  'Domains',
  'Payments',
  'Affiliate',
  'Branding',
  'Config',
  'Currencies',
  'Webhooks',
  'API Keys',
  'Usage',
  'Billing',
];

const TenantDetailPage: FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState(0);

  const { data: tenant, isLoading } = useTenantQuery(id || '');

  if (isLoading) {
    return <Typography>Loading...</Typography>;
  }

  if (!tenant) {
    return <Typography>Tenant not found</Typography>;
  }

  return (
    <Box>
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3 }}>
        <IconButton onClick={() => navigate('/tenants')}>
          <BackIcon />
        </IconButton>
        <Box sx={{ flex: 1 }}>
          <Typography variant="h4" fontWeight={700}>{tenant.name}</Typography>
          <Typography variant="body2" color="text.secondary">
            {tenant.subdomain}.nexusgames.xyz
          </Typography>
        </Box>
        <Chip label={tenant.status} color={tenant.status === 'ACTIVE' ? 'success' : 'warning'} />
        <Chip label={tenant.tier} variant="outlined" />
      </Box>

      {/* Tabs */}
      <Paper sx={{ mb: 3 }}>
        <Tabs
          value={activeTab}
          onChange={(_, v) => setActiveTab(v)}
          variant="scrollable"
          scrollButtons="auto"
        >
          {tabs.map((tab) => (
            <Tab key={tab} label={tab} />
          ))}
        </Tabs>
      </Paper>

      {/* Tab Content */}
      <Box sx={{ minHeight: 400 }}>
        {activeTab === 0 && <Typography>Overview content</Typography>}
        {activeTab === 1 && <TenantBasicInfoForm tenantId={id!} />}
        {activeTab === 2 && <TenantDomainsManager tenantId={id!} />}
        {activeTab === 3 && <TenantPaymentProviders tenantId={id!} />}
        {activeTab === 4 && <TenantAffiliateSettings tenantId={id!} />}
        {activeTab === 5 && <Typography>Branding content</Typography>}
        {/* ... other tabs */}
      </Box>
    </Box>
  );
};

export default TenantDetailPage;
```

**Step 2: Add route to App.tsx**

```typescript
// In App.tsx, add import:
import TenantDetailPage from './pages/TenantDetailPage';

// Add route inside Routes:
<Route path="/tenants/:id" element={<TenantDetailPage />} />
```

**Step 3: Commit**

```bash
cd /g/nexdev/NexusGamesFrontend/nexus-admin-portal
git add src/pages/TenantDetailPage.tsx src/App.tsx
git commit -m "feat(admin-portal): add TenantDetailPage with tabbed layout"
```

---

### Tasks 16-18: Implement Detail Page Tabs

- **Task 16: TenantBasicInfoForm** - Editable form for tenant basic info
- **Task 17: TenantPaymentProviders** - Provider management component
- **Task 18: TenantAffiliateSettings** - Affiliate config editor

---

## Phase 4: Integration & Polish

### Task 19: Wire Wizard to TenantsPage

**Files:**
- Modify: `G:/nexdev/NexusGamesFrontend/nexus-admin-portal/src/pages/TenantsPage.tsx`

**Step 1: Replace create dialog with wizard**

```typescript
// In TenantsPage.tsx:

// Replace import:
import { TenantWizard } from '../components/tenants/wizard';

// Replace createDialogOpen state usage with:
const [wizardOpen, setWizardOpen] = useState(false);

// Replace Dialog with:
<TenantWizard
  open={wizardOpen}
  onClose={() => setWizardOpen(false)}
  onSuccess={(tenantId) => {
    setWizardOpen(false);
    navigate(`/tenants/${tenantId}`);
  }}
/>

// Update Add Tenant button:
<Button onClick={() => setWizardOpen(true)}>Add Tenant</Button>
```

**Step 2: Update row click to navigate to detail page**

```typescript
// In DataTable actions:
onClick={() => navigate(`/tenants/${tenant.id}`)}
```

**Step 3: Commit**

```bash
cd /g/nexdev/NexusGamesFrontend/nexus-admin-portal
git add src/pages/TenantsPage.tsx
git commit -m "feat(admin-portal): integrate tenant wizard into TenantsPage"
```

---

### Task 20: Add API Hooks for New Endpoints

**Files:**
- Modify: `G:/nexdev/NexusGamesFrontend/nexus-admin-portal/src/hooks/useWhiteLabel.ts`
- Create: `G:/nexdev/NexusGamesFrontend/nexus-admin-portal/src/hooks/usePartnerMatrix.ts`

**Step 1: Add bulk provider mutation**

```typescript
// In useWhiteLabel.ts:
export const useBulkEnableProviders = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ tenantId, providers }: { tenantId: string; providers: any[] }) => {
      const response = await api.post(`/money/api/v1/tenant-providers/bulk`, { providers }, {
        headers: { 'X-Tenant-ID': tenantId },
      });
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tenant-providers'] });
    },
  });
};
```

**Step 2: Create usePartnerMatrix hook**

```typescript
// usePartnerMatrix.ts
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import type { TenantAffiliateConfig } from '../types';

export const useTenantAffiliateConfig = (tenantId: string) => {
  return useQuery({
    queryKey: ['tenant-affiliate-config', tenantId],
    queryFn: async () => {
      const response = await api.get(`/partner/api/v1/tenants/${tenantId}/affiliate-config`);
      return response.data as TenantAffiliateConfig;
    },
    enabled: !!tenantId,
  });
};

export const useCreateTenantAffiliateConfig = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ tenantId, config }: { tenantId: string; config: TenantAffiliateConfig }) => {
      const response = await api.post(`/partner/api/v1/tenants/${tenantId}/affiliate-config`, config);
      return response.data;
    },
    onSuccess: (_, { tenantId }) => {
      queryClient.invalidateQueries({ queryKey: ['tenant-affiliate-config', tenantId] });
    },
  });
};

export const useUpdateTenantAffiliateConfig = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ tenantId, config }: { tenantId: string; config: Partial<TenantAffiliateConfig> }) => {
      const response = await api.put(`/partner/api/v1/tenants/${tenantId}/affiliate-config`, config);
      return response.data;
    },
    onSuccess: (_, { tenantId }) => {
      queryClient.invalidateQueries({ queryKey: ['tenant-affiliate-config', tenantId] });
    },
  });
};
```

**Step 3: Commit**

```bash
cd /g/nexdev/NexusGamesFrontend/nexus-admin-portal
git add src/hooks/useWhiteLabel.ts src/hooks/usePartnerMatrix.ts
git commit -m "feat(admin-portal): add hooks for bulk providers and affiliate config"
```

---

### Task 21: Final Integration Test

**Step 1: Run all backend builds**

```bash
cd /g/nexdev/NexusGamesPlatform
cd agents/white-label-engine && npm run build
cd ../money-matrix && npm run build
cd ../partner-matrix && npm run build
```

**Step 2: Run frontend build**

```bash
cd /g/nexdev/NexusGamesFrontend/nexus-admin-portal
npm run build
```

**Step 3: Manual testing checklist**

- [ ] Create tenant wizard opens
- [ ] All 6 steps are navigable
- [ ] Basic info auto-generates slug
- [ ] Domains step shows default subdomains
- [ ] Payment providers can be configured
- [ ] Affiliate settings form works
- [ ] Branding preview updates live
- [ ] Review step shows all data
- [ ] Create tenant succeeds
- [ ] Redirects to detail page
- [ ] All tabs on detail page work
- [ ] Edit basic info saves correctly

**Step 4: Final commit**

```bash
git add .
git commit -m "feat: complete tenant creation wizard implementation"
```

---

## Summary

| Phase | Tasks | Description |
|-------|-------|-------------|
| 1 | 1-6 | Backend: portalType, auto-domains, affiliate config, bulk providers |
| 2 | 7-14 | Frontend: Wizard context, container, all 6 steps |
| 3 | 15-18 | Detail page with new tabs |
| 4 | 19-21 | Integration, hooks, final testing |

**Total: 21 tasks**
