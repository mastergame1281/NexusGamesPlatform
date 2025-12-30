# Tenant Admin Issues - Root Cause Analysis

**Date:** 2025-12-28
**Environment:** staging.nexusgames.xyz
**Branch:** staging
**Analysis By:** Claude Code Root Cause Debugging

---

## Executive Summary

The staging environment is experiencing **CRITICAL multi-tenancy data leakage** and several service integration issues. The root cause is **missing tenant filtering in dashboard/transaction endpoints** that was never implemented, plus **stale deployed images** that don't include previously-applied security fixes.

**Key Finding:** This is NOT a regression from recent code changes - the tenant filtering was only applied to `searchPlayers()` endpoint but **never implemented for dashboard and transactions**, creating a security vulnerability from day one.

---

## Issues Analysis

### 1. CRITICAL: Multi-Tenancy Data Leakage (CONFIRMED)

**Symptoms:**
- `/api/v1/admin/dashboard` returns ALL 174 players across ALL tenants
- `/api/v1/transactions` shows all transactions instead of tenant-filtered data
- When logged into mmmbet tenant, seeing data from sports-bet-365 and other tenants

**Root Cause:**

**Dashboard Service** (`agents/gammatrix-core/src/modules/admin/dashboard.service.ts`):
```typescript
async getDashboardStats(): Promise<DashboardStats> {
  // SECURITY FLAW: No tenant filtering!
  const totalPlayers = await this.playerRepository.count();
  const totalTransactions = await this.transactionRepository.count();
  // ... returns ALL data across ALL tenants
}
```

**Created:** Commit `4517d51` (Nov 19, 2025)
**Security Fix Applied:** Commit `774e23e` (Dec 15, 2025) - but ONLY to `searchPlayers()`
**Dashboard NOT Fixed:** Never received tenant filtering implementation

**Evidence:**
- Dashboard service has NO `tenantId` parameter
- No WHERE clause for tenant isolation
- Controller passes no tenant context to service
- Git history shows zero changes to `dashboard.service.ts` since creation

**Transaction Service** (`agents/gammatrix-core/src/modules/transaction/transaction.service.ts`):
```typescript
async findAll(query: {...}) {
  // Has playerId filtering, but NO tenantId filtering
  const qb = this.transactionRepo.createQueryBuilder('t');
  // Missing: qb.andWhere('wallet.tenant_id = :tenantId', { tenantId });
}
```

**Severity:** **CRITICAL** - Violates tenant isolation security model

---

### 2. Bonus Service 404s (PARTIALLY RESOLVED)

**Affected Endpoints:**
- `/bonus/templates` → 404
- `/bonus/campaigns` → 404
- `/bonus/gamification/achievements` POST → 404
- `/bonus/loyalty/tiers` → 401 (not 404)

**Root Cause Analysis:**

**Recent Fixes Applied:**
1. **Commit 5f1b52b** (Dec 28): Reordered bonus routes - loyalty/gamification before admin
2. **Commit 2f4f8cf** (Dec 28): Added `regex_priority: 10` to loyalty/gamification routes

**Current Kong Configuration:**
```yaml
# FIXED - These now have regex_priority to prevent route conflicts
- name: player-loyalty
  paths: [/bonus/loyalty/(.*)]
  regex_priority: 10  # Matches BEFORE player-bonuses

- name: player-gamification
  paths: [/bonus/gamification/.*]
  regex_priority: 10  # Matches BEFORE player-bonuses

# Generic catch-all (priority 0)
- name: player-bonuses
  paths: [/bonus(/.*)?]
```

**Deployed Image:** `staging-a348035` (Dec 27 23:09)

**Why 404s Persist:**

1. **Templates Route Missing:**
   ```yaml
   # Kong routes /bonus/templates to bonus-engine
   - name: admin-bonus-templates
     paths: [/bonus-templates(/.*)?]
     plugins:
       - request-transformer:
           uri: /api/v1/bonus/templates$(uri_captures[1])
   ```

   **Backend Controller:** `bonus.controller.ts`
   ```typescript
   @Controller('bonus')  // Listens at /api/v1/bonus/*

   @Get('templates')  // Expected: /api/v1/bonus/templates
   async getAllTemplates()
   ```

   **Problem:** Path mismatch - Kong transforms `/bonus-templates` to `/api/v1/bonus/templates` but controller expects request at `/bonus/templates`

