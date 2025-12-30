# Admin Portal API Gaps - Implementation Plan

**Date:** 2025-12-30
**Status:** IMPLEMENTED
**Completed:** 2025-12-30

---

## Implementation Summary

All endpoints have been implemented. Changes made:

### Bonus Engine
1. **WageringController** - NEW (`agents/bonus-engine/src/modules/wagering/wagering.controller.ts`)
   - `GET /wagering/players/:playerId` - Get wagering progress for all active bonuses
   - `GET /wagering/players/:playerId/history` - Get wagering transaction history
   - `GET /wagering/bonus/:playerBonusId` - Get wagering progress for specific bonus
   - `GET /wagering/bonus/:playerBonusId/history` - Get wagering history for specific bonus

2. **GamificationController** - UPDATED
   - `GET /gamification/achievements` - List all achievements
   - `GET /gamification/achievements/:id` - Get achievement by ID
   - `POST /gamification/achievements` - Create achievement
   - `PATCH /gamification/achievements/:id` - Update achievement
   - `DELETE /gamification/achievements/:id` - Delete achievement
   - `GET /gamification/leaderboards` - List all leaderboards
   - `PATCH /gamification/leaderboards/:id` - Update leaderboard
   - `DELETE /gamification/leaderboards/:id` - Delete leaderboard

3. **LoyaltyController** - UPDATED
   - `GET /loyalty/players` - Search players by loyalty status

### Partner Matrix
4. **PayoutController** - UPDATED
   - `POST /payouts` - Create payout (new direct endpoint)

### Kong Routes (Updated)
5. Kong routes updated in `infrastructure/helm/kong-gateway/values.yaml`:
   - `/money/(.*)` → money-matrix (covers `/money/api/v1/tenant-providers/*`)
   - `/partner/fraud/(.*)` → partner-matrix (covers `/partner/fraud/logs`)
   - `/partner/payouts/(.*)` → partner-matrix (covers payout endpoints)
   - **NEW:** `/bonus/wagering/(.*)` → bonus-engine → `/api/v1/wagering/$1`
   - **UPDATED:** `/bonus/gamification/(.*)` → bonus-engine → `/api/v1/gamification/$1` (added PATCH, DELETE methods + URI transform)
   - **UPDATED:** `/bonus/loyalty/(.*)` → bonus-engine → `/api/v1/loyalty/$1` (added PATCH, DELETE methods)

---

## Executive Summary

After analyzing the `BACKEND_API_QUESTIONS.md` from the frontend team against the actual backend implementations, I found:

| Category | Status | Action Required |
|----------|--------|-----------------|
| Tenant Providers | Backend exists, Kong route missing | Add Kong route |
| Fraud Logs | Fully implemented | None - just document |
| Loyalty Management | Mostly implemented | Add player search endpoint |
| Gamification | Partially implemented | Add achievement CRUD + leaderboard list |
| Wagering Progress | Service exists, no endpoint | Add wagering controller |
| Partner Payouts | Implemented differently | Align endpoint path |
| Global Providers | Implemented | Add Kong route |

---

## Detailed Analysis

### 1. Money Matrix - Tenant Provider Endpoints

**Current State:** Backend controller exists at `agents/money-matrix/src/modules/providers/controllers/tenant-provider.controller.ts`

**Implemented Endpoints:**
```
GET    /tenant-providers              ✅ findAll
GET    /tenant-providers/active       ✅ getActiveProviders
GET    /tenant-providers/default      ✅ getDefaultProvider
GET    /tenant-providers/:providerId  ✅ findOne
POST   /tenant-providers/:providerId/enable     ✅ enableProvider
PATCH  /tenant-providers/:providerId            ✅ updateConfig
POST   /tenant-providers/:providerId/disable    ✅ disableProvider
POST   /tenant-providers/:providerId/activate   ✅ activateProvider
POST   /tenant-providers/:providerId/set-default ✅ setDefaultProvider
DELETE /tenant-providers/:providerId            ✅ removeProvider
```

**Issue:** Frontend calls `/money/api/v1/tenant-providers/*` but Kong doesn't have a specific route.

