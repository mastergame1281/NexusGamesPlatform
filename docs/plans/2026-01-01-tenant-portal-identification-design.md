# Tenant Portal Identification System Design

**Date:** 2026-01-01
**Status:** Approved
**Author:** Claude Code

## Overview

Design for tenant identification across Player Portal, Affiliate Portal, and Admin Portal with per-tenant deployments on Azure Container Apps.

## Architecture

### Deployment Model

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    AZURE CONTAINER APPS (Frontend)                       │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  SHARED (Super Admin)                                                    │
│  ┌────────────────────────────────────────────────────────────────────┐ │
│  │ admin-portal                                                       │ │
│  │ • admin.staging.nexusgames.xyz                                     │ │
│  │ • No TENANT_ID (manages all tenants)                               │ │
│  └────────────────────────────────────────────────────────────────────┘ │
│                                                                          │
│  PER-TENANT CONTAINER APPS                                               │
│  ┌──────────────────────────────┐  ┌──────────────────────────────┐    │
│  │ mmmbet-admin-portal          │  │ mmmbet-player-portal         │    │
│  │ TENANT_ID=39ff4432...        │  │ TENANT_ID=39ff4432...        │    │
│  └──────────────────────────────┘  └──────────────────────────────┘    │
│  ┌──────────────────────────────┐                                       │
│  │ mmmbet-affiliate-portal      │                                       │
│  │ TENANT_ID=39ff4432...        │                                       │
│  └──────────────────────────────┘                                       │
│                                                                          │
├─────────────────────────────────────────────────────────────────────────┤
│                    KUBERNETES / AKS (Backend)                            │
├─────────────────────────────────────────────────────────────────────────┤
│  auth-service, white-label-engine, money-matrix, partner-matrix,        │
│  bonus-engine, gammatrix-core, etc.                                     │
│  (Multi-tenant - filters by tenantId from JWT/header)                   │
└─────────────────────────────────────────────────────────────────────────┘
```

### Portal Types

| Portal | Deployment | TENANT_ID | Access |
|--------|------------|-----------|--------|
| Super Admin Portal | Shared | None | Manages all tenants |
| Tenant Admin Portal | Per-tenant | Required | Tenant admin sees only their data |
| Player Portal | Per-tenant | Required | Players for specific tenant |
| Affiliate Portal | Per-tenant | Required | Affiliates for specific tenant |

### API Identification

| Request Type | Identification Method |
|--------------|----------------------|
| Authenticated | JWT token contains `tenantId` claim |
| Public (branding, config, games) | `X-Tenant-ID` HTTP header |

## Implementation

### Frontend Changes

#### 1. Tenant Utility (Simplified)

```typescript
// src/lib/tenant.ts

export function getTenantId(): string {
  const tenantId = import.meta.env.VITE_TENANT_ID || process.env.NEXT_PUBLIC_TENANT_ID;

  if (!tenantId) {
    throw new Error('TENANT_ID environment variable is required');
  }

  return tenantId;
}
```

#### 2. API Client Interceptor

```typescript
// Add X-Tenant-ID header to all requests

