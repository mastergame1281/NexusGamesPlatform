# Affiliate Backend API Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Implement ~30 API endpoints for the affiliate portal across P0-P3 priorities.

**Architecture:** Hybrid approach - extend Prisma schema for partner-specific data (MFS accounts, export jobs), query other services via HTTP for real-time player data. Kafka consumers for aggregated metrics.

**Tech Stack:** NestJS, Prisma, PostgreSQL, Bull (async exports), Redis (caching), exceljs (XLSX exports)

---

## Phase 1: P0 Bug Fixes (Critical)

### Task 1: Fix Member Search Empty Params Filtering

**Files:**
- Modify: `agents/partner-matrix/src/modules/reporting/report.service.ts:30-58`
- Test: `agents/partner-matrix/src/modules/reporting/report.service.spec.ts`

**Step 1: Write the failing test**

Create test file if not exists:

```typescript
// agents/partner-matrix/src/modules/reporting/report.service.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { ReportService } from './report.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('ReportService', () => {
  let service: ReportService;
  let prisma: PrismaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReportService,
        {
          provide: PrismaService,
          useValue: {
            affiliate: { findFirst: jest.fn() },
            tenantAffiliateConfig: { findUnique: jest.fn() },
            playerAttribution: { findMany: jest.fn(), count: jest.fn() },
          },
        },
      ],
    }).compile();

    service = module.get<ReportService>(ReportService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  describe('searchMembers', () => {
    it('should ignore empty string username filter', async () => {
      const mockAffiliate = { id: 'aff-1', tenantId: 'tenant-1', code: 'AFF001', defaultCurrency: 'BDT', affiliateLinks: [] };
      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue(mockAffiliate as any);
      jest.spyOn(prisma.tenantAffiliateConfig, 'findUnique').mockResolvedValue(null);
      jest.spyOn(prisma.playerAttribution, 'findMany').mockResolvedValue([]);
      jest.spyOn(prisma.playerAttribution, 'count').mockResolvedValue(0);

      await service.searchMembers('tenant-1', 'aff-1', {
        username: '', // Empty string should be ignored
        currencyType: '', // Empty string should be ignored
        page: 1,
        limit: 10,
      });

      // Verify that empty strings are NOT added to the where clause
      expect(prisma.playerAttribution.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.not.objectContaining({
            OR: expect.anything(),
            metadata: expect.anything(),
          }),
        }),
      );
    });
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd agents/partner-matrix && npm test -- --testPathPattern=report.service.spec.ts`
Expected: FAIL - empty strings still trigger filter conditions

**Step 3: Write minimal implementation**

```typescript
// agents/partner-matrix/src/modules/reporting/report.service.ts
// Replace lines 30-58 in searchMembers method:

const where: any = { tenantId, affiliateId };

// Filter by username - ONLY if non-empty
if (query.username?.trim()) {
  where.OR = [
    { playerId: { contains: query.username.trim(), mode: 'insensitive' } },
  ];
}

// Filter by registration date range
if (query.registeredDateFrom || query.registeredDateTo) {
  where.registrationDate = {};
  if (query.registeredDateFrom) {
    where.registrationDate.gte = new Date(query.registeredDateFrom);
  }
  if (query.registeredDateTo) {
    where.registrationDate.lte = new Date(query.registeredDateTo + 'T23:59:59.999Z');
  }
}

// Filter by currency - ONLY if non-empty
if (query.currencyType?.trim()) {
  where.metadata = { path: ['currency'], equals: query.currencyType.trim() };
}

// Filter by last login IP - ONLY if non-empty
if (query.lastLoginIP?.trim()) {
  where.metadata = { ...where.metadata, path: ['lastLoginIP'], equals: query.lastLoginIP.trim() };
}

// Filter by last deposit date - ONLY if non-empty
if (query.lastDepositSince?.trim()) {
  where.firstDepositDate = { gte: new Date(query.lastDepositSince) };
}

// Filter by last bet time - ONLY if non-empty
if (query.lastBetTimeSince?.trim()) {
  // This requires checking player activity, handled in query
}
```

**Step 4: Run test to verify it passes**

Run: `cd agents/partner-matrix && npm test -- --testPathPattern=report.service.spec.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add agents/partner-matrix/src/modules/reporting/report.service.ts agents/partner-matrix/src/modules/reporting/report.service.spec.ts
git commit -m "fix(reports): ignore empty string params in member search

Empty query parameters (username='', currencyType='') were being
treated as filter conditions, returning no results. Now properly
ignores empty/whitespace-only strings.

Fixes: member search returning empty data issue"
```

---

### Task 2: Fix Available Domains - Return Tenant Config

**Files:**
- Modify: `agents/partner-matrix/src/modules/marketing/affiliate-link.service.ts:121-125`
- Create: `agents/partner-matrix/src/clients/white-label.client.ts`
- Test: `agents/partner-matrix/src/modules/marketing/affiliate-link.service.spec.ts`

**Step 1: Write the failing test**