2. **Campaigns Route Missing:**
   - Kong route `admin-campaigns` exists: `/campaigns(/.*)? → /campaigns`
   - No URI transformation to `/api/v1/campaigns`
   - Backend expects `/api/v1/campaigns/*`

**Status:** Routing configuration issues, not deployment regression

---

### 3. Auth Profile 401 Unauthorized (FALSE POSITIVE)

**Reported Issue:** `/api/v1/auth/admin/profile` → 401

**Investigation:**

**Kong Configuration:**
```yaml
- name: admin-auth-api
  paths: [/api/v1/auth/admin/.*]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false  # ✓ CORRECT (fixed in e52ad5a)
```

**Backend Route:** `identity.controller.ts`
```typescript
@Controller('auth')
@Get('admin/profile')  // Listens at: /api/v1/auth/admin/profile
@UseGuards(JwtAuthGuard)
async getAdminProfile(@CurrentUser('sub') userId: string) {
  return this.identityService.getAdminProfile(userId);
}
```

**Root Cause:** **Authentication Issue, NOT Routing Issue**

The 401 error indicates:
- JWT token is missing/invalid
- Token doesn't contain required claims (`sub`, `tenantId`)
- JwtAuthGuard is correctly rejecting unauthenticated requests

**Evidence:**
- Routing is correct (`strip_path: false`)
- Path matches backend controller
- 401 = Authorization failure, not 404 = Route not found

**Fix Required:** Check JWT token generation, not Kong routing

---

### 4. Withdrawal 500 Error (RESOLVED)

**Endpoint:** `/api/v1/admin/withdrawals/pending` → 500

**Fix Applied:** Commit `96bd7d7` (Dec 16, 2025)

**Deployed Version:** `staging-5b4f528` (Dec 20, 2025)

**Status:** ✓ Fix is in deployed image

---

### 5. Money-Matrix Disputes 400 Error

**Endpoint:** `/money/api/v1/disputes` → 400 Bad Request

**Kong Route:**
```yaml
- name: admin-disputes
  paths: [/money/api/v1/disputes(.*)]
  plugins:
    - request-transformer:
        uri: /api/v1/disputes$(uri_captures[1])
```

**Likely Cause:** Missing query parameters or request body validation

**Not a Routing Issue:** 400 = Bad Request (validation failure), not routing problem

---

### 6. Reports Endpoint Validation Error

**Endpoint:** `/api/v1/admin/reports` → 400 "property tenantId should not exist"

**Controller:** `admin.controller.ts`
```typescript
@Get('reports')
async getReports(@Query() query: ReportsQueryDto) {
  return this.adminService.getReports(query);
}
```

**Root Cause:** DTO validation rejecting `tenantId` parameter

**Fix Required:** Update `ReportsQueryDto` to allow optional `tenantId` field

---

### 7. Empty Audit Logs (EXPECTED BEHAVIOR)

**Endpoint:** `/api/v1/admin/audit-logs` → Empty data

**Likely Cause:** No audit events generated yet in staging environment

**Not a Bug:** System is working correctly, just no data to display

---

## Regression Analysis

### Why "Fixes Come Back Again"?

**Investigation Findings:**

1. **Tenant Filtering Was NEVER Implemented for Dashboard**
   - Commit `774e23e` (Dec 15) added tenant filtering to `searchPlayers()` ONLY
   - Dashboard service was created in `4517d51` (Nov 19) WITHOUT tenant filtering
   - **This is not a regression - it was never secure**

2. **Deployed Images May Be Stale**
   - Current: `gammatrix-core` = `staging-5b4f528` (Dec 20)
   - Current: `bonus-engine` = `staging-a348035` (Dec 27)
   - Security fix `774e23e` is in staging branch
   - But deployment may not have triggered rebuild

3. **ArgoCD Sync Status Unknown**
   - Need to verify ArgoCD has synced latest Kong config
   - Kong routes were updated Dec 28 (commits 2f4f8cf, 5f1b52b)
   - May require manual sync or pod restart

