# Provisioning Debug Prompt - White-Label-Engine

## Purpose
Debug tenant provisioning failures.

## Prompt Template

```
Debug provisioning failure for tenant:

Tenant ID: [UUID]
Failed step: [CREATE_DATABASE_SCHEMA | CREATE_ADMIN_USER | SETUP_DEFAULT_CONFIG | etc.]
Error: [error message]

Provisioning steps (provisioning.service.ts):
1. CREATE_DATABASE_SCHEMA - Schema creation (if per-tenant)
2. CREATE_ADMIN_USER - Call auth-service to create admin
3. SETUP_DEFAULT_CONFIG - Create TenantConfig with defaults
4. PROVISION_PAYMENT_GATEWAY - Configure payment methods
5. SETUP_GAME_PROVIDERS - Initialize game integrations
6. CONFIGURE_BONUS_ENGINE - Setup bonus templates
7. SETUP_AFFILIATE_PROGRAM - Initialize affiliate system
8. GENERATE_API_KEYS - Create default API keys
9. NOTIFY_SERVICES - Emit tenant.provisioned event

Check:
- Bull queue running? Redis connected?
- External service available? (auth-service, money-matrix, etc.)
- Circuit breaker open due to failures?
- Previous step completed successfully?
```

## Provisioning Status Check
```bash
# Check Bull queue status
curl http://localhost:3000/api/v1/provisioning/{tenantId}/status
```

## Common Failures

| Step | Common Cause | Fix |
|------|--------------|-----|
| CREATE_ADMIN_USER | auth-service unreachable | Check auth-service health |
| PROVISION_PAYMENT_GATEWAY | money-matrix timeout | Check money-matrix connectivity |
| SETUP_GAME_PROVIDERS | gammatrix-core error | Verify game provider config |
| GENERATE_API_KEYS | Duplicate key | Retry with new key |

## Key File
- `agents/white-label-engine/src/modules/provisioning/provisioning.service.ts`
