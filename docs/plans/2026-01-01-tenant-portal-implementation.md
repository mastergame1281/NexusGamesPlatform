# Tenant Portal Identification System Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Fix tenant management issues (404 on domains, payment providers) and implement per-tenant portal identification system.

**Architecture:** Per-tenant deployments on Azure Container Apps with TENANT_ID env var. Frontend sends X-Tenant-ID header for public endpoints, JWT for authenticated requests. Backend already multi-tenant ready.

**Tech Stack:** React (Vite), NestJS, TypeScript, Azure Container Apps

---

## Task 1: Fix Domain Endpoint 404 Error

**Files:**
- Modify: `G:\nexdev\NexusGamesFrontend\nexus-admin-portal\src\services\apiClient.ts:1846-1915`
- Modify: `G:\nexdev\NexusGamesFrontend\nexus-admin-portal\src\hooks\useWhiteLabel.ts:187`

**Step 1: Update domain endpoint paths in apiClient.ts**

Replace all `/admin/tenants/${tenantId}/domains` with `/tenants/${tenantId}/domains`:

```typescript
// Line 1851: getTenantDomains
const { data } = await this.client.get(`/whitelabel/api/v1/tenants/${tenantId}/domains`);

// Line 1860: addTenantDomain
const { data } = await this.client.post(`/whitelabel/api/v1/tenants/${tenantId}/domains`, domainData);

// Line 1869: getTenantDomain
const { data } = await this.client.get(`/whitelabel/api/v1/tenants/${tenantId}/domains/${domainId}`);

// Line 1878: verifyTenantDomain
const { data } = await this.client.post(`/whitelabel/api/v1/tenants/${tenantId}/domains/${domainId}/verify`);

// Line 1887: provisionDomainSsl
const { data } = await this.client.post(`/whitelabel/api/v1/tenants/${tenantId}/domains/${domainId}/ssl`);

// Line 1896: renewDomainSsl
const { data } = await this.client.post(`/whitelabel/api/v1/tenants/${tenantId}/domains/${domainId}/ssl/renew`);

// Line 1905: setDomainPrimary
const { data } = await this.client.post(`/whitelabel/api/v1/tenants/${tenantId}/domains/${domainId}/primary`);

// Line 1914: deleteTenantDomain
await this.client.delete(`/whitelabel/api/v1/tenants/${tenantId}/domains/${domainId}`);
```

**Step 2: Update JSDoc comments**

Update the JSDoc comments to reflect correct paths:
```typescript
/**
 * Get tenant domains
 * GET /whitelabel/api/v1/tenants/:id/domains -> white-label-engine
 */
```

**Step 3: Update useWhiteLabel.ts comment**

```typescript
// Line 187-188: Update comment
/**
 * Get tenant domains
 * GET /whitelabel/api/v1/tenants/:id/domains
 */
```

**Step 4: Test the fix**

Run in browser: Navigate to Admin Portal → Tenants → Select tenant → Domains tab
Expected: Domains load without 404 error

**Step 5: Commit**

```bash
cd G:/nexdev/NexusGamesFrontend/nexus-admin-portal
git add src/services/apiClient.ts src/hooks/useWhiteLabel.ts
git commit -m "fix: correct domain endpoint paths from /admin/tenants to /tenants"
```

---

## Task 2: Wire Up TenantDetailPage Payment Providers Tab

**Files:**
- Modify: `G:\nexdev\NexusGamesFrontend\nexus-admin-portal\src\pages\TenantDetailPage.tsx:210`

**Step 1: Import payment provider hooks**

Add imports at top of file:
```typescript
import { useTenantProviders, useGlobalProviders } from '../hooks/useTenantProviders';
```

**Step 2: Add query for tenant providers**

Inside the component, add:
```typescript
const { data: tenantProviders = [], isLoading: loadingProviders } = useTenantProviders();
const { data: globalProviders = [] } = useGlobalProviders();
```

