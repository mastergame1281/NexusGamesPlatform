# Backend Integration Fixes Required

**Date:** 2025-12-15
**Priority:** HIGH - Security & Integration Issues
**Estimated Effort:** 2-3 days

---

## Executive Summary

Integration verification between the Admin Portal and Backend services identified **critical security gaps** and **API misalignments**. The frontend fixes have been applied; this document details the required backend changes.

---

## 1. CRITICAL: Multi-Tenant Security - Apply TenantValidationGuard Globally

### Problem
Backend services have `TenantValidationGuard` implemented but **NOT applied globally**. This allows potential cross-tenant data access.

### Current State
- `auth-service`: Guard exists at `src/common/guards/tenant-validation.guard.ts` but not used
- `gammatrix-core`: `TenantGuard` only applied to `PlayerController.findAll()`
- `bonus-engine`: No tenant guard
- `money-matrix`: No tenant guard
- `white-label-engine`: No tenant guard

### Required Fix

**For each service's `app.module.ts`, add global guard:**

```typescript
// Example: agents/bonus-engine/src/app.module.ts
import { APP_GUARD } from '@nestjs/core';
import { TenantValidationGuard } from './common/guards/tenant-validation.guard';

@Module({
  providers: [
    // ... existing providers
    {
      provide: APP_GUARD,
      useClass: TenantValidationGuard,
    },
  ],
})
export class AppModule {}
```

**Services requiring this fix:**
- [ ] `agents/auth-service/src/app.module.ts`
- [ ] `agents/gammatrix-core/src/app.module.ts`
- [ ] `agents/bonus-engine/src/app.module.ts`
- [ ] `agents/money-matrix/src/app.module.ts`
- [ ] `agents/white-label-engine/src/app.module.ts`

**For services without the guard, create it:**

```typescript
// agents/bonus-engine/src/common/guards/tenant-validation.guard.ts
import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';

@Injectable()
export class TenantValidationGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user;
    const headerTenantId = request.headers['x-tenant-id'] as string;

    // No header = allow (backwards compatibility)
    if (!headerTenantId) return true;

    // Super admin can access any tenant
    if (user?.tenantId === 'default') return true;

    // Validate tenant match
    if (user?.tenantId !== headerTenantId) {
      throw new ForbiddenException('Access denied: tenant mismatch');
    }

    return true;
  }
}
```

---

## 2. CRITICAL: Money-Matrix Istio Routing

### Problem
Istio Virtual Service only routes `/api/v1/payments/*` to money-matrix, but frontend calls:
- `/api/v1/approval-queue/*`
- `/api/v1/disputes/*`
- `/api/v1/provider-health/*`

### Required Fix

**File:** `infrastructure/istio/virtual-services/microservices-vs.yaml`

```yaml
# Money Matrix Virtual Service - UPDATED
apiVersion: networking.istio.io/v1beta1
kind: VirtualService
metadata:
  name: money-matrix-vs
  namespace: nexusgames-prod
spec:
  hosts:
  - "api.nexusgames.io"
  gateways:
  - nexusgames-gateway
  http:
  - match:
    - uri:
        prefix: "/api/v1/payments"
    - uri:
        prefix: "/api/v1/approval-queue"
    - uri:
        prefix: "/api/v1/approval-rules"
    - uri:
        prefix: "/api/v1/disputes"
    - uri:
        prefix: "/api/v1/provider-health"
    - uri:
        prefix: "/api/v1/transactions"
    - uri:
        prefix: "/api/v1/wallets"
    - uri:
        prefix: "/api/v1/providers"
    route:
    - destination:
        host: money-matrix.nexusgames-prod.svc.cluster.local
        port:
          number: 8005
    timeout: 120s
    retries:
      attempts: 5
      perTryTimeout: 30s
```

---

## 3. HIGH: Bonus-Engine Missing Endpoints

### Problem
Frontend expects endpoints that don't exist in backend.

### Required Endpoints to Add

**File:** `agents/bonus-engine/src/modules/campaign/campaign.controller.ts`

```typescript
// Add bulk status update endpoint
@Patch('bulk-status')
@Roles('admin', 'operator')
async bulkUpdateStatus(
  @Body() dto: { campaignIds: string[]; status: CampaignStatus },
  @Req() req: AuthenticatedRequest,
) {
  const tenantId = this.getTenantId(req);
  return this.campaignService.bulkUpdateStatus(tenantId, dto.campaignIds, dto.status);
}
```

**File:** `agents/bonus-engine/src/modules/loyalty/loyalty.controller.ts`

```typescript
// Add missing CRUD for tiers
@Post('tiers')
@Roles('admin', 'operator')
async createTier(@Body() dto: CreateLoyaltyTierDto, @Req() req: AuthenticatedRequest) {
  const tenantId = this.getTenantId(req);
  return this.loyaltyService.createTier(tenantId, dto);
}

@Patch('tiers/:id')
@Roles('admin', 'operator')
async updateTier(
  @Param('id') id: string,
  @Body() dto: UpdateLoyaltyTierDto,
  @Req() req: AuthenticatedRequest,
) {
  const tenantId = this.getTenantId(req);
  return this.loyaltyService.updateTier(tenantId, id, dto);
}

@Delete('tiers/:id')
@Roles('admin')
async deleteTier(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
  const tenantId = this.getTenantId(req);
  return this.loyaltyService.deleteTier(tenantId, id);
}
```

**File:** `agents/bonus-engine/src/modules/gamification/gamification.controller.ts`

```typescript
// Add leaderboard creation
@Post('leaderboards')
@Roles('admin', 'operator')
async createLeaderboard(@Body() dto: CreateLeaderboardDto, @Req() req: AuthenticatedRequest) {
  const tenantId = this.getTenantId(req);
  return this.gamificationService.createLeaderboard(tenantId, dto);
}
```

