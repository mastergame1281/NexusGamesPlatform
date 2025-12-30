# Frontend Task: Affiliate Tier System

**Date:** 2025-12-31
**Priority:** High
**Backend Status:** Complete
**Service:** partner-matrix
**Kong Route:** `affiliate-tiers` (added to Helm chart)
**Staging API:** `https://api.staging.nexusgames.xyz`

## Overview

We've implemented a tier-based deal system for affiliates. Instead of creating individual deals per affiliate, admins can now:
- Create tiers (Bronze, Silver, Gold, etc.) with deal configurations
- Affiliates inherit deals from their assigned tier
- Optionally override with custom deals for VIP affiliates

## New API Endpoints

### Tier Management

Base URL: `/partner/api/v1/tiers`

| Method | Endpoint | Description | Roles |
|--------|----------|-------------|-------|
| `POST` | `/tiers` | Create tier | admin, operator |
| `GET` | `/tiers` | List all tiers | admin, operator |
| `GET` | `/tiers/:id` | Get tier with affiliate count | admin, operator |
| `PUT` | `/tiers/:id` | Update tier | admin, operator |
| `DELETE` | `/tiers/:id` | Delete tier (fails if has affiliates) | admin |
| `POST` | `/tiers/:id/activate` | Activate tier | admin, operator |
| `POST` | `/tiers/:id/deactivate` | Deactivate tier | admin, operator |
| `POST` | `/tiers/:id/assign-affiliates` | Bulk assign affiliates | admin, operator |

### Affiliate Tier Endpoints

| Method | Endpoint | Description | Roles |
|--------|----------|-------------|-------|
| `PUT` | `/affiliates/:id/tier` | Assign affiliate to tier | admin, operator |
| `GET` | `/affiliates/:id/effective-deal` | Get resolved deal (tier or custom) | admin, operator |
| `DELETE` | `/affiliates/:id/custom-deal` | Remove custom deal, revert to tier | admin, operator |

---

## Data Structures

### Tier Object

```typescript
interface AffiliateTier {
  id: string;
  tenantId: string;
  name: string;           // "Bronze", "Silver", "Gold"
  level: number;          // 1, 2, 3 for ordering
  isDefault: boolean;     // One per tenant must be default
  dealConfig: DealConfig;
  promotionCriteria?: PromotionCriteria;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  affiliateCount?: number; // Included in GET /tiers/:id
}

interface DealConfig {
  dealType: 'REVENUE_SHARE' | 'CPA' | 'HYBRID' | 'TURNOVER';
  revSharePercentage?: number;      // e.g., 25 for 25%
  cpaAmount?: number;               // e.g., 50 USD
  cpaQualifyingDeposit?: number;    // Min deposit for CPA
  hybridConfig?: {
    revSharePercentage: number;
    cpaAmount: number;
    cpaQualifyingDeposit: number;
  };
  currency: string;                 // "USD", "EUR", "BDT"
  calculationPeriod: 'DAILY' | 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';
  negativeCarryover: boolean;       // Carry negative balance to next period
  highRollerExclusion?: boolean;
  productRates?: Record<string, number>; // Product-specific rates
  deductions?: {
    adminFee?: number;
    processingFee?: number;
    platformFee?: number;
  };
}

interface PromotionCriteria {
  minMonthlyFTD?: number;       // Min first-time depositors
  minMonthlyRevenue?: number;   // Min revenue generated
  minActiveMonths?: number;     // Months affiliate must be active
}
```

### Create Tier Request

```typescript
// POST /tiers
interface CreateTierDto {
  name: string;                 // Required, 1-50 chars
  level: number;                // Required, min 1
  isDefault?: boolean;          // Optional, default false
  dealConfig: DealConfig;       // Required
  promotionCriteria?: PromotionCriteria;
  isActive?: boolean;           // Optional, default true
}
```

### Assign Tier Request

```typescript
// PUT /affiliates/:id/tier
interface AssignTierDto {
  tierId: string;  // UUID of tier
}

// POST /tiers/:id/assign-affiliates
interface BulkAssignDto {
  affiliateIds: string[];  // Array of affiliate UUIDs
}
```

### Effective Deal Response

```typescript
// GET /affiliates/:id/effective-deal
interface EffectiveDealResponse {
  source: 'custom' | 'tier';    // Where the deal comes from
  tierId?: string;              // If source is 'tier'
  tierName?: string;
  dealConfig: DealConfig;
}
```

---

## UI Changes Required

### 1. New Page: Tiers Management

**Location:** Admin Portal → Affiliates → Tiers (new menu item)

**Features:**
- Table view of all tiers
- Columns: Name, Level, Deal Type, Rev Share %, Affiliate Count, Status, Actions
- Row actions: Edit, Activate/Deactivate, Delete, View Affiliates
- "Create Tier" button opens modal/drawer
- Drag-and-drop to reorder tier levels (updates `level` field)
- Default tier badge indicator
- Cannot delete tier with affiliates (show error)
- Cannot deactivate default tier (show error)