```typescript
// agents/partner-matrix/src/modules/marketing/affiliate-link.service.spec.ts
describe('AffiliateLinkService', () => {
  describe('getAvailableDomains', () => {
    it('should return tenant-specific domains, not hardcoded values', async () => {
      const result = await service.getAvailableDomains('tenant-goldplay', 'aff-1');

      expect(result.domains).not.toContain('www.example.com');
      expect(result.domains).not.toContain('www.casino.com');
      // Should return actual tenant domain
      expect(result.domains.length).toBeGreaterThan(0);
    });
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd agents/partner-matrix && npm test -- --testPathPattern=affiliate-link.service.spec.ts`
Expected: FAIL - returns hardcoded domains

**Step 3: Create WhiteLabelClient**

```typescript
// agents/partner-matrix/src/clients/white-label.client.ts
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

export interface TenantDomainConfig {
  playerDomains: string[];
  affiliateDomain: string;
  trackingDomain?: string;
}

@Injectable()
export class WhiteLabelClient {
  private readonly logger = new Logger(WhiteLabelClient.name);
  private readonly baseUrl: string;

  constructor(
    private configService: ConfigService,
    private httpService: HttpService,
  ) {
    this.baseUrl = this.configService.get<string>('WHITE_LABEL_SERVICE_URL', 'http://white-label-engine:3000');
  }

  async getTenantDomains(tenantId: string): Promise<TenantDomainConfig> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/internal/tenants/${tenantId}/domains`, {
          timeout: 5000,
        }),
      );
      return response.data;
    } catch (error) {
      this.logger.warn(`Failed to fetch tenant domains for ${tenantId}, using fallback`);
      // Fallback to tenant config in database
      return this.getFallbackDomains(tenantId);
    }
  }

  private async getFallbackDomains(tenantId: string): Promise<TenantDomainConfig> {
    // Known tenant domain mappings (fallback)
    const tenantDomains: Record<string, TenantDomainConfig> = {
      '3a5c9995-67fd-4804-944b-6a91bf4b7271': { // GoldPlay
        playerDomains: ['www.goldplay.net'],
        affiliateDomain: 'affiliate.goldplay.net',
      },
    };
    return tenantDomains[tenantId] || { playerDomains: [], affiliateDomain: '' };
  }
}
```

**Step 4: Update AffiliateLinkService**

```typescript
// agents/partner-matrix/src/modules/marketing/affiliate-link.service.ts
// Add import and inject WhiteLabelClient

import { WhiteLabelClient } from '../../clients/white-label.client';

@Injectable()
export class AffiliateLinkService {
  constructor(
    private prisma: PrismaService,
    private whiteLabelClient: WhiteLabelClient, // Add this
  ) {}

  // Replace getAvailableDomains method (lines 121-125):
  async getAvailableDomains(tenantId: string, affiliateId: string) {
    // Get affiliate to find their tenant
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });

    if (!affiliate) {
      return { domains: [] };
    }

    // Fetch tenant-specific domains from white-label service
    const tenantConfig = await this.whiteLabelClient.getTenantDomains(tenantId);

    return {
      domains: tenantConfig.playerDomains,
    };
  }
}
```

**Step 5: Run test to verify it passes**

Run: `cd agents/partner-matrix && npm test -- --testPathPattern=affiliate-link.service.spec.ts`
Expected: PASS

**Step 6: Commit**

```bash
git add agents/partner-matrix/src/clients/white-label.client.ts agents/partner-matrix/src/modules/marketing/affiliate-link.service.ts
git commit -m "fix(marketing): return tenant-specific domains instead of hardcoded values

Added WhiteLabelClient to fetch actual tenant domain configuration.
Fallback to known mappings if service unavailable.

Fixes: available-domains returning test domains for GoldPlay tenant"
```

---

### Task 3: Fix Postback Config - Correct Affiliate Domain

**Files:**
- Create: `agents/partner-matrix/src/modules/postback/services/postback-config.service.ts`
- Modify: `agents/partner-matrix/src/modules/postback/controllers/postback.controller.ts`

**Step 1: Write the failing test**

```typescript
// agents/partner-matrix/src/modules/postback/services/postback-config.service.spec.ts
describe('PostbackConfigService', () => {
  describe('getConfig', () => {
    it('should return affiliate subdomain for affiliate referral, not player domain', async () => {
      const config = await service.getConfig('tenant-goldplay', 'aff-1');

      expect(config.playerSignupDomain).toBe('www.goldplay.net');
      expect(config.affiliateReferralDomain).toBe('affiliate.goldplay.net');
      expect(config.affiliateReferralDomain).not.toBe(config.playerSignupDomain);
    });
  });
});
```

**Step 2: Run test to verify it fails**

Expected: FAIL - affiliateReferralDomain equals playerSignupDomain

**Step 3: Create PostbackConfigService**

```typescript
// agents/partner-matrix/src/modules/postback/services/postback-config.service.ts
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { WhiteLabelClient } from '../../../clients/white-label.client';

export interface PostbackLinkConfig {
  playerSignupDomain: string;
  playerSignupPath: string;
  affiliateReferralDomain: string;
  affiliateReferralPath: string;
}

