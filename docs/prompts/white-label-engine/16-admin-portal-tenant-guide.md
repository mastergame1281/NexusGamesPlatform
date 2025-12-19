# Prompt 08: Admin Portal Tenant Management Guide

## Context
The Admin Portal (`nexus-admin-portal`) provides a UI for managing tenants. This guide covers how to use the TenantsPage to create and configure tenants.

## Admin Portal Architecture

```
nexus-admin-portal/
├── src/
│   ├── pages/TenantsPage.tsx        # Main tenant management UI
│   ├── components/tenants/
│   │   ├── TenantConfigEditor.tsx   # Feature flags & limits
│   │   ├── TenantBrandingForm.tsx   # Branding/theme editor
│   │   └── TenantUsageStats.tsx     # Usage analytics
│   ├── hooks/
│   │   ├── useTenants.ts            # Tenant CRUD hooks
│   │   └── useWhiteLabel.ts         # WLE API hooks
│   └── services/
│       └── apiClient.ts             # API client with WLE endpoints
```

## Step-by-Step: Create Tenant via Admin Portal

### 1. Navigate to Tenants Page
- URL: `https://admin.staging.nexusgames.xyz/tenants`
- Required Role: `SUPER_ADMIN` or `ADMIN`

### 2. Click "Create Tenant" Button
Opens dialog with fields:
- **Name** (required): Display name (e.g., "Casino Royale")
- **Slug** (required): URL-friendly identifier (e.g., "casino-royale")
- **Subdomain** (required): Subdomain prefix (e.g., "casinoroyale")
- **Owner Email** (required): Primary contact email
- **Owner Name** (required): Owner's full name
- **Tier**: FREE | STARTER | PROFESSIONAL | ENTERPRISE

### 3. Configure Tenant (After Creation)

Click on tenant row to open detail view with tabs:

#### Tab 1: Configuration
```
TenantConfigEditor component fields:
- Tier selection dropdown
- Feature Flags toggles:
  ☑ Casino
  ☑ Live Dealer
  ☐ Sportsbook
  ☑ Bonus Engine
  ☑ Loyalty Program
  ☑ KYC Required
  ☑ Multi-Currency
  ☐ Affiliates

- Resource Limits:
  Max Players: [50000]
  Max API Calls/Day: [1000000]
  Max Storage (MB): [5000]
  Max Custom Domains: [3]
  Max Admin Users: [10]
```

#### Tab 2: Branding
```
TenantBrandingForm component fields:
- Logo Upload (drag & drop)
- Primary Color: [#D4AF37] (color picker)
- Secondary Color: [#1A1A2E]
- Accent Color: [#E6BE8A]
- Font Family: [Playfair Display]
- Custom CSS: (code editor)
```

#### Tab 3: Currencies
```
- Default Currency: EUR
- Supported Currencies: [EUR, USD, GBP, BTC] (multi-select)
- Display Format settings
```

#### Tab 4: Usage Statistics
```
TenantUsageStats displays:
- Active Players: 12,456
- API Calls (24h): 234,567
- Storage Used: 1.2 GB
- Admin Users: 5
```

### 4. Activate Tenant
- Click "Activate" button in tenant detail header
- Status changes from PENDING → ACTIVE
- Tenant becomes accessible at subdomain

## API Endpoints Used by Admin Portal

```typescript
// In apiClient.ts - White Label Engine endpoints

// List tenants
GET /whitelabel/api/v1/admin/tenants?status=ACTIVE&search=casino

// Create tenant
POST /whitelabel/api/v1/admin/tenants
Body: CreateTenantDto

// Get tenant detail
GET /whitelabel/api/v1/admin/tenants/:id

// Update tenant
PUT /whitelabel/api/v1/admin/tenants/:id
Body: UpdateTenantDto

// Activate/Suspend
POST /whitelabel/api/v1/admin/tenants/:id/activate
POST /whitelabel/api/v1/admin/tenants/:id/suspend

// Configuration
GET /whitelabel/api/v1/tenants/:id/config
PUT /whitelabel/api/v1/tenants/:id/config

// Branding
GET /whitelabel/api/v1/tenants/:id/branding
PUT /whitelabel/api/v1/tenants/:id/branding
POST /whitelabel/api/v1/tenants/:id/branding/logo (multipart)

// API Keys
GET /whitelabel/api/v1/api-keys?tenantId=xxx
POST /whitelabel/api/v1/api-keys
DELETE /whitelabel/api/v1/api-keys/:id
```

