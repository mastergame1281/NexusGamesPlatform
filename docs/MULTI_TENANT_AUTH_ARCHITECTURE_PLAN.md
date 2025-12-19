# Multi-Tenant Admin Authorization Architecture Plan

## Executive Summary

This document outlines the comprehensive fix for NexusGames multi-tenant admin authorization. The current system has a **split-brain authentication problem** where admins exist in two separate databases (auth-service and gammatrix-core), causing login failures and permission inconsistencies.

## Current Architecture (Broken)

```
                    ┌─────────────────────────────────────────────────────────────┐
                    │                      CURRENT (BROKEN)                       │
                    └─────────────────────────────────────────────────────────────┘

┌──────────────────┐     ┌──────────────────┐     ┌──────────────────────────────┐
│  Admin Portal    │     │   Kong Gateway   │     │      Backend Services        │
│                  │     │                  │     │                              │
│ admin.nexus.xyz  │────▶│ /api/v1/auth/*   │────▶│  gammatrix-core:8001         │
│                  │     │                  │     │  ├─ POST /auth/admin/login   │
│ sports-bet.admin │     │                  │     │  │  └─ Queries LOCAL Admin   │◀── PROBLEM!
│ .nexus.xyz       │     │                  │     │  │     table (gammatrix DB)  │
└──────────────────┘     └──────────────────┘     │  │                           │
                                                   │  └─ GET /auth/admin/profile  │
                                                   │                              │
                                                   │  auth-service:3000           │
                                                   │  ├─ POST /auth/admin/login   │
                                                   │  │  └─ Queries User table    │◀── CORRECT!
                                                   │  │     (auth-service DB)     │
                                                   │  └─ Admin Management APIs    │
                                                   └──────────────────────────────┘

PROBLEM: Admin created in auth-service doesn't exist in gammatrix-core's Admin table!
         Frontend calls gammatrix-core → login fails → "Invalid credentials"
```

## Target Architecture (Fixed)

```
                    ┌─────────────────────────────────────────────────────────────┐
                    │                    TARGET (FIXED)                           │
                    └─────────────────────────────────────────────────────────────┘

┌──────────────────┐     ┌──────────────────┐     ┌──────────────────────────────┐
│  Admin Portal    │     │   Kong Gateway   │     │      Backend Services        │
│                  │     │                  │     │                              │
│ admin.nexus.xyz  │────▶│ /api/v1/auth/*   │────▶│  auth-service:3000           │◀── SINGLE
│  (Super Admin)   │     │                  │     │  ├─ POST /auth/admin/login   │    SOURCE
│                  │     │ Route admin/*    │     │  ├─ GET /auth/admin/profile  │    OF TRUTH
│ {tenant}.admin   │     │ to auth-service  │     │  └─ Admin Management         │
│ .nexus.xyz       │     │                  │     │                              │
│  (Tenant Admin)  │     │                  │     │  gammatrix-core:8001         │
└──────────────────┘     └──────────────────┘     │  ├─ Validates JWT via        │
                                                   │  │  auth-service client      │
        │                                          │  └─ No local Admin table    │
        │                                          │                              │
        ▼                                          │  All other services:         │
   ┌──────────┐                                    │  ├─ Validates JWT via        │
   │ TenantId │                                    │  │  shared secret OR         │
   │ from URL │                                    │  │  auth-service introspect  │
   │ subdomain│                                    │  └─ Trusts claims in JWT     │
   └──────────┘                                    └──────────────────────────────┘
```

## Root Cause Analysis

### Issue 1: Dual Admin Tables
| Database | Table | Created By | Used By |
|----------|-------|------------|---------|
| auth-service | `users` (type='admin') | AdminService.createAdmin() | auth-service login |
| gammatrix-core | `admins` | AuthService.adminRegister() | gammatrix-core login |

**Result**: Admin created in auth-service has no record in gammatrix-core's `admins` table.

### Issue 2: JWT Payload Mismatch
```typescript
// auth-service JWT payload (CORRECT - Multi-tenant RBAC)
{
  sub: "uuid",
  email: "admin@sports-bet.com",
  type: "admin",
  tenantId: "sports-bet-365",        // ✓ Tenant-scoped
  roles: ["tenant_admin"],            // ✓ Array format
  permissions: ["player:*:tenant"]    // ✓ Scoped permissions
}

// gammatrix-core JWT payload (LEGACY - No tenant support)
{
  sub: "uuid",
  email: "admin@example.com",
  type: "admin",
  role: "ADMIN",                      // ✗ Single string
  permissions: ["dashboard:view"]     // ✗ No scope
  // Missing: tenantId, roles array
}
```