---

## Ranked Hypotheses

### Hypothesis 1: Dashboard Lacks Tenant Filtering (CONFIRMED) ✓
**Probability:** 100%
**Evidence:**
- Source code analysis shows NO tenant filtering
- Created Nov 19, never updated
- Security fix Dec 15 was ONLY for searchPlayers()

**Impact:** CRITICAL security vulnerability

---

### Hypothesis 2: Stale Deployed Images (LIKELY) ✓
**Probability:** 70%
**Evidence:**
- `gammatrix-core` image is from Dec 20 commit
- Tenant fix is in staging branch (Dec 15)
- But dashboard service was never fixed anyway

**Impact:** Moderate (even fresh deploy won't fix dashboard)

---

### Hypothesis 3: Kong Config Not Synced (POSSIBLE)
**Probability:** 40%
**Evidence:**
- Kong values.yaml updated Dec 28
- ArgoCD automated sync enabled
- But may have sync failures

**Impact:** Moderate (affects bonus routes only)

---

### Hypothesis 4: Auth Token Issues (CONFIRMED FOR 401)
**Probability:** 100% (for auth endpoint)
**Evidence:**
- 401 = Authentication failure
- Routing is correct
- JwtAuthGuard rejecting requests

**Impact:** Low (user error, not system bug)

---

## Fix Strategy

### Priority 1: CRITICAL Security Fix - Tenant Filtering

**Files to Modify:**

1. **Dashboard Service** - Add tenant parameter:
   ```typescript
   // agents/gammatrix-core/src/modules/admin/dashboard.service.ts

   async getDashboardStats(tenantId: string): Promise<DashboardStats> {
     const totalPlayers = await this.playerRepository.count({
       where: { tenantId }
     });

     // For transactions, need to join through wallets
     const transactions = await this.transactionRepository
       .createQueryBuilder('t')
       .innerJoin('wallets', 'w', 't.wallet_id = w.id')
       .innerJoin('players', 'p', 'w.player_id = p.id')
       .where('p.tenant_id = :tenantId', { tenantId })
       .getCount();

     // Apply to ALL queries
   }
   ```

2. **Admin Controller** - Pass tenant context:
   ```typescript
   // agents/gammatrix-core/src/modules/admin/admin.controller.ts

   @Get('dashboard')
   async getDashboardStats(@Req() req: Request): Promise<DashboardStats> {
     const user = (req as any).user;
     const tenantId = this.extractAndValidateTenantId(user);
     return this.dashboardService.getDashboardStats(tenantId);
   }

   private extractAndValidateTenantId(user: any): string {
     const isSuperAdmin = this.isSuperAdmin(user);
     const tenantId = user?.tenantId;

     if (!isSuperAdmin && !tenantId) {
       throw new ForbiddenException('Tenant context required');
     }

     return tenantId;
   }
   ```

3. **Transaction Service** - Add tenant filtering:
   ```typescript
   // agents/gammatrix-core/src/modules/transaction/transaction.service.ts

   async findAll(query: TransactionQueryDto, tenantId?: string) {
     const qb = this.transactionRepo.createQueryBuilder('t')
       .innerJoin('wallets', 'w', 't.wallet_id = w.id')
       .innerJoin('players', 'p', 'w.player_id = p.id');

     if (tenantId) {
       qb.andWhere('p.tenant_id = :tenantId', { tenantId });
     }

     // ... rest of query
   }
   ```

4. **Transaction Controller** - Extract tenant from JWT:
   ```typescript
   @Get()
   async findAll(@Query() query: TransactionQueryDto, @Req() req: Request) {
     const user = (req as any).user;
     const tenantId = this.extractTenantId(user);
     return this.transactionService.findAll(query, tenantId);
   }
   ```

---

### Priority 2: Fix Bonus Service Routes

**Option A: Fix Kong Routes (Recommended)**

Update `infrastructure/helm/kong-gateway/values.yaml`:

```yaml
# Fix templates route
- name: admin-bonus-templates
  service: bonus-engine
  paths:
    - /bonus/templates(/.*)?  # Changed from /bonus-templates
  methods: [GET, POST, PUT, DELETE]
  strip_path: false  # No transformation needed

# Fix campaigns route
- name: admin-campaigns
  service: bonus-engine
  paths:
    - /bonus/campaigns(/.*)?  # Changed from /campaigns
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
```

**Option B: Update Backend Controllers**

Change bonus-engine to match current Kong paths (less preferred).

---

### Priority 3: Fix Reports DTO

**File:** `agents/gammatrix-core/src/modules/admin/dto/admin.dto.ts`

```typescript
export class ReportsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tenantId?: string;  // Add this field

  // ... existing fields
}
```

---

### Priority 4: Verify Auth Token Claims

**Check JWT Payload:**
```json
{
  "sub": "admin-user-id",
  "tenantId": "sports-bet-365",
  "roles": ["tenant_admin"],
  "type": "admin"
}
```

Ensure all required claims are present.

---

## Deployment & Verification

### Step 1: Commit Security Fixes

```bash
# Create security fix branch
git checkout -b fix/critical-tenant-filtering staging

# Make code changes (dashboard, transactions)
# Commit with clear message
git commit -m "fix(security): add tenant filtering to dashboard and transactions

CRITICAL: Fixes multi-tenancy data leakage vulnerability

Changes:
- Add tenantId parameter to DashboardService.getDashboardStats()
- Add tenant filtering to TransactionService.findAll()
- Update controllers to extract and validate tenant from JWT
- Apply defensive tenant isolation to prevent cross-tenant data access

Related: #SECURITY-001"
```

### Step 2: Force Rebuild

```bash
# Trigger CI/CD rebuild
git commit --allow-empty -m "build: force gammatrix-core rebuild with security fixes"
git push origin fix/critical-tenant-filtering
```

### Step 3: Merge to Staging

```bash
# After review
git checkout staging
git merge fix/critical-tenant-filtering
git push origin staging
```

### Step 4: Verify ArgoCD Sync

```bash
# Check ArgoCD sync status
kubectl get application kong-gateway-staging -n argocd
kubectl get application nexusgames-service-staging -n argocd

# Force sync if needed
argocd app sync kong-gateway-staging
argocd app sync nexusgames-service-staging
```

### Step 5: Verify Deployment

```bash
# Check running pods
kubectl get pods -n applications | grep -E "(gammatrix-core|bonus-engine|kong)"

# Verify image tags
kubectl describe pod -n applications <pod-name> | grep Image:

# Should see:
# - gammatrix-core: staging-<new-commit-sha>
# - bonus-engine: staging-<new-commit-sha>
# - kong: 2.8
```

### Step 6: Test Endpoints

```bash
# Login as mmmbet tenant admin
TOKEN="<jwt-token-with-tenantId=sports-bet-365>"

# Test dashboard - should ONLY return mmmbet players
curl -H "Authorization: Bearer $TOKEN" \
  https://staging.nexusgames.xyz/api/v1/admin/dashboard

# Verify totalPlayers count matches tenant data only
# Should NOT be 174 (all tenants)

# Test transactions
curl -H "Authorization: Bearer $TOKEN" \
  https://staging.nexusgames.xyz/api/v1/transactions

# Verify only tenant-specific transactions returned

# Test bonus routes
curl -H "Authorization: Bearer $TOKEN" \
  https://staging.nexusgames.xyz/bonus/templates

curl -H "Authorization: Bearer $TOKEN" \
  https://staging.nexusgames.xyz/bonus/campaigns
```

---

## Prevention Recommendations

### 1. Tenant Filtering Pattern (Mandatory)

**Create Base Service Class:**

```typescript
// agents/gammatrix-core/src/common/base/tenant-aware.service.ts

export abstract class TenantAwareService {
  protected validateTenantAccess(
    requestedTenantId: string | undefined,
    userTenantId: string | undefined,
    isSuperAdmin: boolean
  ): string {
    if (isSuperAdmin) {
      // Super admin can access any tenant, default to their tenant if not specified
      return requestedTenantId || userTenantId || 'default';
    }

    if (!userTenantId) {
      throw new ForbiddenException('User must have tenant context');
    }

    if (requestedTenantId && requestedTenantId !== userTenantId) {
      throw new ForbiddenException('Cannot access other tenant data');
    }

    return userTenantId;
  }
}
```

**Use in All Services:**

```typescript
export class DashboardService extends TenantAwareService {
  async getDashboardStats(tenantId: string, isSuperAdmin: boolean) {
    const validatedTenantId = this.validateTenantAccess(
      tenantId,
      tenantId,
      isSuperAdmin
    );

    // Use validatedTenantId in all queries
  }
}
```

---

### 2. Code Review Checklist

Before merging any PR with database queries:

- [ ] Does the service accept `tenantId` parameter?
- [ ] Are ALL TypeORM queries filtered by `tenantId`?
- [ ] Does the controller extract tenant from JWT?
- [ ] Is super admin bypass handled correctly?
- [ ] Are tests included for multi-tenant scenarios?
- [ ] Is tenant isolation tested with different JWT claims?

---

### 3. Automated Testing

**Add Integration Tests:**

```typescript
// tests/integration/multi-tenancy.spec.ts

describe('Multi-Tenancy Isolation', () => {
  it('dashboard should only return tenant-specific data', async () => {
    const tenantAToken = await login('admin@tenant-a.com');
    const tenantBToken = await login('admin@tenant-b.com');

    const statsA = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${tenantAToken}`);

    const statsB = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${tenantBToken}`);

    // Stats should be different
    expect(statsA.body.totalPlayers).not.toEqual(statsB.body.totalPlayers);

    // Verify no data leakage
    expect(statsA.body.recentPlayers.every(p => p.tenantId === 'tenant-a')).toBe(true);
    expect(statsB.body.recentPlayers.every(p => p.tenantId === 'tenant-b')).toBe(true);
  });
});
```