## React Query Hooks Pattern

```typescript
// In useTenants.ts
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

// Query keys factory
const tenantKeys = {
  all: ['tenants'] as const,
  lists: () => [...tenantKeys.all, 'list'] as const,
  list: (filters: TenantFilters) => [...tenantKeys.lists(), filters] as const,
  details: () => [...tenantKeys.all, 'detail'] as const,
  detail: (id: string) => [...tenantKeys.details(), id] as const,
  config: (id: string) => [...tenantKeys.all, 'config', id] as const,
  branding: (id: string) => [...tenantKeys.all, 'branding', id] as const,
};

// List tenants hook
export function useTenants(filters?: TenantFilters) {
  return useQuery({
    queryKey: tenantKeys.list(filters),
    queryFn: () => apiClient.getTenants(filters),
  });
}

// Create tenant mutation
export function useCreateTenant() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateTenantDto) => apiClient.createTenant(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: tenantKeys.lists() });
    },
  });
}

// Update tenant config mutation
export function useUpdateTenantConfig() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ tenantId, config }: { tenantId: string; config: TenantConfig }) =>
      apiClient.updateTenantConfig(tenantId, config),
    onSuccess: (_, { tenantId }) => {
      queryClient.invalidateQueries({ queryKey: tenantKeys.config(tenantId) });
    },
  });
}
```

## Example: Full Tenant Setup Flow via UI

### Scenario: Create "CasinoRoyale" Tenant

1. **Login** as Super Admin at `https://admin.staging.nexusgames.xyz`

2. **Navigate** to Tenants page (sidebar menu)

3. **Click** "Create Tenant" button

4. **Fill** dialog:
   - Name: `Casino Royale`
   - Slug: `casino-royale`
   - Subdomain: `casinoroyale`
   - Owner Email: `admin@casinoroyale.com`
   - Owner Name: `CR Admin`
   - Tier: `PROFESSIONAL`

5. **Submit** - Tenant created in PENDING status

6. **Click** on new tenant row to open detail view

7. **Configure** features (Configuration tab):
   - Enable: Casino, Live Dealer, Bonus Engine, Loyalty, KYC
   - Disable: Sportsbook, Virtual Sports
   - Set limits: 50k players, 1M API calls

8. **Set branding** (Branding tab):
   - Upload logo
   - Set colors: Gold (#D4AF37) primary
   - Font: Playfair Display

9. **Configure currencies** (Currencies tab):
   - Default: EUR
   - Enable: EUR, USD, GBP, BTC

10. **Activate** tenant (click "Activate" button)

11. **Verify** at `https://casinoroyale.staging.nexusgames.xyz`

## Troubleshooting

| Issue | Cause | Solution |
|-------|-------|----------|
| Tenant not accessible | Not activated | Click Activate button |
| 404 on subdomain | DNS not configured | Add DNS record for subdomain |
| Branding not showing | Cache | Clear browser cache, check CDN |
| API key not working | Wrong tenant context | Verify X-Tenant-ID header |
| Config changes not saved | Validation error | Check browser console for errors |

## Admin Portal TypeScript Types

```typescript
// In types/index.ts
export type TenantStatus = 'ACTIVE' | 'SUSPENDED' | 'PENDING' | 'TRIAL';
export type TenantTier = 'FREE' | 'STARTER' | 'PROFESSIONAL' | 'ENTERPRISE';

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  subdomain: string;
  status: TenantStatus;
  tier: TenantTier;
  ownerEmail: string;
  ownerName: string;
  isActive: boolean;
  resourceLimits?: ResourceLimits;
  createdAt: string;
  updatedAt: string;
}

export interface TenantConfig {
  id: string;
  tenantId: string;
  featureFlags: Record<string, boolean>;
  currencies: CurrencyConfig;
  jurisdictions: JurisdictionConfig;
  pricing: PricingConfig;
  // ... other config sections
}

export interface TenantBranding {
  brandName: string;
  tagline?: string;
  logoUrl?: string;
  colors: ColorConfig;
  typography: TypographyConfig;
  customCss?: string;
}
```