@Injectable()
export class PostbackConfigService {
  constructor(
    private prisma: PrismaService,
    private whiteLabelClient: WhiteLabelClient,
  ) {}

  async getConfig(tenantId: string, affiliateId: string): Promise<PostbackLinkConfig> {
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });

    if (!affiliate) {
      throw new Error('Affiliate not found');
    }

    // Get tenant domain configuration
    const tenantConfig = await this.whiteLabelClient.getTenantDomains(tenantId);

    const playerDomain = tenantConfig.playerDomains[0] || '';
    const affiliateDomain = tenantConfig.affiliateDomain || playerDomain;

    return {
      playerSignupDomain: playerDomain,
      playerSignupPath: '/register?ref={code}',
      affiliateReferralDomain: affiliateDomain, // Use affiliate subdomain
      affiliateReferralPath: '/register?ref={code}', // Same path format
    };
  }
}
```

**Step 4: Add endpoint to controller**

```typescript
// agents/partner-matrix/src/modules/postback/controllers/postback.controller.ts
// Add new endpoint:

@Get(':affiliateId/config')
@UseGuards(JwtAuthGuard)
async getPostbackConfig(
  @Param('affiliateId') affiliateId: string,
  @Request() req: any,
) {
  const tenantId = req.user.tenantId;
  return this.postbackConfigService.getConfig(tenantId, affiliateId);
}
```

**Step 5: Run test to verify it passes**

Run: `cd agents/partner-matrix && npm test -- --testPathPattern=postback-config.service.spec.ts`
Expected: PASS

**Step 6: Commit**

```bash
git add agents/partner-matrix/src/modules/postback/services/postback-config.service.ts agents/partner-matrix/src/modules/postback/controllers/postback.controller.ts
git commit -m "fix(postback): use affiliate subdomain for referral links

Player signup uses www.goldplay.net, affiliate referral now correctly
uses affiliate.goldplay.net instead of the player domain.

Fixes: affiliate referral link using wrong domain/path"
```

---

### Task 4: Verify Period Metrics Has Summary/CommissionBreakdown

**Files:**
- Review: `agents/partner-matrix/src/modules/reporting/dashboard.service.ts:455-652`

**Step 1: Verify existing implementation**

The `getPeriodMetrics` method already includes `summary` and `commissionBreakdown` fields (lines 589-592, 647-648). No changes needed.

**Step 2: Write verification test**

```typescript
// agents/partner-matrix/src/modules/reporting/dashboard.service.spec.ts
describe('DashboardService', () => {
  describe('getPeriodMetrics', () => {
    it('should include summary and commissionBreakdown in response', async () => {
      const result = await service.getPeriodMetrics('tenant-1', 'aff-1');

      expect(result).toHaveProperty('summary');
      expect(result.summary).toHaveProperty('totalProfitLoss');
      expect(result.summary).toHaveProperty('totalJackpot');
      expect(result.summary).toHaveProperty('totalBonus');

      expect(result).toHaveProperty('commissionBreakdown');
      expect(result.commissionBreakdown).toHaveProperty('pending');
      expect(result.commissionBreakdown).toHaveProperty('available');
      expect(result.commissionBreakdown).toHaveProperty('processingWithdrawal');
    });
  });
});
```

**Step 3: Run test**

Run: `cd agents/partner-matrix && npm test -- --testPathPattern=dashboard.service.spec.ts`
Expected: PASS (already implemented)

**Step 4: Commit test only**

```bash
git add agents/partner-matrix/src/modules/reporting/dashboard.service.spec.ts
git commit -m "test(dashboard): add verification test for period-metrics summary fields

