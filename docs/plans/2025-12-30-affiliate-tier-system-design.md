# Affiliate Tier System Design

**Date:** 2025-12-30
**Status:** Approved
**Service:** partner-matrix

## Overview

Implement a tier-based deal system for affiliates following iGaming industry best practices. Affiliates inherit deal configurations from their assigned tier, with optional individual overrides for VIP/custom arrangements.

## Problem Statement

Current system requires creating individual `CommissionDeal` records per affiliate. To give 100 affiliates the same deal, admin must create 100 separate records. No way to bulk-update deals or manage affiliates by tier.

## Solution

Tier-based system with dynamic inheritance:
- 3-5 tiers per tenant (Bronze, Silver, Gold, Platinum, VIP)
- Affiliates inherit their tier's deal configuration
- Tier updates apply to all affiliates immediately
- Individual overrides possible for custom deals

## Data Model

### New: AffiliateTier

```prisma
model AffiliateTier {
  id                String      @id @default(uuid())
  tenantId          String      @map("tenant_id")

  name              String      // "Bronze", "Silver", "Gold"
  level             Int         // 1, 2, 3 for ordering
  isDefault         Boolean     @default(false) @map("is_default")

  // Deal configuration (same fields as CommissionDeal)
  dealConfig        Json        @map("deal_config")
  // Structure:
  // {
  //   dealType: "REVENUE_SHARE" | "CPA" | "HYBRID",
  //   revSharePercentage: 25,
  //   cpaAmount: 50,
  //   cpaQualifyingDeposit: 20,
  //   hybridConfig: {},
  //   currency: "USD",
  //   calculationPeriod: "MONTHLY",
  //   negativeCarryover: true,
  //   highRollerExclusion: false,
  //   productRates: {},
  //   deductions: {}
  // }

  // Optional auto-promotion rules
  promotionCriteria Json?       @map("promotion_criteria")
  // Structure:
  // {
  //   minMonthlyFTD: 50,
  //   minMonthlyRevenue: 10000,
  //   minActiveMonths: 3
  // }

  isActive          Boolean     @default(true) @map("is_active")

  createdAt         DateTime    @default(now()) @map("created_at")
  updatedAt         DateTime    @updatedAt @map("updated_at")

  // Relations
  affiliates        Affiliate[]

  @@unique([tenantId, name])
  @@unique([tenantId, level])
  @@index([tenantId])
  @@index([tenantId, isDefault])
  @@map("affiliate_tiers")
}
```

### Modified: Affiliate

```prisma
model Affiliate {
  // ... existing fields ...

  tierId            String?     @map("tier_id")
  tier              AffiliateTier? @relation(fields: [tierId], references: [id])

  // Remove or deprecate:
  // tierLevel       Int         @default(1) @map("tier_level")

  @@index([tenantId, tierId])
}
```

### Modified: CommissionDeal

```prisma
model CommissionDeal {
  // ... existing fields ...

  // affiliateId now nullable - only set for custom overrides
  affiliateId       String?     @map("affiliate_id")

  // Add flag to distinguish custom deals
  isCustomOverride  Boolean     @default(true) @map("is_custom_override")
}
```

## API Endpoints

### Tier Management

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/partner/api/v1/tiers` | Create tier |
| GET | `/partner/api/v1/tiers` | List all tiers |
| GET | `/partner/api/v1/tiers/:id` | Get tier details with affiliate count |
| PUT | `/partner/api/v1/tiers/:id` | Update tier (deal config, name) |
| DELETE | `/partner/api/v1/tiers/:id` | Delete tier (fails if has affiliates) |
| POST | `/partner/api/v1/tiers/:id/activate` | Activate tier |
| POST | `/partner/api/v1/tiers/:id/deactivate` | Deactivate tier |

### Affiliate Tier Assignment

| Method | Endpoint | Description |
|--------|----------|-------------|
| PUT | `/partner/api/v1/affiliates/:id/tier` | Assign affiliate to tier |
| DELETE | `/partner/api/v1/affiliates/:id/custom-deal` | Remove custom deal |
| GET | `/partner/api/v1/affiliates/:id/effective-deal` | Get resolved deal |

### Bulk Operations

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/partner/api/v1/tiers/:id/assign-affiliates` | Bulk assign affiliates |

## Business Logic

### Deal Resolution

```typescript
async getEffectiveDeal(tenantId: string, affiliateId: string): Promise<DealConfig> {
  // 1. Check for active custom deal
  const customDeal = await this.prisma.commissionDeal.findFirst({
    where: {
      tenantId,
      affiliateId,
      isActive: true,
      isCustomOverride: true
    }
  });

  if (customDeal) {
    return this.mapDealToConfig(customDeal);
  }

  // 2. Fall back to tier deal
  const affiliate = await this.prisma.affiliate.findUnique({
    where: { id: affiliateId },
    include: { tier: true }
  });

  if (!affiliate?.tier) {
    throw new NotFoundException('Affiliate has no tier assigned');
  }

  return affiliate.tier.dealConfig as DealConfig;
}
```