### Issue 3: Frontend Routing
Frontend calls `/api/v1/auth/admin/login` which Kong routes to **gammatrix-core**, not auth-service.

### Issue 4: Missing Tenant Filtering
Most frontend pages don't pass `tenantId` to API calls, relying entirely on backend enforcement.

---

## Implementation Plan

### Phase 1: Backend - Single Source of Truth

#### Step 1.1: Update Kong Routes
Route admin authentication to auth-service:

```bash
# Add auth-service route for admin auth
curl -X POST $KONG_ADMIN/services \
  -d name=auth-service \
  -d url=http://auth-service.applications.svc.cluster.local:3000

curl -X POST $KONG_ADMIN/services/auth-service/routes \
  -d 'paths[]=/api/v1/auth/admin' \
  -d 'strip_path=false'
```

#### Step 1.2: Deprecate gammatrix-core Admin Auth
File: `agents/gammatrix-core/src/modules/auth/auth.controller.ts`

```typescript
// BEFORE
@Post('admin/login')
async adminLogin(@Body() dto: LoginDto, @Req() req: Request) {
  return this.authService.adminLogin(dto, ip, userAgent);
}

// AFTER - Proxy to auth-service
@Post('admin/login')
async adminLogin(@Body() dto: LoginDto, @Req() req: Request) {
  // Proxy to auth-service for centralized admin auth
  return this.authServiceClient.adminLogin(dto.email, dto.password, dto.tenantId);
}
```

#### Step 1.3: Add Admin Login to AuthServiceClient
File: `agents/gammatrix-core/src/clients/auth-service.client.ts`

```typescript
/**
 * Admin login via auth-service (centralized auth)
 */
async adminLogin(email: string, password: string, tenantId?: string): Promise<{
  accessToken: string;
  refreshToken: string;
  admin: {
    id: string;
    email: string;
    name: string;
    role: string;
    roles: string[];
    permissions: string[];
    tenantId: string;
  };
}> {
  const response = await this.circuitBreaker.execute(
    'auth-service-admin-login',
    async () => {
      const result = await firstValueFrom(
        this.httpService.post(
          `${this.config.baseUrl}/api/v1/auth/admin/login`,
          { email, password, tenantId },
          {
            headers: { 'Content-Type': 'application/json' },
            timeout: this.config.timeout,
          },
        ),
      );
      return result.data;
    },
  );
  return response;
}
```

#### Step 1.4: Update JWT Strategy
File: `agents/gammatrix-core/src/modules/auth/strategies/jwt.strategy.ts`

```typescript
async validate(payload: any) {
  // Trust auth-service JWT claims directly
  if (payload.type === 'admin') {
    return {
      id: payload.sub,
      email: payload.email,
      type: payload.type,
      tenantId: payload.tenantId,
      roles: payload.roles || [],
      permissions: payload.permissions || [],
      isAdmin: true,
    };
  }

  // Player validation (existing logic)
  const player = await this.playerRepo.findOne({ where: { id: payload.sub } });
  if (!player) throw new UnauthorizedException('User not found');
  return { ...player, isAdmin: false };
}
```

### Phase 2: Tenant-Scoped Guards

#### Step 2.1: Create TenantGuard
File: `agents/gammatrix-core/src/common/guards/tenant.guard.ts`

```typescript
@Injectable()
export class TenantGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) return false;

    // Super admin can access any tenant
    if (user.roles?.includes('super_admin') || user.roles?.includes('SUPER_ADMIN')) {
      return true;
    }

    // Tenant admin must have tenantId in JWT
    if (!user.tenantId) {
      throw new ForbiddenException('Tenant context required');
    }

    // Add tenantId to request for downstream use
    request.tenantContext = user.tenantId;
    return true;
  }
}
```

#### Step 2.2: Create TenantScope Decorator
File: `agents/gammatrix-core/src/common/decorators/tenant-scope.decorator.ts`

```typescript
export const TenantScope = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): string | null => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user;

    // Super admin can optionally filter by tenant
    if (user.roles?.includes('super_admin')) {
      return request.query.tenantId || null; // null = all tenants
    }

    // Tenant admin always scoped to their tenant
    return user.tenantId;
  },
);
```

#### Step 2.3: Apply to Controllers
File: `agents/gammatrix-core/src/modules/player/player.controller.ts`