**Create/Edit Tier Form:**
```
┌─────────────────────────────────────────────────────┐
│ Create Tier                                    [X]  │
├─────────────────────────────────────────────────────┤
│ Basic Info                                          │
│ ┌─────────────────┐  ┌─────────────────┐           │
│ │ Name            │  │ Level           │           │
│ │ [Gold        ]  │  │ [3           ]  │           │
│ └─────────────────┘  └─────────────────┘           │
│ [ ] Set as default tier                            │
│                                                     │
│ Deal Configuration                                  │
│ ┌─────────────────────────────────────┐            │
│ │ Deal Type: [Revenue Share ▼]        │            │
│ └─────────────────────────────────────┘            │
│                                                     │
│ Revenue Share Settings (shown if REVENUE_SHARE)    │
│ ┌─────────────────┐  ┌─────────────────┐           │
│ │ Percentage      │  │ Currency        │           │
│ │ [25         ] % │  │ [USD ▼]         │           │
│ └─────────────────┘  └─────────────────┘           │
│                                                     │
│ Calculation Settings                                │
│ ┌─────────────────────────────────────┐            │
│ │ Period: [Monthly ▼]                 │            │
│ └─────────────────────────────────────┘            │
│ [✓] Negative Carryover                             │
│ [ ] High Roller Exclusion                          │
│                                                     │
│ Deductions (Optional)                              │
│ Admin Fee: [___] %  Processing Fee: [___] %        │
│                                                     │
│              [Cancel]  [Create Tier]               │
└─────────────────────────────────────────────────────┘
```

### 2. Update: Affiliate List Page

**Add columns:**
- "Tier" - Shows tier name with colored badge
- "Deal Source" - Shows "Tier" or "Custom" badge

**Add filters:**
- Filter by Tier dropdown

**Add bulk action:**
- "Assign to Tier" - Select affiliates → Choose tier → Confirm

**Example row:**
```
| Code    | Name       | Email              | Tier     | Deal Source | Status |
|---------|------------|--------------------|---------:|-------------|--------|
| AFF001  | John Doe   | john@example.com   | 🥇 Gold  | Tier        | Active |
| AFF002  | Jane Smith | jane@example.com   | 🥈 Silver| Custom      | Active |
```

### 3. Update: Affiliate Detail Page

**Add "Tier & Deal" section:**

```
┌─────────────────────────────────────────────────────┐
│ Tier & Deal                                         │
├─────────────────────────────────────────────────────┤
│ Current Tier: [Gold ▼]  [Change Tier]              │
│                                                     │
│ Effective Deal                     Source: Tier     │
│ ┌─────────────────────────────────────────────────┐│
│ │ Type: Revenue Share                             ││
│ │ Rate: 25%                                       ││
│ │ Currency: USD                                   ││
│ │ Period: Monthly                                 ││
│ │ Negative Carryover: Yes                         ││
│ └─────────────────────────────────────────────────┘│
│                                                     │
│ [Override with Custom Deal]                         │
│                                                     │
│ -- OR if has custom deal --                        │
│                                                     │
│ ⚠️ This affiliate has a custom deal override       │
│ [Revert to Tier Deal]                              │
└─────────────────────────────────────────────────────┘
```

**Actions:**
- "Change Tier" dropdown → calls `PUT /affiliates/:id/tier`
- "Override with Custom Deal" → opens existing deal creation form
- "Revert to Tier Deal" → calls `DELETE /affiliates/:id/custom-deal` (with confirmation)

---

## Validation Rules

### Tier Creation/Update
- `name`: Required, 1-50 characters, unique per tenant
- `level`: Required, positive integer, unique per tenant
- `dealConfig.dealType`: Required, one of enum values
- `dealConfig.currency`: Required
- `dealConfig.calculationPeriod`: Required
- Only one default tier per tenant

### Error Messages to Handle
- `409 Conflict`: "Tier name already exists" or "Tier level already exists"
- `400 Bad Request`: "Cannot delete tier with affiliates"
- `400 Bad Request`: "Cannot deactivate default tier"
- `404 Not Found`: "Tier not found"

---

## Migration Notes

- Existing affiliates will be assigned to a "Default" tier during migration
- Existing CommissionDeal records become "custom overrides"
- No breaking changes to existing affiliate list/detail pages

---

## Testing on Staging

After deployment, test with:

```bash
# Get auth token (admin)
TOKEN=$(curl -s -X POST https://api.staging.nexusgames.xyz/auth/api/v1/admin/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@test.com","password":"yourpassword"}' | jq -r '.accessToken')

# List tiers
curl -H "Authorization: Bearer $TOKEN" \
  https://api.staging.nexusgames.xyz/partner/api/v1/tiers

# Create a tier
curl -X POST https://api.staging.nexusgames.xyz/partner/api/v1/tiers \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Bronze",
    "level": 1,
    "isDefault": true,
    "dealConfig": {
      "dealType": "REVENUE_SHARE",
      "revSharePercentage": 20,
      "currency": "USD",
      "calculationPeriod": "MONTHLY",
      "negativeCarryover": false
    }
  }'

# Get affiliate effective deal
curl -H "Authorization: Bearer $TOKEN" \
  https://api.staging.nexusgames.xyz/partner/api/v1/affiliates/{affiliateId}/effective-deal
```

---

## Questions?

Contact backend team if you need:
- Additional endpoints
- Response format changes
- Clarification on business logic