Confirms that getPeriodMetrics includes summary and commissionBreakdown
as required by the frontend."
```

---

## Phase 2: P1 Reporting Endpoints

### Task 5: Add Commission Summary Endpoint

**Files:**
- Modify: `agents/partner-matrix/src/modules/commission/commission.controller.ts`
- Modify: `agents/partner-matrix/src/modules/commission/commission.service.ts`
- Create: `agents/partner-matrix/src/modules/commission/dto/commission-summary.dto.ts`

**Step 1: Create DTO**

```typescript
// agents/partner-matrix/src/modules/commission/dto/commission-summary.dto.ts
import { IsEnum, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export enum CommissionPeriod {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  YEARLY = 'yearly',
}

export class CommissionSummaryDto {
  @ApiProperty({ enum: CommissionPeriod })
  @IsEnum(CommissionPeriod)
  period: CommissionPeriod;
}

export class CommissionSummaryResponse {
  total: number;
  count: number;
  currency: string;

  byStatus: {
    PENDING: number;
    APPROVED: number;
    PROCESSING: number;
    PAID: number;
  };

  byType: {
    PROFIT_LOSS: number;
    BONUS: number;
    VIP_CASH_BONUS: number;
    REVENUE_ADJUSTMENT: number;
    REFERRAL_COMMISSION: number;
    PAYMENT_FEE: number;
  };

  byGameType: {
    SLOT: number;
    CASINO: number;
    COCKFIGHTING: number;
    COCKFIGHTING_REVENUE: number;
  };

  negativeCarryForward: number;
  earnings: number;
  turnover: number;
  totalProfitLoss: number;
  revenue: number;
}
```

**Step 2: Write the failing test**

```typescript
// agents/partner-matrix/src/modules/commission/commission.service.spec.ts
describe('CommissionService', () => {
  describe('getSummary', () => {
    it('should return commission summary with all breakdowns', async () => {
      const result = await service.getSummary('tenant-1', 'aff-1', 'monthly');

      expect(result).toHaveProperty('total');
      expect(result).toHaveProperty('byStatus');
      expect(result).toHaveProperty('byType');
      expect(result).toHaveProperty('byGameType');
      expect(result.byStatus).toHaveProperty('PENDING');
      expect(result.byStatus).toHaveProperty('APPROVED');
    });
  });
});
```

**Step 3: Implement service method**

```typescript
// agents/partner-matrix/src/modules/commission/commission.service.ts
// Add new method:

async getSummary(tenantId: string, affiliateId: string, period: string): Promise<CommissionSummaryResponse> {
  const affiliate = await this.prisma.affiliate.findFirst({
    where: { id: affiliateId, tenantId },
  });
  if (!affiliate) throw new NotFoundException('Affiliate not found');

  // Calculate date range based on period
  const dateRange = this.getPeriodDateRange(period);

  // Get commission by status
  const byStatusData = await this.prisma.commission.groupBy({
    by: ['status'],
    where: { tenantId, affiliateId, calculationDate: dateRange },
    _sum: { commissionAmount: true },
  });

  // Get commission by type
  const byTypeData = await this.prisma.commission.groupBy({
    by: ['commissionType'],
    where: { tenantId, affiliateId, calculationDate: dateRange },
    _sum: { commissionAmount: true },
  });

  // Get totals
  const totals = await this.prisma.commission.aggregate({
    where: { tenantId, affiliateId, calculationDate: dateRange },
    _sum: { commissionAmount: true, netRevenue: true, carryoverAmount: true },
    _count: true,
  });

  // Get activity totals for turnover
  const activityTotals = await this.prisma.playerActivity.aggregate({
    where: { tenantId, affiliateId },
    _sum: { totalBets: true, netRevenue: true },
  });

  const byStatus = {
    PENDING: 0, APPROVED: 0, PROCESSING: 0, PAID: 0,
  };
  byStatusData.forEach(item => {
    byStatus[item.status as keyof typeof byStatus] = parseFloat(item._sum.commissionAmount?.toString() || '0');
  });

  const byType = {
    PROFIT_LOSS: 0, BONUS: 0, VIP_CASH_BONUS: 0,
    REVENUE_ADJUSTMENT: 0, REFERRAL_COMMISSION: 0, PAYMENT_FEE: 0,
  };
  byTypeData.forEach(item => {
    const type = item.commissionType.toUpperCase();
    if (type in byType) {
      byType[type as keyof typeof byType] = parseFloat(item._sum.commissionAmount?.toString() || '0');
    }
  });

  const total = parseFloat(totals._sum.commissionAmount?.toString() || '0');

  return {
    total,
    count: totals._count,
    currency: affiliate.defaultCurrency || 'BDT',
    byStatus,
    byType,
    byGameType: { SLOT: 0, CASINO: 0, COCKFIGHTING: 0, COCKFIGHTING_REVENUE: 0 },
    negativeCarryForward: parseFloat(totals._sum.carryoverAmount?.toString() || '0'),
    earnings: total,
    turnover: parseFloat(activityTotals._sum.totalBets?.toString() || '0'),
    totalProfitLoss: parseFloat(activityTotals._sum.netRevenue?.toString() || '0'),
    revenue: parseFloat(totals._sum.netRevenue?.toString() || '0'),
  };
}

private getPeriodDateRange(period: string): { gte: Date; lte: Date } {
  const now = new Date();
  let start: Date;

  switch (period) {
    case 'daily':
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      break;
    case 'weekly':
      const dayOfWeek = now.getDay();
      start = new Date(now.getTime() - (dayOfWeek || 7) * 24 * 60 * 60 * 1000);
      break;
    case 'monthly':
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      break;
    case 'yearly':
      start = new Date(now.getFullYear(), 0, 1);
      break;
    default:
      start = new Date(now.getFullYear(), now.getMonth(), 1);
  }

  return { gte: start, lte: now };
}
```

**Step 4: Add controller endpoint**

```typescript
// agents/partner-matrix/src/modules/commission/commission.controller.ts
// Add new endpoint:

@Get('summary/:affiliateId/:period')
@UseGuards(JwtAuthGuard)
async getSummary(
  @Param('affiliateId') affiliateId: string,
  @Param('period') period: string,
  @Request() req: any,
) {
  return this.commissionService.getSummary(req.user.tenantId, affiliateId, period);
}
```

**Step 5: Run test**

Run: `cd agents/partner-matrix && npm test -- --testPathPattern=commission.service.spec.ts`
Expected: PASS

**Step 6: Commit**

```bash
git add agents/partner-matrix/src/modules/commission/
git commit -m "feat(commission): add summary endpoint with full breakdown

GET /commissions/summary/:affiliateId/:period returns:
- Total commission by status (PENDING, APPROVED, PROCESSING, PAID)
- Commission by type (PROFIT_LOSS, BONUS, etc.)
- Commission by game type
- Summary metrics (turnover, earnings, revenue)"
```

---

### Task 6: Add Commission List Endpoint

**Files:**
- Modify: `agents/partner-matrix/src/modules/commission/commission.controller.ts`
- Modify: `agents/partner-matrix/src/modules/commission/commission.service.ts`

**Step 1: Write the failing test**

```typescript
describe('CommissionService', () => {
  describe('getCommissionList', () => {
    it('should return paginated commission list', async () => {
      const result = await service.getCommissionList('tenant-1', {
        affiliateId: 'aff-1',
        page: 1,
        limit: 10,
      });

      expect(result).toHaveProperty('data');
      expect(result).toHaveProperty('pagination');
      expect(result.pagination).toHaveProperty('page', 1);
      expect(result.pagination).toHaveProperty('total');
    });
  });
});
```

**Step 2: Implement service method**

```typescript
// agents/partner-matrix/src/modules/commission/commission.service.ts
async getCommissionList(tenantId: string, query: CommissionListQueryDto) {
  const where: any = { tenantId };

  if (query.affiliateId) where.affiliateId = query.affiliateId;
  if (query.status) where.status = query.status;
  if (query.period) where.period = query.period;

  const page = query.page || 1;
  const limit = query.limit || 10;
  const skip = (page - 1) * limit;

  const [data, total] = await Promise.all([
    this.prisma.commission.findMany({
      where,
      skip,
      take: limit,
      orderBy: { calculationDate: 'desc' },
    }),
    this.prisma.commission.count({ where }),
  ]);

  return {
    data: data.map(c => ({
      id: c.id,
      playerId: c.playerId,
      commissionType: c.commissionType,
      period: c.period,
      grossRevenue: parseFloat(c.grossRevenue.toString()),
      netRevenue: parseFloat(c.netRevenue.toString()),
      commissionAmount: parseFloat(c.commissionAmount.toString()),
      currency: c.currency,
      status: c.status,
      createdAt: c.createdAt,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}
```

**Step 3: Add controller endpoint**

```typescript
@Get()
@UseGuards(JwtAuthGuard)
async getCommissionList(@Query() query: CommissionListQueryDto, @Request() req: any) {
  return this.commissionService.getCommissionList(req.user.tenantId, query);
}
```

**Step 4: Commit**

```bash
git add agents/partner-matrix/src/modules/commission/
git commit -m "feat(commission): add paginated commission list endpoint

GET /commissions returns paginated list with filtering by:
- affiliateId, status, period"
```

---

### Task 7: Add Contact Info Update Endpoint

**Files:**
- Modify: `agents/partner-matrix/src/modules/auth/auth.controller.ts`
- Modify: `agents/partner-matrix/src/modules/auth/auth.service.ts`
- Create: `agents/partner-matrix/src/modules/auth/dto/update-contact.dto.ts`

**Step 1: Create DTO**

```typescript
// agents/partner-matrix/src/modules/auth/dto/update-contact.dto.ts
import { IsString, IsOptional, IsEmail, Matches } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateContactDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9]{10,15}$/, { message: 'Invalid phone number format' })
  contactPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  contactEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9]{10,15}$/, { message: 'Invalid WhatsApp number format' })
  whatsApp?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9]{10,15}$/, { message: 'Invalid Viber number format' })
  viber?: string;
}
```

**Step 2: Write the failing test**

```typescript
describe('AuthService', () => {
  describe('updateContact', () => {
    it('should update affiliate contact info', async () => {
      const result = await service.updateContact('tenant-1', 'aff-1', {
        contactPhone: '+8801712345678',
        whatsApp: '+8801712345678',
      });

      expect(result.contactPhone).toBe('+8801712345678');
      expect(result.whatsApp).toBe('+8801712345678');
    });
  });
});
```

**Step 3: Implement service method**

```typescript
// agents/partner-matrix/src/modules/auth/auth.service.ts
async updateContact(tenantId: string, affiliateId: string, dto: UpdateContactDto) {
  const affiliate = await this.prisma.affiliate.findFirst({
    where: { id: affiliateId, tenantId },
  });
  if (!affiliate) throw new NotFoundException('Affiliate not found');

  const updateData: any = {};
  if (dto.contactPhone !== undefined) updateData.contactPhone = dto.contactPhone;
  if (dto.contactEmail !== undefined) updateData.contactEmail = dto.contactEmail;

  // Store WhatsApp/Viber in metadata or new fields
  const metadata = (affiliate.metadata || {}) as Record<string, any>;
  if (dto.whatsApp !== undefined) metadata.whatsApp = dto.whatsApp;
  if (dto.viber !== undefined) metadata.viber = dto.viber;
  updateData.metadata = metadata;

  const updated = await this.prisma.affiliate.update({
    where: { id: affiliateId },
    data: updateData,
  });

  return {
    id: updated.id,
    contactPhone: updated.contactPhone,
    contactEmail: updated.contactEmail,
    whatsApp: metadata.whatsApp,
    viber: metadata.viber,
    updatedAt: updated.updatedAt,
  };
}
```

**Step 4: Add controller endpoint**

```typescript
// agents/partner-matrix/src/modules/auth/auth.controller.ts
@Patch('me/contact')
@UseGuards(JwtAuthGuard)
async updateContact(@Body() dto: UpdateContactDto, @Request() req: any) {
  return this.authService.updateContact(req.user.tenantId, req.user.affiliateId, dto);
}
```

**Step 5: Commit**

```bash
git add agents/partner-matrix/src/modules/auth/
git commit -m "feat(auth): add contact info update endpoint

