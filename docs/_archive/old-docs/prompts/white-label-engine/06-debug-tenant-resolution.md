# Tenant Resolution Debug Prompt - White-Label-Engine

## Purpose
Debug tenant resolution failures in multi-tenant requests.

## Prompt Template

```
Debug tenant resolution failure:

Error: "Tenant not found" or "Tenant inactive"
Request: [method, URL, headers]

TenantResolverMiddleware checks (tenant-resolver.middleware.ts):
1. Custom domain: hostname lookup in tenant_domains table
2. Subdomain: extract from hostname, lookup tenant.subdomain
3. Header X-Tenant-ID: direct tenant lookup by UUID
4. Header X-Tenant-Slug: lookup by tenant.slug

Verify:
- Domain/subdomain exists and status = ACTIVE in tenant_domains?
- Tenant status is ACTIVE (not SUSPENDED, PENDING)?
- X-Tenant-ID is valid UUID format?
- Slug matches exactly (lowercase, hyphens)?

Set req.tenant and req.tenantId for downstream services.
```

## Resolution Priority
1. Custom domain (hostname match)
2. Subdomain (*.nexusgames.xyz)
3. X-Tenant-ID header (UUID)
4. X-Tenant-Slug header (slug string)

## Database Check Queries
```sql
-- Check domain
SELECT * FROM tenant_domains
WHERE domain = 'custom.example.com' AND status = 'ACTIVE';

-- Check subdomain
SELECT * FROM tenants
WHERE subdomain = 'acme' AND status = 'ACTIVE';

-- Check by ID
SELECT * FROM tenants
WHERE id = 'uuid-here' AND status = 'ACTIVE';

-- Check by slug
SELECT * FROM tenants
WHERE slug = 'acme-gaming' AND status = 'ACTIVE';
```

## Key File
- `agents/white-label-engine/src/middleware/tenant-resolver.middleware.ts`