**Step 3: Replace placeholder with provider list**

Replace line 210 content with actual provider display:
```typescript
<TabPanel value={tabValue} index={1}>
  {loadingProviders ? (
    <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
      <CircularProgress />
    </Box>
  ) : tenantProviders.length > 0 ? (
    <TableContainer>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Provider</TableCell>
            <TableCell>Status</TableCell>
            <TableCell>Default</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {tenantProviders.map((provider) => (
            <TableRow key={provider.id}>
              <TableCell>{provider.providerName || provider.providerId}</TableCell>
              <TableCell>
                <Chip
                  label={provider.status}
                  size="small"
                  color={provider.status === 'ACTIVE' ? 'success' : 'default'}
                />
              </TableCell>
              <TableCell>{provider.isDefault ? 'Yes' : '-'}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  ) : (
    <Alert severity="info">
      No payment providers configured.
      <Button href="/payment-providers" size="small">Configure Providers</Button>
    </Alert>
  )}
</TabPanel>
```

**Step 4: Test the integration**

Navigate to Admin Portal → Tenants → Select tenant → Payment Providers tab
Expected: Shows configured providers or link to configure

**Step 5: Commit**

```bash
git add src/pages/TenantDetailPage.tsx
git commit -m "feat: wire up payment providers tab in tenant detail page"
```

---

## Task 3: Simplify Player Portal Tenant Utility

**Files:**
- Modify: `G:\nexdev\NexusGamesFrontend\nexus-player-portal\src\lib\tenant.ts`

**Step 1: Backup current implementation**

Note: Current implementation is hardcoded to MMMBet tenant.

**Step 2: Rewrite tenant.ts for env var approach**

```typescript
/**
 * Tenant Configuration
 *
 * Each portal deployment has VITE_TENANT_ID environment variable
 * set at build/deploy time via Azure Container Apps.
 */

export interface TenantInfo {
  tenantId: string;
  source: 'env';
}

/**
 * Get tenant ID from environment variable
 * @throws Error if VITE_TENANT_ID is not set
 */
export function getTenantId(): string {
  const tenantId = import.meta.env.VITE_TENANT_ID;

  if (!tenantId) {
    // Fallback for development - use default tenant
    if (import.meta.env.DEV) {
      console.warn('[Tenant] VITE_TENANT_ID not set, using default tenant for development');
      return '39ff4432-4000-4ea5-9d5e-8bc6076b40ff'; // MMMBet default
    }
    throw new Error('VITE_TENANT_ID environment variable is required');
  }

  return tenantId;
}

/**
 * Get tenant info object
 */
export async function detectTenant(): Promise<TenantInfo> {
  return {
    tenantId: getTenantId(),
    source: 'env',
  };
}

/**
 * Check if running in development mode without tenant
 */
export function isDevelopmentMode(): boolean {
  return import.meta.env.DEV && !import.meta.env.VITE_TENANT_ID;
}
```

**Step 3: Add environment variable to .env.example**

Create or update `.env.example`:
```env
# Tenant Configuration
VITE_TENANT_ID=39ff4432-4000-4ea5-9d5e-8bc6076b40ff
VITE_API_URL=https://api.staging.nexusgames.xyz
```

**Step 4: Test locally**

```bash
cd G:/nexdev/NexusGamesFrontend/nexus-player-portal
VITE_TENANT_ID=39ff4432-4000-4ea5-9d5e-8bc6076b40ff npm run dev
```

**Step 5: Commit**

```bash
git add src/lib/tenant.ts .env.example
git commit -m "refactor: simplify tenant detection to use VITE_TENANT_ID env var"
```

---

## Task 4: Add X-Tenant-ID Header to Player Portal API Client

**Files:**
- Modify: `G:\nexdev\NexusGamesFrontend\nexus-player-portal\src\lib\api.ts` (or equivalent)

**Step 1: Find API client file**