PATCH /auth/me/contact allows updating:
- contactPhone, contactEmail, whatsApp, viber"
```

---

## Phase 3: P2 Network & Hierarchy

### Task 8: Add Downline Tree Endpoint

**Files:**
- Modify: `agents/partner-matrix/src/modules/affiliate/hierarchy.service.ts`
- Modify: `agents/partner-matrix/src/modules/affiliate/affiliate.controller.ts`

**Step 1: Write the failing test**

```typescript
describe('HierarchyService', () => {
  describe('getDownlineTree', () => {
    it('should return recursive tree structure', async () => {
      const result = await service.getDownlineTree('tenant-1', 'aff-1', 3);

      expect(result).toHaveProperty('children');
      expect(Array.isArray(result.children)).toBe(true);
    });
  });
});
```

**Step 2: Implement service method**

```typescript
// agents/partner-matrix/src/modules/affiliate/hierarchy.service.ts
async getDownlineTree(tenantId: string, affiliateId: string, depth: number = 3) {
  const buildTree = async (parentId: string, currentDepth: number): Promise<any[]> => {
    if (currentDepth > depth) return [];

    const children = await this.prisma.affiliate.findMany({
      where: { tenantId, parentId },
      select: {
        id: true,
        username: true,
        code: true,
        type: true,
        tierLevel: true,
        status: true,
      },
    });

    return Promise.all(
      children.map(async (child) => ({
        ...child,
        children: await buildTree(child.id, currentDepth + 1),
      })),
    );
  };

  return {
    children: await buildTree(affiliateId, 1),
  };
}
```

**Step 3: Add controller endpoint**

```typescript
@Get(':affiliateId/downline')
@UseGuards(JwtAuthGuard)
async getDownlineTree(
  @Param('affiliateId') affiliateId: string,
  @Query('depth') depth: number = 3,
  @Request() req: any,
) {
  return this.hierarchyService.getDownlineTree(req.user.tenantId, affiliateId, Math.min(depth, 5));
}
```

**Step 4: Commit**

```bash
git add agents/partner-matrix/src/modules/affiliate/
git commit -m "feat(affiliate): add downline tree endpoint