**Solution:** The existing Kong route `admin-money-payments | /money/(.*)` should already forward to money-matrix. Need to:
1. Verify the controller is registered under `api/v1/tenant-providers` path in the module
2. Add explicit Kong route for clarity

---

### 2. Partner Matrix - Fraud Logs

**Current State:** Fully implemented in `agents/partner-matrix/src/modules/fraud/fraud.controller.ts`

**Implemented Endpoints:**
```
GET    /fraud/alerts          ✅ with pagination
GET    /fraud/alerts/stats    ✅ statistics
GET    /fraud/alerts/:id      ✅ by ID
POST   /fraud/alerts          ✅ create
PUT    /fraud/alerts/:id/status ✅ update status
POST   /fraud/verify          ✅ verify transaction
GET    /fraud/logs            ✅ legacy endpoint (line 134)
```

**Query Parameters for `/fraud/logs`:**
- `affiliateId` - optional
- `type` - optional
- `startDate` - optional
- `endDate` - optional

**Action:** None required - document for frontend team.

---

### 3. Bonus Engine - Admin Loyalty Management

**Current State:** Mostly implemented in `agents/bonus-engine/src/modules/loyalty/loyalty.controller.ts`

**Implemented Endpoints:**
```
GET    /loyalty/tiers                    ✅ getAllTiers
POST   /loyalty/tiers                    ✅ createTier
PATCH  /loyalty/tiers/:id                ✅ updateTier
DELETE /loyalty/tiers/:id                ✅ deleteTier
GET    /loyalty/player/:playerId         ✅ getPlayerLoyalty
POST   /loyalty/player/:playerId/points  ✅ awardPoints
```

**Missing:**
```
GET    /loyalty/players    ❌ Search players by loyalty status
```

**Solution:** Add endpoint to search/list players by loyalty tier, points range, etc.

---

### 4. Bonus Engine - Admin Gamification Management

**Current State:** Partially implemented in `agents/bonus-engine/src/modules/gamification/gamification.controller.ts`

**Implemented Endpoints:**
```
GET    /gamification/player/:playerId/achievements  ✅
GET    /gamification/player/:playerId/level         ✅
GET    /gamification/leaderboards/:id               ✅
GET    /gamification/leaderboards/:id/rank/:playerId ✅
POST   /gamification/leaderboards                   ✅
```

**Missing:**
```
GET    /gamification/achievements         ❌ List all achievements
POST   /gamification/achievements         ❌ Create achievement
PATCH  /gamification/achievements/:id     ❌ Update achievement
DELETE /gamification/achievements/:id     ❌ Delete achievement
GET    /gamification/leaderboards         ❌ List all leaderboards
```

**Solution:** Add achievement CRUD and leaderboard list endpoints.

---

### 5. Bonus Engine - Wagering Progress

**Current State:** Service exists but no controller endpoint.

`WageringService` has:
- `getWageringProgress(playerBonusId)` - by specific bonus
- `getWageringHistory(playerBonusId)` - history

**Missing:**
```
GET    /wagering/players/:playerId  ❌ Get all wagering progress for player
```

**Solution:** Create wagering controller with player-centric endpoints.

---

### 6. Partner Payouts

**Current State:** Implemented in `agents/partner-matrix/src/modules/payout/payout.controller.ts`

**Implemented Endpoints:**
```
GET    /payouts                       ✅ getPayouts
GET    /payouts/status/:affiliateId   ✅ getPayoutStatus
GET    /payouts/history/:affiliateId  ✅ getPayoutHistory
POST   /payouts/request               ✅ requestPayout
```

**Frontend Expects:** `POST /partner/payouts` with `{ affiliateId, amount, method }`

**Solution:** The current `POST /payouts/request` accepts `{ affiliateId, amount, ...data }` which should work. Need to:
1. Add direct `POST /payouts` endpoint as alias
2. Document accepted `method` values

---

### 7. Global Providers Catalog

**Current State:** Implemented in `agents/money-matrix/src/modules/providers/providers.controller.ts`

```
GET    /providers      ✅ getAllProviders
GET    /providers/:id  ✅ getProviderById
```

**Action:** Verify Kong route for `/money/api/v1/providers`.

---

## Implementation Plan

