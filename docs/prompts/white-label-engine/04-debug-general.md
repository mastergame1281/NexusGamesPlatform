# General Debug Prompt - White-Label-Engine

## Purpose
Debug issues in white-label-engine services.

## Prompt Template

```
Debug this issue in white-label-engine:

Error: [paste full error message/stack trace]
File: agents/white-label-engine/src/[path]
Environment: NestJS 10.3, TypeORM 0.3.19, PostgreSQL 16

Context:
- Endpoint/method called: [e.g., POST /api/v1/tenants]
- Input data: [request body/params]
- Expected behavior: [what should happen]
- Actual behavior: [what happens]

Relevant code paths:
- Controller: tenant.controller.ts
- Service: tenant.service.ts
- Entity: tenant.entity.ts
- Guards: jwt-auth.guard.ts, api-key.guard.ts

Check for:
1. TypeORM query issues (relations, where clauses)
2. Validation failures (class-validator decorators)
3. Guard/middleware rejections
4. Missing tenant_id in multi-tenant queries
5. Kafka producer connection issues
```

## Common Error Patterns

### 404 Not Found
- Tenant not found by ID/slug/subdomain
- Check: Query filters, soft delete exclusion

### 401 Unauthorized
- JWT token invalid/expired
- API key format incorrect or revoked
- Check: auth-service connectivity, token format

### 400 Bad Request
- Validation failed (class-validator)
- Check: DTO decorators, required fields

### 500 Internal Server Error
- Database connection failed
- Kafka producer not connected
- Check: Environment variables, service health

## Key Files for Debugging
- `src/modules/tenant/tenant.service.ts`
- `src/common/guards/jwt-auth.guard.ts`
- `src/modules/api/guards/api-key.guard.ts`
- `src/middleware/tenant-resolver.middleware.ts`