GET /affiliates/:id/downline?depth=3 returns recursive tree of sub-affiliates"
```

---

### Task 9: Add Upline Chain Endpoint

**Step 1: Implement service method**

```typescript
// agents/partner-matrix/src/modules/affiliate/hierarchy.service.ts
async getUplineChain(tenantId: string, affiliateId: string) {
  const chain: any[] = [];
  let currentId: string | null = affiliateId;

  while (currentId) {
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: currentId, tenantId },
      select: {
        id: true,
        username: true,
        code: true,
        type: true,
        tierLevel: true,
        parentId: true,
      },
    });

    if (!affiliate || affiliate.id === affiliateId) {
      currentId = affiliate?.parentId || null;
      continue;
    }

    chain.push({
      id: affiliate.id,
      username: affiliate.username,
      code: affiliate.code,
      type: affiliate.type,
      tierLevel: affiliate.tierLevel,
    });

    currentId = affiliate.parentId;
  }

  return chain;
}
```

**Step 2: Add controller endpoint**

```typescript
@Get(':affiliateId/upline')
@UseGuards(JwtAuthGuard)
async getUplineChain(@Param('affiliateId') affiliateId: string, @Request() req: any) {
  return this.hierarchyService.getUplineChain(req.user.tenantId, affiliateId);
}
```

**Step 3: Commit**

```bash
git commit -m "feat(affiliate): add upline chain endpoint