### New Affiliate Registration

```typescript
async createAffiliate(tenantId: string, data: CreateAffiliateDto) {
  // Find default tier
  const defaultTier = await this.prisma.affiliateTier.findFirst({
    where: { tenantId, isDefault: true, isActive: true }
  });

  if (!defaultTier) {
    throw new BadRequestException('No default tier configured');
  }

  return this.prisma.affiliate.create({
    data: {
      ...data,
      tenantId,
      tierId: defaultTier.id,
      // No CommissionDeal created - inherits from tier
    }
  });
}
```

### Tier Update Propagation

When a tier's `dealConfig` is updated, all affiliates in that tier automatically get the new configuration. No migration or batch update needed - they reference the tier directly.

```typescript
async updateTier(tenantId: string, tierId: string, data: UpdateTierDto) {
  const tier = await this.prisma.affiliateTier.update({
    where: { id: tierId },
    data: {
      name: data.name,
      dealConfig: data.dealConfig,
      // ... other fields
    }
  });

  // Emit event for audit/notification
  this.eventEmitter.emit('tier.updated', {
    tierId,
    tenantId,
    affiliateCount: await this.getAffiliateCount(tierId)
  });

  return tier;
}
```

## Migration Strategy

### Step 1: Create Default Tiers

```typescript
async migrateToTiers() {
  const tenants = await this.prisma.tenant.findMany();

  for (const tenant of tenants) {
    // Create default tier
    const defaultTier = await this.prisma.affiliateTier.create({
      data: {
        tenantId: tenant.id,
        name: 'Default',
        level: 1,
        isDefault: true,
        dealConfig: {
          dealType: 'REVENUE_SHARE',
          revSharePercentage: 25,
          currency: 'USD',
          calculationPeriod: 'MONTHLY',
          negativeCarryover: true
        },
        isActive: true
      }
    });

    // Assign all affiliates to default tier
    await this.prisma.affiliate.updateMany({
      where: { tenantId: tenant.id },
      data: { tierId: defaultTier.id }
    });
  }
}
```

### Step 2: Handle Existing Deals

Existing `CommissionDeal` records become custom overrides:
- Add `isCustomOverride: true` to all existing deals
- These affiliates will use their custom deal, not tier deal

```typescript
await this.prisma.commissionDeal.updateMany({
  data: { isCustomOverride: true }
});
```

## Admin Portal UI

### Tiers Management Page (New)

- Table: Tier name, level, deal type, affiliate count, status
- Create/Edit modal with deal configuration form
- Drag-and-drop to reorder tier levels
- Bulk assign affiliates action

### Affiliate List Updates

- Add "Tier" column
- Add "Deal Source" column: "Tier" or "Custom"
- Filter by tier dropdown
- Bulk action: "Assign to Tier"

### Affiliate Detail Updates

- Show tier name with link
- Show effective deal (read-only)
- "Override with Custom Deal" button
- "Revert to Tier Deal" button (if has custom)

## Implementation Order

1. **Database Schema**
   - Add `AffiliateTier` model to Prisma schema
   - Add `tierId` to `Affiliate` model
   - Add `isCustomOverride` to `CommissionDeal`
   - Generate migration

2. **Backend: Tier Service**
   - `TierService` with CRUD operations
   - `TierController` with endpoints
   - DTOs and validation

3. **Backend: Deal Resolution**
   - Update `DealService.getEffectiveDeal()`
   - Update commission calculation to use effective deal

4. **Backend: Affiliate Updates**
   - Update affiliate creation to assign default tier
   - Add tier assignment endpoint

5. **Migration Script**
   - Create default tiers per tenant
   - Assign affiliates to default tier
   - Mark existing deals as custom overrides

6. **Frontend: Tier Management**
   - Tiers list page
   - Tier create/edit forms
   - Bulk assignment UI

7. **Frontend: Affiliate Updates**
   - Update affiliate list with tier column
   - Update affiliate detail with tier info

## Testing Requirements

- Unit tests for deal resolution logic
- Unit tests for tier CRUD operations
- Integration tests for commission calculation with tiers
- E2E tests for tier management flow
- Migration rollback testing

## Rollback Plan

If issues arise:
1. Revert frontend to hide tier UI
2. Update `getEffectiveDeal()` to always use `CommissionDeal`
3. Keep tier data for future retry