```typescript
@Get()
@UseGuards(JwtAuthGuard, TenantGuard)
async getPlayers(
  @Query() filters: PlayerFiltersDto,
  @TenantScope() tenantId: string | null,
) {
  return this.playerService.findAll({
    ...filters,
    tenantId, // Auto-filtered for tenant admins
  });
}
```

### Phase 3: Frontend Tenant Context

#### Step 3.1: Update apiClient.ts
File: `nexus-admin-portal/src/services/apiClient.ts`

```typescript
// Add tenant header interceptor
private setupTenantInterceptor() {
  this.client.interceptors.request.use((config) => {
    // Get tenant context from localStorage or subdomain
    const tenantContext = localStorage.getItem('tenantContext');
    if (tenantContext) {
      config.headers['X-Tenant-Id'] = tenantContext;
    }
    return config;
  });
}

// Update all data fetching methods to include tenantId
async getPlayers(filters?: PlayerFilters, tenantId?: string | null) {
  const params = { ...filters };
  if (tenantId) {
    params.tenantId = tenantId;
  }
  const { data } = await this.client.get('/api/v1/players', { params });
  return data;
}
```

#### Step 3.2: Create useTenantContext Hook
File: `nexus-admin-portal/src/hooks/useTenantContext.ts`

```typescript
export function useTenantContext() {
  const { admin, isSuperAdmin, isTenantAdmin } = useAuth();
  const detectedTenant = useMemo(() => getTenantFromSubdomain(), []);

  // Tenant admin always uses their tenantId from JWT
  // Super admin can select tenant or view all (null)
  const [selectedTenant, setSelectedTenant] = useState<string | null>(null);

  const effectiveTenantId = useMemo(() => {
    if (isTenantAdmin) {
      return admin?.tenantId || detectedTenant;
    }
    return selectedTenant; // Super admin's choice (null = all)
  }, [isTenantAdmin, admin?.tenantId, detectedTenant, selectedTenant]);

  return {
    tenantId: effectiveTenantId,
    isSuperAdmin,
    isTenantAdmin,
    canSwitchTenant: isSuperAdmin,
    setSelectedTenant,
    detectedTenant,
  };
}
```

#### Step 3.3: Update PlayersPage
File: `nexus-admin-portal/src/pages/PlayersPage.tsx`

```typescript
const PlayersPage: FC = () => {
  const { tenantId, isSuperAdmin } = useTenantContext();

  const { data, isLoading } = usePlayersQuery({
    ...filters,
    tenantId, // Automatically scoped for tenant admins
  });

  return (
    <Box>
      {isSuperAdmin && <TenantSelector />}
      <PlayersTable data={data} />
    </Box>
  );
};
```

#### Step 3.4: Add Tenant Validation on Login
File: `nexus-admin-portal/src/context/AuthContext.tsx`

```typescript
const login = useCallback(async (email: string, password: string, tenantId: string) => {
  const response = await adminApiClient.adminLogin(email, password, tenantId);
  const adminData = response.admin;

  // Validate tenant match for subdomain-based portals
  const detectedTenant = getTenantFromSubdomain();
  if (detectedTenant && detectedTenant !== 'default') {
    if (adminData.tenantId !== detectedTenant) {
      throw new Error(`Access denied: You don't have access to tenant ${detectedTenant}`);
    }
  }

  setAdmin(adminData);
}, []);
```

---

## Database Changes

### Option A: Remove Duplicate Admin Table (Recommended)
```sql
-- Deprecate gammatrix-core admin table
-- All admin auth goes through auth-service

-- 1. Export existing admins (for migration)
-- SELECT * FROM gammatrix.admins INTO OUTFILE '/tmp/admins_backup.csv';

-- 2. Migrate to auth-service users table
-- (Run migration script to create users with type='admin')

-- 3. After verification, drop the table
-- DROP TABLE gammatrix.admins;
```

### Option B: Sync Tables (Temporary)
If immediate migration isn't feasible, sync admin records:

```typescript
// auth-service: Webhook on admin create/update
@Post('internal/admin/sync')
async syncAdmin(@Body() dto: SyncAdminDto) {
  // Notify other services of admin changes
  await this.kafkaService.publish('admin.sync', dto);
}
```

---

## Testing Plan

### Test Case 1: Super Admin Login
```bash
# URL: https://admin.nexusgames.xyz
# Expected: Can login, see all tenants, switch context

curl -X POST https://api.nexusgames.xyz/api/v1/auth/admin/login \
  -H "Content-Type: application/json" \
  -d '{"email":"superadmin@nexusgames.com","password":"xxx","tenantId":"default"}'