```bash
ls G:/nexdev/NexusGamesFrontend/nexus-player-portal/src/lib/
ls G:/nexdev/NexusGamesFrontend/nexus-player-portal/src/services/
```

**Step 2: Add X-Tenant-ID header interceptor**

```typescript
import { getTenantId } from './tenant';

// Add to axios instance creation or interceptor
apiClient.interceptors.request.use((config) => {
  // Always add tenant header
  const tenantId = getTenantId();
  if (tenantId) {
    config.headers['X-Tenant-ID'] = tenantId;
  }

  // JWT token for authenticated requests
  const token = localStorage.getItem('accessToken');
  if (token) {
    config.headers['Authorization'] = `Bearer ${token}`;
  }

  return config;
});
```

**Step 3: Test API calls include header**

Open browser dev tools → Network tab → Make API call → Check request headers
Expected: `X-Tenant-ID: 39ff4432-4000-4ea5-9d5e-8bc6076b40ff`

**Step 4: Commit**

```bash
git add src/lib/api.ts
git commit -m "feat: add X-Tenant-ID header to all API requests"
```

---

## Task 5: Simplify Affiliate Portal Tenant Utility

**Files:**
- Modify: `G:\nexdev\NexusGamesFrontend\nexus-affiliator-portal\src\utils\tenant.ts`

**Step 1: Simplify to env var approach**

Replace complex detection logic with:

```typescript
/**
 * Tenant Configuration
 *
 * Each portal deployment has VITE_TENANT_ID environment variable
 * set at build/deploy time via Azure Container Apps.
 */

export interface TenantInfo {
  tenantId: string;
  slug: string;
  name?: string;
  source: 'env' | 'default';
}

// Development fallback
const DEFAULT_TENANT: TenantInfo = {
  tenantId: '39ff4432-4000-4ea5-9d5e-8bc6076b40ff',
  slug: 'mmmbet',
  name: 'MMMBet',
  source: 'default',
};

/**
 * Get tenant ID from environment variable
 */
export function getTenantId(): string {
  const tenantId = import.meta.env.VITE_TENANT_ID;

  if (!tenantId) {
    if (import.meta.env.DEV) {
      console.warn('[Tenant] VITE_TENANT_ID not set, using default tenant');
      return DEFAULT_TENANT.tenantId;
    }
    throw new Error('VITE_TENANT_ID environment variable is required');
  }

  return tenantId;
}

/**
 * Get tenant info - simplified for env var approach
 */
export async function detectTenant(): Promise<TenantInfo> {
  const tenantId = import.meta.env.VITE_TENANT_ID;

  if (!tenantId && import.meta.env.DEV) {
    return DEFAULT_TENANT;
  }

  return {
    tenantId: tenantId || DEFAULT_TENANT.tenantId,
    slug: import.meta.env.VITE_TENANT_SLUG || 'unknown',
    name: import.meta.env.VITE_TENANT_NAME,
    source: tenantId ? 'env' : 'default',
  };
}

/**
 * Get effective tenant ID (sync version)
 */
export function getEffectiveTenant(): string {
  return getTenantId();
}

// Keep for backwards compatibility
export function validateTenantAccess(
  userTenantId: string | null | undefined,
  detectedTenant: string | null
): boolean {
  if (!detectedTenant) return true;
  if (!userTenantId) return false;
  return userTenantId === detectedTenant;
}

export default {
  getTenantId,
  getEffectiveTenant,
  detectTenant,
  validateTenantAccess,
};
```

**Step 2: Update .env.example**

```env
# Tenant Configuration
VITE_TENANT_ID=39ff4432-4000-4ea5-9d5e-8bc6076b40ff
VITE_TENANT_SLUG=mmmbet
VITE_TENANT_NAME=MMMBet
VITE_API_URL=https://api.staging.nexusgames.xyz
```

**Step 3: Add X-Tenant-ID header to API client**

Find and update API client to include header (similar to Task 4).

**Step 4: Test locally**

