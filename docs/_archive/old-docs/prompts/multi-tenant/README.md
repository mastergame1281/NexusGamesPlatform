# Multi-Tenant Isolation Prompts

This directory contains comprehensive prompts for implementing full multi-tenant isolation across the NexusGames platform.

## Overview

The NexusGames platform is a multi-tenant SaaS gaming platform where:
- **Tenants** are separate gaming operations (e.g., "sports-bet-365", "casino-royale")
- **Super Admins** manage all tenants from the main admin portal
- **Tenant Admins** manage only their assigned tenant
- **Players** belong to a single tenant
- **Affiliates** operate within a specific tenant (after implementing these prompts)

## Prompts

### [18. Tenant Isolation Architecture](./18-tenant-isolation-architecture.md)
Foundation document covering:
- Tenant resolution flow (subdomain, custom domain, headers)
- Database isolation strategies (row-level vs RLS vs schema-per-tenant)
- JWT token structure with tenantId
- Base service patterns for tenant filtering

### [19. Partner-Matrix Tenant Isolation](./19-partner-matrix-tenant-isolation.md)
Adds tenant isolation to the affiliate system:
- Add `tenantId` to Affiliate, Commission, CommissionDeal entities
- Affiliate registration scoped to tenant
- Commission calculations within tenant boundaries
- Unique affiliate codes per tenant (not global)

**Current State:** No tenant isolation - affiliates are global
**Target State:** Full tenant-scoped affiliate management

### [20. Payment Provider Tenant Isolation](./20-payment-provider-tenant-isolation.md)
Implements tenant-specific payment provider configuration:
- New `TenantPaymentProvider` entity for per-tenant config
- Tenant-specific credentials (encrypted)
- Tenant-specific fees and limits
- Provider enablement per tenant

**Current State:** Global payment providers shared by all tenants
**Target State:** Each tenant configures their own providers

### [21. Bonus Engine Tenant Isolation](./21-bonus-engine-tenant-isolation.md)
Enhances existing tenant isolation in bonus-engine:
- Strict tenantId enforcement in all service methods
- Cross-tenant bonus claim prevention
- GraphQL resolver tenant context
- Kafka event handlers with tenant validation

**Current State:** Entities have tenantId but enforcement may be inconsistent
**Target State:** Complete tenant isolation with security logging

### [22. Frontend Portal Tenant Isolation](./22-frontend-portal-tenant-isolation.md)
Covers all frontend portals:
- **Admin Portal**: Super admin tenant selector, enhanced useTenantContext
- **Affiliate Portal**: Tenant detection, login validation
- **Player Portal**: Custom domain detection, theme application

**Current State:** Admin portal has tenant context, others may not
**Target State:** All portals enforce tenant boundaries

### [23. Multi-Tenant Pre-Production Testing](./23-multi-tenant-pre-production-testing.md)
Comprehensive testing prompt for production readiness:
- **Category 1**: Centralized admin authentication tests
- **Category 2**: Service-level tenant isolation (player, wallet, bonus, transaction)
- **Category 3**: Frontend tenant context verification
- **Category 4**: Security regression tests (fixes for previous critical issues)
- **Category 5**: Data integrity tests (immutability, orphan prevention)
- **Category 6**: End-to-end integration tests

**Purpose:** Validate all multi-tenant isolation before production deployment
**Pass Criteria:** 100% CRITICAL/HIGH tests must pass for GO decision

## Implementation Order

```
Phase 1: Foundation (Already Done)
├── white-label-engine Tenant entity
├── auth-service User.tenantId
├── gammatrix-core Player.tenantId
└── admin-portal useTenantContext

Phase 2: Backend Isolation
├── 19. Partner-Matrix tenant isolation
├── 20. Payment Provider tenant config
└── 21. Bonus Engine enhancement

Phase 3: Frontend Isolation
└── 22. Frontend portals tenant enforcement

Phase 4: Pre-Production Testing & Validation
└── 23. Multi-Tenant Pre-Production Testing
    ├── Centralized auth verification
    ├── Service-level tenant isolation
    ├── Security regression tests
    ├── Data integrity validation
    └── End-to-end integration tests
```

## Key Patterns

### Service Layer Pattern
```typescript
async findAll(tenantId: string, filters?: Filters): Promise<Entity[]> {
  if (!tenantId) {
    throw new BadRequestException('Tenant ID is required');
  }

  return this.repo.createQueryBuilder('entity')
    .where('entity.tenantId = :tenantId', { tenantId })
    .getMany();
}
```

### Controller Pattern
```typescript
private getTenantId(req: AuthenticatedRequest): string {
  const tenantId = req.user?.tenantId;
  if (!tenantId) {
    throw new BadRequestException('Tenant context required');
  }
  return tenantId;
}
```

### Frontend Pattern
```typescript
const { tenantId, withTenantFilter } = useTenantContext();
const filtersWithTenant = withTenantFilter({ status: 'ACTIVE' });
const data = await apiClient.getEntities(filtersWithTenant);
```

## Security Considerations

1. **JWT Validation**: All services validate tenantId from JWT
2. **Double-Key Lookup**: `findOne(tenantId, id)` prevents ID guessing
3. **Cross-Tenant Logging**: Attempted cross-tenant access is logged
4. **Super Admin Audit**: Super admin actions across tenants are audited
5. **Credential Encryption**: Tenant-specific credentials encrypted at rest

## Reference Documents

- [Centralized Auth Architecture](../CentralizedAuthArchitecture.md)
- [Multi-Tenant Admin Architecture Plan](../MULTI_TENANT_AUTH_ARCHITECTURE_PLAN.md)
- [Codebase Architecture Reference](../CODEBASE_ARCHITECTURE.md)

## Testing Checklist

### Per Service
- [ ] Create entity requires tenantId
- [ ] FindAll filters by tenantId
- [ ] FindOne validates tenantId match
- [ ] Update prevents tenantId modification
- [ ] Delete validates tenantId ownership
- [ ] Cross-tenant access returns 403/404

### Integration
- [ ] Super admin can query any tenant
- [ ] Tenant admin restricted to their tenant
- [ ] Player/Affiliate restricted to their tenant
- [ ] Events carry tenantId
- [ ] Cache keys include tenantId

### Security
- [ ] JWT without tenantId rejected
- [ ] Cross-tenant attempts logged
- [ ] No tenant enumeration via error messages