apiClient.interceptors.request.use((config) => {
  // Always add tenant header for public endpoints
  config.headers['X-Tenant-ID'] = getTenantId();

  // JWT token added separately for authenticated requests
  const token = getAuthToken();
  if (token) {
    config.headers['Authorization'] = `Bearer ${token}`;
  }

  return config;
});
```

#### 3. Environment Variables

| Portal | Env Var | Example Value |
|--------|---------|---------------|
| Player Portal | `VITE_TENANT_ID` | `39ff4432-4000-4ea5-9d5e-8bc6076b40ff` |
| Affiliate Portal | `VITE_TENANT_ID` | `39ff4432-4000-4ea5-9d5e-8bc6076b40ff` |
| Tenant Admin Portal | `VITE_TENANT_ID` | `39ff4432-4000-4ea5-9d5e-8bc6076b40ff` |
| Super Admin Portal | (none) | Manages all tenants |

### Backend Changes

#### 1. Tenant Resolver Middleware

```typescript
@Injectable()
export class TenantResolverMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    // Priority 1: JWT token (authenticated requests)
    const jwtTenantId = req.user?.tenantId;

    // Priority 2: X-Tenant-ID header (public endpoints)
    const headerTenantId = req.headers['x-tenant-id'] as string;

    // Set resolved tenant on request
    req.tenantId = jwtTenantId || headerTenantId || null;

    next();
  }
}
```

#### 2. Public Endpoints Requiring Tenant Context

| Endpoint | Service | Purpose |
|----------|---------|---------|
| `GET /tenants/:id/public` | white-label-engine | Branding, theme, config |
| `GET /games/public` | gammatrix-core | Game catalog |
| `GET /bonuses/public` | bonus-engine | Available bonuses |
| `POST /auth/register` | auth-service | Player registration |
| `POST /auth/login` | auth-service | Login (returns JWT with tenantId) |

## Immediate Fixes

### Fix 1: 404 on Domain Endpoints

**Problem:** Frontend calls `/whitelabel/api/v1/admin/tenants/:id/domains` but backend has `/whitelabel/api/v1/tenants/:id/domains`.

**Solution:** Update frontend `apiClient.ts` to use correct paths:

| Current (Wrong) | Correct |
|-----------------|---------|
| `/admin/tenants/:id/domains` | `/tenants/:id/domains` |
| `/admin/tenants/:id/domains/:domainId` | `/tenants/:id/domains/:domainId` |
| `/admin/tenants/:id/domains/:domainId/verify` | `/tenants/:id/domains/:domainId/verify` |
| `/admin/tenants/:id/domains/:domainId/ssl` | `/tenants/:id/domains/:domainId/ssl` |
| `/admin/tenants/:id/domains/:domainId/primary` | `/tenants/:id/domains/:domainId/primary` |

**Files to update:**
- `G:\nexdev\NexusGamesFrontend\nexus-admin-portal\src\services\apiClient.ts`
- `G:\nexdev\NexusGamesFrontend\nexus-admin-portal\src\hooks\useWhiteLabel.ts`

### Fix 2: Payment Provider Integration

**Problem:** Admin Portal shows "Payment provider configuration will be loaded from Money Matrix service" placeholder.

**Solution:**

1. **Money Matrix endpoint:** `GET /money/api/v1/tenant-providers?tenantId=xxx`
2. **Admin Portal:** Call this endpoint to display tenant's payment providers
3. **Enable/disable:** Allow admin to toggle providers per tenant

## Implementation Order

| Priority | Task | Effort |
|----------|------|--------|
| 1 | Fix frontend API paths for domains | 1 hour |
| 2 | Add Money Matrix tenant-providers endpoint | 2-3 hours |
| 3 | Update Player Portal tenant.ts | 1 hour |
| 4 | Update Affiliate Portal tenant.ts | 1 hour |
| 5 | Per-tenant Container App deployments | As needed |

## Files Affected

### Frontend (NexusGamesFrontend)

**Admin Portal:**
- `nexus-admin-portal/src/services/apiClient.ts` - Fix domain endpoint paths
- `nexus-admin-portal/src/hooks/useWhiteLabel.ts` - Update comments

**Player Portal:**
- `nexus-player-portal/src/lib/tenant.ts` - Simplify to env var approach
- `nexus-player-portal/src/lib/api.ts` - Add X-Tenant-ID header

**Affiliate Portal:**
- `nexus-affiliator-portal/src/utils/tenant.ts` - Simplify to env var approach
- `nexus-affiliator-portal/src/api/*.ts` - Add X-Tenant-ID header

### Backend (NexusGamesPlatform)

**Money Matrix:**
- `agents/money-matrix/src/modules/tenant-provider/` - Add tenant-providers endpoint

**White Label Engine:**
- Verify `TenantResolverMiddleware` accepts X-Tenant-ID header

## Deployment

### Azure Container Apps Configuration

For each tenant portal deployment:

```yaml
# Example: mmmbet-player-portal
name: mmmbet-player-portal
image: nexusgamesacr.azurecr.io/player-portal:latest
env:
  - name: VITE_TENANT_ID
    value: "39ff4432-4000-4ea5-9d5e-8bc6076b40ff"
  - name: VITE_API_URL
    value: "https://api.nexusgames.xyz"
ingress:
  external: true
  targetPort: 80
  customDomains:
    - name: staging.mmmbet.xyz
      bindingType: SniEnabled
```

## Security Considerations

1. **Tenant Isolation:** Backend validates tenantId in JWT matches requested resources
2. **Header Validation:** X-Tenant-ID header must be a valid UUID of an active tenant
3. **Cross-Tenant Access:** Denied - users can only access their own tenant's data
4. **Super Admin:** Has special permissions to access all tenants (no TENANT_ID restriction)