---

## 4. HIGH: White-Label-Engine Missing Endpoints

### Problem
Frontend expects tier upgrade, usage stats, and invoice endpoints.

### Required Endpoints to Add

**File:** `agents/white-label-engine/src/modules/tenant/tenant.controller.ts`

```typescript
@Post(':id/upgrade')
@Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN])
async upgradeTier(
  @Param('id') id: string,
  @Body() dto: { tier: TenantTier },
  @Req() req: AuthenticatedRequest,
) {
  return this.tenantService.upgradeTier(id, dto.tier);
}

@Get(':id/usage')
@Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN, DEFAULT_ROLES.TENANT_ADMIN], true)
async getUsage(
  @Param('id') id: string,
  @Query('period') period?: string,
) {
  return this.tenantService.getUsageStats(id, period);
}

@Get(':id/invoices')
@Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN, DEFAULT_ROLES.TENANT_ADMIN], true)
async getInvoices(@Param('id') id: string) {
  return this.tenantService.getInvoices(id);
}
```

---

## 5. MEDIUM: Kong CORS Configuration Deployment

### Problem
Kong CORS plugin missing X-Tenant-ID header (already fixed in repo).

### Deployment Steps

```bash
# Connect to AKS
az aks get-credentials --resource-group nexusgames-staging-rg --name nexusgames-staging-aks

# Option 1: Run the updated configuration script
kubectl create configmap kong-config-script \
  --from-file=configure-kong-routes.sh=infrastructure/k8s/scripts/configure-kong-routes.sh \
  -n gateway --dry-run=client -o yaml | kubectl apply -f -

# Run as job
kubectl apply -f - <<EOF
apiVersion: batch/v1
kind: Job
metadata:
  name: kong-cors-update-$(date +%s)
  namespace: gateway
spec:
  template:
    spec:
      containers:
      - name: kong-config
        image: curlimages/curl:latest
        command: ["/bin/sh", "/scripts/configure-kong-routes.sh"]
        env:
        - name: KONG_ADMIN_URL
          value: "http://kong-admin.gateway:8001"
        - name: NAMESPACE
          value: "applications"
        volumeMounts:
        - name: scripts
          mountPath: /scripts
      restartPolicy: Never
      volumes:
      - name: scripts
        configMap:
          name: kong-config-script
          defaultMode: 0755
  backoffLimit: 3
EOF

# Option 2: Direct API update
kubectl port-forward -n gateway svc/kong-admin 8001:8001 &
CORS_ID=$(curl -s http://localhost:8001/plugins?name=cors | jq -r '.data[0].id')
curl -X PATCH http://localhost:8001/plugins/$CORS_ID \
  -H "Content-Type: application/json" \
  -d '{
    "config": {
      "headers": ["Accept", "Accept-Version", "Content-Length", "Content-MD5",
                  "Content-Type", "Date", "Authorization", "X-Request-ID",
                  "X-Player-Token", "X-Player-ID", "X-Internal-Api-Key",
                  "X-Tenant-ID", "DNT", "Keep-Alive", "User-Agent",
                  "X-Requested-With", "If-Modified-Since", "Cache-Control", "Range"]
    }
  }'

# Apply nginx ingress fix
kubectl apply -f infrastructure/k8s/base/gateway/kong-api-ingress.yaml
```

---

## 6. Verification Checklist

After implementing fixes, verify:

- [ ] All services have TenantValidationGuard applied globally
- [ ] Kong CORS includes X-Tenant-ID header
- [ ] Nginx Ingress uses X-Tenant-ID (uppercase D)
- [ ] Istio routes all money-matrix endpoints
- [ ] Bonus engine bulk-status endpoint works
- [ ] Loyalty tier CRUD endpoints work
- [ ] Gamification leaderboard creation works
- [ ] White-label upgrade/usage/invoices endpoints work

### Test Commands

```bash
# Test CORS headers
curl -X OPTIONS https://api.staging.nexusgames.xyz/tenants \
  -H "Origin: https://admin.staging.nexusgames.xyz" \
  -H "Access-Control-Request-Method: GET" \
  -H "Access-Control-Request-Headers: X-Tenant-ID,Authorization" \
  -v 2>&1 | grep -i "access-control-allow-headers"

# Test tenant isolation (should fail with 403)
curl -X GET https://api.staging.nexusgames.xyz/api/v1/players \
  -H "Authorization: Bearer <tenant-a-token>" \
  -H "X-Tenant-ID: tenant-b-id"

# Test money-matrix routing
curl https://api.staging.nexusgames.xyz/api/v1/approval-queue \
  -H "Authorization: Bearer <token>"
```

---

## Summary of Changes

| File | Change | Priority |
|------|--------|----------|
| `*/app.module.ts` (all services) | Add global TenantValidationGuard | CRITICAL |
| `infrastructure/istio/virtual-services/microservices-vs.yaml` | Add money-matrix routes | CRITICAL |
| `bonus-engine/campaign.controller.ts` | Add bulk-status endpoint | HIGH |
| `bonus-engine/loyalty.controller.ts` | Add tier CRUD endpoints | HIGH |
| `bonus-engine/gamification.controller.ts` | Add leaderboard creation | HIGH |
| `white-label-engine/tenant.controller.ts` | Add upgrade/usage/invoices | HIGH |
| Kong configuration | Deploy CORS fix | MEDIUM |

---

## Contact

For questions about frontend integration, check:
- `nexus-admin-portal/src/services/apiClient.ts`
- `nexus-admin-portal/src/services/bonusEngineClient.ts`
- `nexus-admin-portal/src/hooks/use*.ts`