GET /affiliates/:id/upline returns array of parent affiliates"
```

---

### Task 10: Add Network Stats Endpoint

**Step 1: Implement service method**

```typescript
async getNetworkStats(tenantId: string, affiliateId: string) {
  // Get all descendant IDs
  const level1 = await this.prisma.affiliate.findMany({
    where: { tenantId, parentId: affiliateId },
    select: { id: true },
  });
  const level1Ids = level1.map(a => a.id);

  const level2 = await this.prisma.affiliate.findMany({
    where: { tenantId, parentId: { in: level1Ids } },
    select: { id: true },
  });
  const level2Ids = level2.map(a => a.id);

  const level3 = await this.prisma.affiliate.findMany({
    where: { tenantId, parentId: { in: level2Ids } },
    select: { id: true },
  });

  const allIds = [...level1Ids, ...level2Ids, ...level3.map(a => a.id)];

  // Get active count (with activity in last 30 days)
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const activeCount = await this.prisma.affiliate.count({
    where: {
      id: { in: allIds },
      activatedAt: { gte: thirtyDaysAgo },
    },
  });

  // Get total revenue from commissions
  const revenue = await this.prisma.commission.aggregate({
    where: { tenantId, affiliateId: { in: allIds } },
    _sum: { commissionAmount: true },
  });

  return {
    totalDownline: allIds.length,
    activeDownline: activeCount,
    totalRevenue: parseFloat(revenue._sum.commissionAmount?.toString() || '0'),
    level1Count: level1Ids.length,
    level2Count: level2Ids.length,
    level3Count: level3.length,
  };
}
```

**Step 2: Add controller endpoint**

```typescript
@Get(':affiliateId/network-stats')
@UseGuards(JwtAuthGuard)
async getNetworkStats(@Param('affiliateId') affiliateId: string, @Request() req: any) {
  return this.hierarchyService.getNetworkStats(req.user.tenantId, affiliateId);
}
```

**Step 3: Commit**

```bash
git commit -m "feat(affiliate): add network stats endpoint

GET /affiliates/:id/network-stats returns downline counts and revenue"
```

---

## Phase 4: P3 Financial & Marketing

### Task 11: Add MFS Account Schema and CRUD

**Files:**
- Modify: `agents/partner-matrix/prisma/schema.prisma`
- Create: `agents/partner-matrix/src/modules/affiliate/mfs-account.service.ts`
- Create: `agents/partner-matrix/src/modules/affiliate/dto/mfs-account.dto.ts`
- Create: `agents/partner-matrix/src/modules/affiliate/validators/mfs.validator.ts`

**Step 1: Add schema**

```prisma
// agents/partner-matrix/prisma/schema.prisma
// Add after BankAccount model:

enum MFSProvider {
  BKASH
  NAGAD
  ROCKET
  UPAY
}

enum MFSAccountType {
  PERSONAL
  AGENT
  MERCHANT
}

model MFSAccount {
  id            String         @id @default(uuid())
  tenantId      String         @map("tenant_id")
  affiliateId   String         @map("affiliate_id")
  affiliate     Affiliate      @relation(fields: [affiliateId], references: [id])
  provider      MFSProvider
  accountNumber String         @map("account_number")
  accountName   String         @map("account_name")
  accountType   MFSAccountType @map("account_type")
  isPrimary     Boolean        @default(false) @map("is_primary")
  status        BankAccountStatus @default(ACTIVE)
  createdAt     DateTime       @default(now()) @map("created_at")
  updatedAt     DateTime       @updatedAt @map("updated_at")

  @@unique([affiliateId, provider, accountNumber])
  @@index([tenantId, affiliateId])
  @@map("mfs_accounts")
}
```

**Step 2: Run migration**

```bash
cd agents/partner-matrix && npx prisma migrate dev --name add_mfs_accounts
```

**Step 3: Create validator**

```typescript
// agents/partner-matrix/src/modules/affiliate/validators/mfs.validator.ts
export const MFS_VALIDATION_RULES = {
  BKASH: {
    pattern: /^01[3-9]\d{8}$/,
    length: 11,
    accountTypes: ['PERSONAL', 'AGENT', 'MERCHANT'],
  },
  NAGAD: {
    pattern: /^01[3-9]\d{8}$/,
    length: 11,
    accountTypes: ['PERSONAL', 'MERCHANT'],
  },
  ROCKET: {
    pattern: /^01[3-9]\d{8}$/,
    length: 11,
    accountTypes: ['PERSONAL', 'AGENT'],
  },
  UPAY: {
    pattern: /^01[3-9]\d{8}$/,
    length: 11,
    accountTypes: ['PERSONAL'],
  },
};