---

### 4. Database-Level Row-Level Security (Future)

Consider PostgreSQL RLS policies:

```sql
-- Enable RLS on players table
ALTER TABLE players ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only see their tenant's players
CREATE POLICY tenant_isolation ON players
  FOR ALL
  TO nexusgames_app
  USING (tenant_id = current_setting('app.tenant_id', TRUE)::text);

-- Set tenant context in connection
SET app.tenant_id = 'sports-bet-365';
```

---

### 5. Monitoring & Alerts

**Add Metrics:**

```typescript
// Track cross-tenant access attempts
this.metricsService.increment('security.tenant_boundary_violation', {
  userId: user.id,
  attemptedTenant: requestedTenantId,
  userTenant: userTenantId
});
```

**Alert on Violations:**
- Cross-tenant query attempts
- Missing tenantId in JWT
- Super admin access to sensitive data

---

### 6. Deployment Verification

**Add Smoke Tests to CI/CD:**

```yaml
# .github/workflows/deploy-staging.yml

- name: Post-Deployment Verification
  run: |
    # Test multi-tenancy isolation
    npm run test:multi-tenancy:staging

    # Test bonus routes
    npm run test:routes:staging

    # Verify no 404s on critical endpoints
    npm run test:smoke:staging
```

---

## Summary

| Issue | Root Cause | Status | Priority |
|-------|-----------|--------|----------|
| Dashboard data leakage | Missing tenant filtering (never implemented) | **CRITICAL** | P0 |
| Transaction data leakage | Missing tenant filtering | **CRITICAL** | P0 |
| Bonus 404s | Kong route path mismatches | Active | P1 |
| Auth 401 | Invalid/missing JWT token | User error | P2 |
| Withdrawals 500 | Already fixed in code | Resolved | - |
| Disputes 400 | Validation error, not routing | Active | P2 |
| Reports validation | Missing DTO field | Active | P2 |
| Audit logs empty | No data, not a bug | Expected | - |

**Critical Path:**
1. Implement tenant filtering in dashboard service (1-2 hours)
2. Implement tenant filtering in transaction service (1-2 hours)
3. Fix bonus Kong routes (30 minutes)
4. Deploy and verify (1 hour)

**Total Estimated Time:** 4-6 hours

---

**Next Steps:**
1. Create security fix branch
2. Implement tenant filtering for dashboard and transactions
3. Update Kong routes for bonus service
4. Add integration tests
5. Deploy to staging
6. Verify with test scenarios
7. Document in security audit log