### Phase 1: Kong Route Updates (Priority: HIGH)

**File:** `infrastructure/kong/routes.yaml` or via Kong Admin API

Add explicit routes:

```yaml
# Tenant Providers
- name: admin-tenant-providers
  paths:
    - /money/api/v1/tenant-providers
  service: money-matrix
  strip_path: false
  methods: [GET, POST, PATCH, DELETE]

# Global Providers Catalog
- name: admin-providers-catalog
  paths:
    - /money/api/v1/providers
  service: money-matrix
  strip_path: false
  methods: [GET]
```

### Phase 2: Bonus Engine Endpoints (Priority: HIGH)

#### 2.1 Create Wagering Controller

**File:** `agents/bonus-engine/src/modules/wagering/wagering.controller.ts`

```typescript
@ApiTags('wagering')
@Controller('wagering')
export class WageringController {
  constructor(private wageringService: WageringService) {}

  @Get('players/:playerId')
  @ApiOperation({ summary: 'Get player wagering progress across all bonuses' })
  async getPlayerWagering(@Param('playerId') playerId: string) {
    return this.wageringService.getPlayerWageringProgress(playerId);
  }

  @Get('players/:playerId/history')
  @ApiOperation({ summary: 'Get player wagering transaction history' })
  async getPlayerWageringHistory(
    @Param('playerId') playerId: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.wageringService.getPlayerWageringHistory(playerId, { page, limit });
  }
}
```

**Service Update:** Add to `WageringService`:
```typescript
async getPlayerWageringProgress(playerId: string) {
  const activeBonuses = await this.playerBonusRepo.find({
    where: { playerId, status: In([PlayerBonusStatus.ACTIVE, PlayerBonusStatus.WAGERING]) },
    relations: ['bonus'],
  });

  return activeBonuses.map(pb => ({
    playerBonusId: pb.id,
    bonusId: pb.bonusId,
    bonusName: pb.bonus?.name,
    wageringRequired: pb.wageringRequired,
    wageringCompleted: pb.wageringCompleted,
    remaining: Math.max(0, pb.wageringRequired - pb.wageringCompleted),
    percentage: Math.min(100, (pb.wageringCompleted / pb.wageringRequired) * 100),
    status: pb.status,
  }));
}
```

#### 2.2 Add Achievement CRUD Endpoints

**File:** Update `agents/bonus-engine/src/modules/gamification/gamification.controller.ts`

Add:
```typescript
@Get('achievements')
@ApiOperation({ summary: 'List all achievements' })
async listAchievements(@Req() req: AuthenticatedRequest) {
  const tenantId = this.getTenantId(req);
  return this.gamificationService.listAchievements(tenantId);
}

@Post('achievements')
@Roles('admin', 'operator')
@ApiOperation({ summary: 'Create achievement' })
async createAchievement(@Req() req: AuthenticatedRequest, @Body() dto: CreateAchievementDto) {
  const tenantId = this.getTenantId(req);
  return this.gamificationService.createAchievement(tenantId, dto);
}

@Patch('achievements/:id')
@Roles('admin', 'operator')
@ApiOperation({ summary: 'Update achievement' })
async updateAchievement(
  @Req() req: AuthenticatedRequest,
  @Param('id') id: string,
  @Body() dto: UpdateAchievementDto,
) {
  const tenantId = this.getTenantId(req);
  return this.gamificationService.updateAchievement(tenantId, id, dto);
}

@Delete('achievements/:id')
@Roles('admin')
@ApiOperation({ summary: 'Delete achievement' })
async deleteAchievement(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
  const tenantId = this.getTenantId(req);
  return this.gamificationService.deleteAchievement(tenantId, id);
}

@Get('leaderboards')
@ApiOperation({ summary: 'List all leaderboards' })
async listLeaderboards(@Req() req: AuthenticatedRequest) {
  const tenantId = this.getTenantId(req);
  return this.gamificationService.listLeaderboards(tenantId);
}
```

#### 2.3 Add Loyalty Player Search

**File:** Update `agents/bonus-engine/src/modules/loyalty/loyalty.controller.ts`

