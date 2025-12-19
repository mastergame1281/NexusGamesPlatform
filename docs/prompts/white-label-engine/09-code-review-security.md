# Security Review Prompt - White-Label-Engine

## Purpose
Security-focused code review for white-label-engine.

## Prompt Template

```
Security review for white-label-engine:

Focus areas:
1. **Authentication** (jwt-auth.guard.ts, api-key.guard.ts)
   - Token validation against auth-service
   - API key secret comparison (timing-safe?)
   - Session/token expiration handling

2. **Authorization** (roles.guard.ts, permissions.guard.ts)
   - Tenant isolation (users can't access other tenants)
   - Role checks on sensitive endpoints
   - Permission wildcards correctly handled

3. **Data Validation**
   - All DTOs have validation decorators
   - Enum values properly constrained
   - URL/email format validation
   - Size limits on strings/arrays

4. **Secrets Management**
   - API keys hashed with bcrypt (not plain text)
   - JWT secrets from env, not hardcoded
   - SSL certificates stored securely

5. **Multi-tenancy Isolation**
   - Every query includes tenant_id filter
   - No cross-tenant data leakage
   - Tenant resolver validates tenant ownership

Output format:
| Severity | Location | Vulnerability | OWASP Category | Remediation |
```

## OWASP Top 10 Checklist

| Category | Check |
|----------|-------|
| A01:2021 Broken Access Control | Tenant isolation, RBAC enforcement |
| A02:2021 Cryptographic Failures | bcrypt for secrets, TLS enforcement |
| A03:2021 Injection | Parameterized queries, input validation |
| A04:2021 Insecure Design | Rate limiting, circuit breakers |
| A05:2021 Security Misconfiguration | Default credentials, debug mode |
| A06:2021 Vulnerable Components | Dependency versions |
| A07:2021 Auth Failures | Token expiration, brute force protection |

## Key Security Files
- `src/common/guards/jwt-auth.guard.ts`
- `src/common/guards/roles.guard.ts`
- `src/common/guards/permissions.guard.ts`
- `src/modules/api/guards/api-key.guard.ts`
- `src/middleware/tenant-resolver.middleware.ts`