# Expected response:
{
  "accessToken": "...",
  "admin": {
    "role": "SUPER_ADMIN",
    "roles": ["super_admin"],
    "tenantId": "default"
  }
}
```

### Test Case 2: Tenant Admin Login
```bash
# URL: https://sports-bet.admin.nexusgames.xyz
# Expected: Can only see sports-bet-365 data

curl -X POST https://api.nexusgames.xyz/api/v1/auth/admin/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@sports-bet.com","password":"xxx","tenantId":"sports-bet-365"}'

# Expected response:
{
  "accessToken": "...",
  "admin": {
    "role": "TENANT_ADMIN",
    "roles": ["tenant_admin"],
    "tenantId": "sports-bet-365"
  }
}
```

### Test Case 3: Cross-Tenant Access Prevention
```bash
# Tenant admin token trying to access another tenant's players
curl -X GET https://api.nexusgames.xyz/api/v1/players?tenantId=casino-royale \
  -H "Authorization: Bearer <sports-bet-admin-token>"

# Expected: 403 Forbidden
```

### Test Case 4: API Tenant Filtering
```bash
# Tenant admin gets players - should auto-filter
curl -X GET https://api.nexusgames.xyz/api/v1/players \
  -H "Authorization: Bearer <sports-bet-admin-token>"

# Expected: Only sports-bet-365 players returned
```

---

## Migration Checklist

### Backend
- [ ] Add Kong route for `/api/v1/auth/admin/*` → auth-service
- [ ] Add `adminLogin()` method to gammatrix-core AuthServiceClient
- [ ] Update gammatrix-core auth.controller to proxy admin login
- [ ] Create TenantGuard and TenantScope decorator
- [ ] Apply tenant filtering to player, transaction, bonus endpoints
- [ ] Deprecate local Admin entity in gammatrix-core

### Frontend
- [ ] Update apiClient.adminLogin to handle auth-service response
- [ ] Create useTenantContext hook
- [ ] Add tenant validation on login (subdomain vs JWT tenantId)
- [ ] Update PlayersPage with tenant filtering
- [ ] Update FinancialPage with tenant filtering
- [ ] Update BonusesPage with tenant filtering
- [ ] Add TenantSelector for super admin UI

### Infrastructure
- [ ] Configure Kong route for auth-service admin endpoints
- [ ] Ensure JWT_SECRET is consistent across services
- [ ] Update CORS for *.admin.nexusgames.xyz

### Testing
- [ ] Super admin login at admin.nexusgames.xyz
- [ ] Tenant admin login at sports-bet.admin.nexusgames.xyz
- [ ] Verify tenant admin cannot access other tenant data
- [ ] Verify super admin can switch tenant context
- [ ] Verify API filtering works for all scoped endpoints

---

## Files to Modify

### Backend (Priority Order)
1. `agents/gammatrix-core/src/clients/auth-service.client.ts` - Add adminLogin
2. `agents/gammatrix-core/src/modules/auth/auth.controller.ts` - Proxy to auth-service
3. `agents/gammatrix-core/src/modules/auth/strategies/jwt.strategy.ts` - Trust admin JWT
4. `agents/gammatrix-core/src/common/guards/tenant.guard.ts` - NEW FILE
5. `agents/gammatrix-core/src/common/decorators/tenant-scope.decorator.ts` - NEW FILE
6. `agents/gammatrix-core/src/modules/player/player.controller.ts` - Apply guards

### Frontend (Priority Order)
1. `nexus-admin-portal/src/services/apiClient.ts` - Route to auth-service
2. `nexus-admin-portal/src/hooks/useTenantContext.ts` - NEW FILE
3. `nexus-admin-portal/src/context/AuthContext.tsx` - Tenant validation
4. `nexus-admin-portal/src/pages/PlayersPage.tsx` - Tenant filtering
5. `nexus-admin-portal/src/components/TenantSelector.tsx` - NEW FILE

---

## Rollback Plan

If issues arise:
1. Revert Kong route for admin auth back to gammatrix-core
2. Keep both auth paths active during transition
3. Use feature flag `USE_CENTRALIZED_ADMIN_AUTH=true/false`

---

## Timeline Estimate

| Phase | Tasks | Dependencies |
|-------|-------|--------------|
| 1 | Kong routing + AuthServiceClient update | None |
| 2 | Tenant guards and decorators | Phase 1 |
| 3 | Frontend tenant context | Phase 1 |
| 4 | Apply to all endpoints | Phases 2, 3 |
| 5 | Testing and verification | Phase 4 |

---

*Document created: $(date)*
*Author: Claude Code Assistant*