```bash
cd G:/nexdev/NexusGamesFrontend/nexus-affiliator-portal
VITE_TENANT_ID=39ff4432-4000-4ea5-9d5e-8bc6076b40ff npm run dev
```

**Step 5: Commit**

```bash
git add src/utils/tenant.ts .env.example
git commit -m "refactor: simplify tenant detection to use VITE_TENANT_ID env var"
```

---

## Task 6: Verify Backend Accepts X-Tenant-ID Header

**Files:**
- Read: `G:\nexdev\NexusGamesPlatform\agents\white-label-engine\src\middleware\tenant-resolver.middleware.ts`

**Step 1: Check current middleware implementation**

Verify the TenantResolverMiddleware accepts X-Tenant-ID header:

```typescript
// Expected implementation
@Injectable()
export class TenantResolverMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    // Priority 1: JWT token
    const jwtTenantId = (req as any).user?.tenantId;

    // Priority 2: X-Tenant-ID header
    const headerTenantId = req.headers['x-tenant-id'] as string;

    (req as any).tenantId = jwtTenantId || headerTenantId || null;

    next();
  }
}
```

**Step 2: If header support missing, add it**

Update middleware to accept header for unauthenticated requests.

**Step 3: Test with curl**

```bash
curl -H "X-Tenant-ID: 39ff4432-4000-4ea5-9d5e-8bc6076b40ff" \
  https://api.staging.nexusgames.xyz/whitelabel/api/v1/tenants/39ff4432-4000-4ea5-9d5e-8bc6076b40ff/public
```

Expected: Returns tenant branding/config

**Step 4: Commit if changes needed**

```bash
git add agents/white-label-engine/src/middleware/
git commit -m "feat: accept X-Tenant-ID header for public endpoints"
```

---

## Task 7: Update TenantDetailPage Remaining Tabs

**Files:**
- Modify: `G:\nexdev\NexusGamesFrontend\nexus-admin-portal\src\pages\TenantDetailPage.tsx`

**Step 1: Wire up Branding tab**

Use existing `useTenantBranding` hook:
```typescript
const { data: branding, isLoading: loadingBranding } = useTenantBranding(tenantId);
```

**Step 2: Wire up Configuration tab**

Use existing `useTenantConfig` hook:
```typescript
const { data: config, isLoading: loadingConfig } = useTenantConfig(tenantId);
```

**Step 3: Wire up Webhooks tab**

Use existing `useTenantWebhooks` hook:
```typescript
const { data: webhooks, isLoading: loadingWebhooks } = useTenantWebhooks(tenantId);
```

**Step 4: Wire up Usage tab**

Use existing `useTenantUsage` hook:
```typescript
const { data: usage, isLoading: loadingUsage } = useTenantUsage(tenantId);
```

**Step 5: Test each tab**

Navigate through each tab and verify data loads.

**Step 6: Commit**

```bash
git add src/pages/TenantDetailPage.tsx
git commit -m "feat: wire up remaining tenant detail tabs (branding, config, webhooks, usage)"
```

---

## Summary

| Task | Description | Priority |
|------|-------------|----------|
| 1 | Fix domain endpoint 404 | Critical |
| 2 | Wire up payment providers tab | High |
| 3 | Simplify player portal tenant.ts | Medium |
| 4 | Add X-Tenant-ID header to player portal | Medium |
| 5 | Simplify affiliate portal tenant.ts | Medium |
| 6 | Verify backend accepts header | Medium |
| 7 | Wire up remaining tenant detail tabs | Low |

**Estimated Total Time:** 4-6 hours

**Testing Checklist:**
- [ ] Domain management works (no 404)
- [ ] Payment providers display in tenant detail
- [ ] Player portal loads with VITE_TENANT_ID
- [ ] Affiliate portal loads with VITE_TENANT_ID
- [ ] X-Tenant-ID header sent on API requests
- [ ] Branding, config, webhooks tabs work
