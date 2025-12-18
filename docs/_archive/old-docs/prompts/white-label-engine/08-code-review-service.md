# Code Review Prompt - White-Label-Engine Services

## Purpose
Review NestJS services for correctness, security, and best practices.

## Prompt Template

```
Review this NestJS service from white-label-engine:

File: agents/white-label-engine/src/modules/[module]/[service].ts

Evaluate against these criteria:

1. **Correctness**
   - Business logic errors
   - TypeORM query correctness (relations, eager loading)
   - Proper tenant_id filtering for multi-tenancy
   - Transaction handling for multi-step operations

2. **Security**
   - Input validation (class-validator DTOs)
   - SQL injection (parameterized queries only)
   - Secrets handling (bcrypt for API keys/passwords)
   - Authorization checks (tenant ownership, roles)
   - Rate limiting implementation

3. **Error Handling**
   - Proper NestJS exceptions (NotFoundException, BadRequestException)
   - Database constraint violations caught
   - External service failures handled (circuit breaker)
   - Meaningful error messages

4. **Performance**
   - N+1 query problems
   - Missing database indexes (tenant_id, slug, subdomain)
   - Unnecessary eager loading
   - Pagination for list endpoints

5. **Maintainability**
   - Single responsibility principle
   - Dependency injection used correctly
   - Code duplication
   - Clear method naming

For each issue:
- Severity: Critical/High/Medium/Low
- Line number
- Problem description
- Suggested fix with code
```

## Target Services
- `tenant.service.ts` - Core tenant CRUD
- `api-key.service.ts` - API key management
- `billing.service.ts` - Subscription billing
- `provisioning.service.ts` - Tenant provisioning
- `onboarding.service.ts` - Self-service onboarding

## Output Format
```
| Severity | Line | Issue | Fix |
|----------|------|-------|-----|
| High | 45 | Missing tenant_id filter | Add .where({ tenantId }) |
```