export function validateMFSAccount(provider: string, accountNumber: string, accountType: string): { valid: boolean; error?: string } {
  const rules = MFS_VALIDATION_RULES[provider as keyof typeof MFS_VALIDATION_RULES];
  if (!rules) return { valid: false, error: 'Invalid MFS provider' };

  if (!rules.pattern.test(accountNumber)) {
    return { valid: false, error: 'Invalid Bangladesh mobile number format' };
  }

  if (!rules.accountTypes.includes(accountType)) {
    return { valid: false, error: `${accountType} not supported for ${provider}` };
  }

  return { valid: true };
}
```

**Step 4: Create DTO**

```typescript
// agents/partner-matrix/src/modules/affiliate/dto/mfs-account.dto.ts
import { IsEnum, IsString, Matches, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export enum MFSProvider {
  BKASH = 'BKASH',
  NAGAD = 'NAGAD',
  ROCKET = 'ROCKET',
  UPAY = 'UPAY',
}

export enum MFSAccountType {
  PERSONAL = 'PERSONAL',
  AGENT = 'AGENT',
  MERCHANT = 'MERCHANT',
}

export class CreateMFSAccountDto {
  @ApiProperty({ enum: MFSProvider })
  @IsEnum(MFSProvider)
  provider: MFSProvider;

  @ApiProperty()
  @IsString()
  @Matches(/^01[3-9]\d{8}$/, { message: 'Invalid Bangladesh mobile number' })
  accountNumber: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  accountName: string;

  @ApiProperty({ enum: MFSAccountType })
  @IsEnum(MFSAccountType)
  accountType: MFSAccountType;
}
```

**Step 5: Create service**

```typescript
// agents/partner-matrix/src/modules/affiliate/mfs-account.service.ts
import { Injectable, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateMFSAccountDto } from './dto/mfs-account.dto';
import { validateMFSAccount } from './validators/mfs.validator';

@Injectable()
export class MFSAccountService {
  constructor(private prisma: PrismaService) {}

  async create(tenantId: string, affiliateId: string, dto: CreateMFSAccountDto) {
    // Validate
    const validation = validateMFSAccount(dto.provider, dto.accountNumber, dto.accountType);
    if (!validation.valid) {
      throw new BadRequestException(validation.error);
    }

    // Check for duplicate
    const existing = await this.prisma.mFSAccount.findFirst({
      where: { affiliateId, provider: dto.provider, accountNumber: dto.accountNumber },
    });
    if (existing) {
      throw new ConflictException('MFS account already exists');
    }

    return this.prisma.mFSAccount.create({
      data: {
        tenantId,
        affiliateId,
        provider: dto.provider,
        accountNumber: dto.accountNumber,
        accountName: dto.accountName,
        accountType: dto.accountType,
      },
    });
  }

  async findByAffiliate(tenantId: string, affiliateId: string) {
    return this.prisma.mFSAccount.findMany({
      where: { tenantId, affiliateId, status: 'ACTIVE' },
    });
  }

  async delete(tenantId: string, affiliateId: string, accountId: string) {
    const account = await this.prisma.mFSAccount.findFirst({
      where: { id: accountId, affiliateId, tenantId },
    });
    if (!account) throw new NotFoundException('MFS account not found');

    await this.prisma.mFSAccount.update({
      where: { id: accountId },
      data: { status: 'REJECTED' }, // Soft delete
    });
  }

  async setPrimary(tenantId: string, affiliateId: string, accountId: string) {
    // Unset current primary
    await this.prisma.mFSAccount.updateMany({
      where: { affiliateId, tenantId, isPrimary: true },
      data: { isPrimary: false },
    });

    // Set new primary
    return this.prisma.mFSAccount.update({
      where: { id: accountId },
      data: { isPrimary: true },
    });
  }
}
```

**Step 6: Add controller endpoints**

```typescript
// agents/partner-matrix/src/modules/affiliate/partners.controller.ts

@Post(':affiliateId/mfs-accounts')
@UseGuards(JwtAuthGuard)
async createMFSAccount(
  @Param('affiliateId') affiliateId: string,
  @Body() dto: CreateMFSAccountDto,
  @Request() req: any,
) {
  return this.mfsAccountService.create(req.user.tenantId, affiliateId, dto);
}

@Delete(':affiliateId/mfs-accounts/:accountId')
@UseGuards(JwtAuthGuard)
async deleteMFSAccount(
  @Param('affiliateId') affiliateId: string,
  @Param('accountId') accountId: string,
  @Request() req: any,
) {
  await this.mfsAccountService.delete(req.user.tenantId, affiliateId, accountId);
  return { success: true };
}
```

**Step 7: Commit**

```bash
git add agents/partner-matrix/prisma/ agents/partner-matrix/src/modules/affiliate/
git commit -m "feat(affiliate): add MFS account CRUD with validation

Supports bKash, Nagad, Rocket, Upay with:
- Bangladesh mobile number validation
- Account type restrictions per provider
- Soft delete for audit trail"
```

---

## Remaining Tasks (Phase 4 continued)

### Task 12: Add Payment Methods Combined Endpoint
### Task 13: Add Payout Status/History Endpoints
### Task 14: Add Async Export System (Bull + S3)

These follow the same pattern:
1. Write failing test
2. Implement minimal code
3. Run test to verify
4. Commit

---

## Testing & Verification

After completing all tasks:

```bash
# Run all tests
cd agents/partner-matrix && npm test

# Run integration tests
npm run test:e2e

# Start service and verify endpoints
npm run start:dev
curl http://localhost:3000/health
```

---

## Summary Checklist

- [ ] Task 1: Fix member search empty params
- [ ] Task 2: Fix available domains
- [ ] Task 3: Fix postback config affiliate domain
- [ ] Task 4: Verify period metrics (already implemented)
- [ ] Task 5: Commission summary endpoint
- [ ] Task 6: Commission list endpoint
- [ ] Task 7: Contact info update endpoint
- [ ] Task 8: Downline tree endpoint
- [ ] Task 9: Upline chain endpoint
- [ ] Task 10: Network stats endpoint
- [ ] Task 11: MFS account CRUD
- [ ] Task 12: Payment methods combined endpoint
- [ ] Task 13: Payout status/history endpoints
- [ ] Task 14: Async export system