Add:
```typescript
@Get('players')
@Roles('admin', 'operator')
@ApiOperation({ summary: 'Search players by loyalty status' })
@ApiQuery({ name: 'tierId', required: false })
@ApiQuery({ name: 'minPoints', required: false })
@ApiQuery({ name: 'maxPoints', required: false })
@ApiQuery({ name: 'page', required: false })
@ApiQuery({ name: 'limit', required: false })
async searchPlayers(
  @Req() req: AuthenticatedRequest,
  @Query('tierId') tierId?: string,
  @Query('minPoints') minPoints?: number,
  @Query('maxPoints') maxPoints?: number,
  @Query('page') page?: number,
  @Query('limit') limit?: number,
) {
  const tenantId = this.getTenantId(req);
  return this.loyaltyService.searchPlayers(tenantId, { tierId, minPoints, maxPoints, page, limit });
}
```

### Phase 3: Partner Payouts Alignment (Priority: MEDIUM)

**File:** Update `agents/partner-matrix/src/modules/payout/payout.controller.ts`

Add direct POST endpoint:
```typescript
@Post()
@ApiOperation({ summary: 'Create a payout (alias for /request)' })
async createPayout(@Req() req: AuthenticatedRequest, @Body() data: CreatePayoutDto) {
  // Same logic as requestPayout
  return this.requestPayout(req, data);
}
```

**Create DTO:**
```typescript
export class CreatePayoutDto {
  @IsUUID()
  affiliateId: string;

  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsString()
  @IsOptional()
  method?: string; // bank_transfer, crypto, paypal, etc.
}
```

---

## Response Schemas for Frontend

### Tenant Provider Response
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "providerId": "stripe",
    "tenantId": "uuid",
    "status": "ACTIVE",
    "isDefault": false,
    "config": {},
    "credentials": { "configured": true }
  }
}
```

### Wagering Progress Response
```json
{
  "success": true,
  "data": [
    {
      "playerBonusId": "uuid",
      "bonusId": "uuid",
      "bonusName": "Welcome Bonus",
      "wageringRequired": 1000,
      "wageringCompleted": 750,
      "remaining": 250,
      "percentage": 75,
      "status": "WAGERING"
    }
  ]
}
```

### Fraud Logs Response
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "affiliateId": "uuid",
      "playerId": "uuid",
      "type": "SUSPICIOUS_DEPOSIT",
      "severity": "HIGH",
      "description": "...",
      "createdAt": "2024-01-01T00:00:00Z"
    }
  ],
  "meta": {
    "page": 0,
    "limit": 20,
    "total": 150
  }
}
```

---

## Testing Checklist

- [ ] Tenant providers CRUD via Kong
- [ ] Global providers catalog accessible
- [ ] Fraud logs query with filters
- [ ] Loyalty tier CRUD
- [ ] Loyalty player search
- [ ] Achievement CRUD
- [ ] Leaderboard list and create
- [ ] Wagering progress by player
- [ ] Partner payout creation

---

## Files to Modify

| Service | File | Changes |
|---------|------|---------|
| bonus-engine | `src/modules/wagering/wagering.controller.ts` | Create new |
| bonus-engine | `src/modules/wagering/wagering.service.ts` | Add player methods |
| bonus-engine | `src/modules/wagering/wagering.module.ts` | Export controller |
| bonus-engine | `src/modules/gamification/gamification.controller.ts` | Add CRUD endpoints |
| bonus-engine | `src/modules/gamification/gamification.service.ts` | Add service methods |
| bonus-engine | `src/modules/gamification/dto/` | Add DTOs |
| bonus-engine | `src/modules/loyalty/loyalty.controller.ts` | Add player search |
| bonus-engine | `src/modules/loyalty/loyalty.service.ts` | Add search method |
| partner-matrix | `src/modules/payout/payout.controller.ts` | Add POST alias |
| partner-matrix | `src/modules/payout/dto/create-payout.dto.ts` | Create new |
| infrastructure | Kong config | Add routes |

---

## Deployment Order

1. Deploy Kong route updates (no downtime)
2. Deploy bonus-engine changes
3. Deploy partner-matrix changes
4. Verify all endpoints via staging
5. Update frontend to use correct paths
6. Remove any frontend fallbacks returning `[]`
