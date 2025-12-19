# NexusGames Platform - MCP Prompt Guide (Part 2)

## Continuation from Part 1

---

# 9. Context7 - Best Practices Validation

## 9.1 NestJS Security Best Practices

### Verify Guard Implementation
```
Get the latest NestJS documentation for Guards and verify our implementation:

1. Fetch documentation for:
   - @nestjs/passport JwtStrategy
   - Custom Guards with CanActivate
   - ExecutionContext usage
   - Reflector for metadata

2. Compare with our implementation in:
   - agents/gammatrix-core/src/common/guards/tenant.guard.ts
   - agents/gammatrix-core/src/modules/auth/guards/jwt-auth.guard.ts

3. Verify we follow best practices:
   - Guard order (authentication before authorization)
   - Error handling returns proper HTTP status
   - No sensitive data in error messages
   - Async guards properly awaited
```

### Verify Exception Handling
```
Get NestJS exception handling best practices:

1. Fetch documentation for:
   - Built-in exceptions (UnauthorizedException, ForbiddenException)
   - Exception filters
   - Global exception handling
   - Custom exceptions

2. Verify our implementation:
   - All services have global exception filter
   - Sensitive data not leaked in production errors
   - Stack traces hidden in production
   - Proper HTTP status codes returned
   - Logging includes correlation ID

3. Check for:
   - Unhandled promise rejections
   - Silent error swallowing
   - Generic error messages masking issues
```

### Verify Validation Pipes
```
Get NestJS validation documentation:

1. Fetch documentation for:
   - class-validator decorators
   - ValidationPipe configuration
   - Transform options
   - Whitelist mode

2. Verify all DTOs have proper validation:
   
   Search for DTOs without validation:
   - Find all *Dto.ts files
   - Check each has class-validator decorators
   - Verify email fields use @IsEmail()
   - Verify password fields have strength requirements
   - Verify UUIDs use @IsUUID()

3. Verify ValidationPipe is configured globally:
   - whitelist: true (strip unknown properties)
   - forbidNonWhitelisted: true (reject unknown properties)
   - transform: true (auto-transform types)
```

## 9.2 TypeORM/Prisma Security

### TypeORM Query Safety
```
Get TypeORM security documentation:

1. Fetch documentation for:
   - Query builder parameterization
   - Raw queries safety
   - SQL injection prevention
   - Transaction handling

2. Audit our TypeORM usage:

   Search for unsafe patterns:
   - .query() with string concatenation
   - Raw SQL without parameters
   - Template literals in queries
   
   Verify safe patterns:
   - All queries use parameters (:paramName)
   - Query builder used for complex queries
   - No string interpolation in WHERE clauses

3. Verify transaction handling:
   - Critical operations wrapped in transactions
   - Proper rollback on error
   - Isolation levels appropriate
```

### Prisma Security
```
Get Prisma security best practices:

1. Fetch documentation for:
   - Query parameterization
   - Raw query safety
   - Middleware for logging/auditing
   - Row-level security patterns

2. Audit partner-matrix Prisma usage:
   
   Verify:
   - No $queryRaw with string concatenation
   - $queryRawUnsafe never used in production
   - All queries properly parameterized
   - Sensitive fields excluded from default selects
```

## 9.3 React Security Best Practices

### Frontend Security Patterns
```
Get React security documentation:

1. Fetch documentation for:
   - XSS prevention in React
   - dangerouslySetInnerHTML safety
   - URL sanitization
   - State management security

2. Audit admin portal:
   
   Search for risky patterns:
   - dangerouslySetInnerHTML usage (should be minimal)
   - innerHTML assignments
   - eval() or Function() usage
   - Unsanitized URL handling
   
   Verify:
   - User input is escaped
   - Links use proper protocols
   - External content sanitized
   - Tokens stored securely (httpOnly where possible)

3. Audit API client:
   - Token refresh handled properly
   - 401 responses trigger re-auth
   - Sensitive data not logged
```

---

# 10. Combined Workflows - Full System Validation

## 10.1 Pre-Production Complete Audit

### Full System Security Audit
```
Execute comprehensive pre-production security audit using all MCP tools:

STEP 1: Code Security (GitHub + Filesystem)
=========================================

Using GitHub:
- Search repository for hardcoded secrets
- Search for TODO/FIXME security comments
- Audit recent commits for security-sensitive changes
- Check branch protection rules

Using Filesystem:
- Read all .env.example files for completeness
- Verify no secrets in committed files
- Check configuration files for security settings

STEP 2: Database Security (PostgreSQL)
=====================================

Run these queries across all databases:

-- Check for unencrypted password storage
SELECT table_name, column_name 
FROM information_schema.columns 
WHERE column_name LIKE '%password%' 
AND table_schema = 'public';

-- Verify all tables have tenant_id where required
SELECT t.table_name, 
  CASE WHEN c.column_name IS NULL THEN 'MISSING' ELSE 'OK' END as tenant_status
FROM information_schema.tables t
LEFT JOIN information_schema.columns c 
  ON t.table_name = c.table_name 
  AND c.column_name = 'tenant_id'
WHERE t.table_schema = 'public' 
AND t.table_type = 'BASE TABLE';

-- Check for orphaned data
-- (run cross-tenant validation queries from section 2)

STEP 3: Infrastructure Security (Kubernetes + Azure)
===================================================

Using Kubernetes:
- Run cluster security audit commands
- Verify network policies
- Check secret management
- Validate RBAC configuration

Using Azure:
- Run Azure Security Center assessment
- Check network security groups
- Verify Key Vault configuration
- Review monitoring alerts

STEP 4: Application Testing (Desktop Commander + Playwright)
===========================================================

Using Desktop Commander:
- Run full build for all services
- Execute unit tests with coverage
- Run integration tests
- Execute security scan (npm audit, OWASP)

Using Playwright:
- Run authentication test suite
- Run tenant isolation tests
- Run security injection tests
- Run JWT validation tests

STEP 5: Documentation (Notion)
==============================

Using Notion:
- Verify runbook is complete
- Verify API documentation current
- Verify compliance checklist signed off
- Create pre-production report

GENERATE FINAL REPORT:
=====================
Compile findings into production readiness report:
- Critical issues (must fix)
- High issues (should fix)
- Medium issues (recommended)
- Low issues (nice to have)
- Security sign-off status
- Performance baseline
- Rollback plan verified
```

## 10.2 Service-by-Service Validation

### Auth Service Complete Validation
```
Validate auth-service is production ready:

1. GitHub: Check recent auth-service commits
   - Security-related changes
   - Breaking changes
   - Migration scripts

2. Filesystem: Audit configuration
   - Read src/config/configuration.ts
   - Verify JWT settings (algorithm, expiry)
   - Check password policy configuration
   - Verify rate limiting settings

3. PostgreSQL: Validate database
   - Run schema verification queries
   - Check User table structure
   - Verify indexes exist
   - Check for orphaned sessions

4. Desktop Commander: Test thoroughly
   ```bash
   cd agents/auth-service
   npm run lint
   npm run test:cov
   npm run test:e2e
   npm audit --production
   ```

5. Kubernetes: Check deployment
   - Verify pod health
   - Check resource limits
   - Verify secrets mounted
   - Test inter-service connectivity

6. Playwright: Run auth tests
   - Login flows (all user types)
   - Token refresh
   - Session timeout
   - MFA flows
   - Rate limiting

7. Context7: Verify best practices
   - NestJS authentication patterns
   - Passport.js configuration
   - JWT handling

VALIDATION CHECKLIST:
[ ] All tests pass
[ ] Coverage > 80%
[ ] No critical vulnerabilities
[ ] Rate limiting configured
[ ] MFA functional
[ ] Token expiry correct
[ ] Password policy enforced
[ ] Audit logging enabled
```

### Gammatrix Core Complete Validation
```
Validate gammatrix-core is production ready:

1. GitHub: Code audit
   - Search for tenant bypass vulnerabilities
   - Check auth delegation to auth-service
   - Verify no local password handling

2. Filesystem: Configuration audit
   - Read auth-service client config
   - Verify tenant guard implementation
   - Check JWT strategy
   - Verify circuit breaker settings

3. PostgreSQL: Data integrity
   - Verify Player table (no password column)
   - Check tenant isolation on all tables
   - Validate wallet balances
   - Check for orphaned records

4. Desktop Commander: Testing
   ```bash
   cd agents/gammatrix-core
   npm run lint
   npm run test:cov
   npm run test:e2e
   
   # Test tenant isolation specifically
   npm run test -- --grep "tenant"
   ```

5. Kubernetes: Deployment check
   - Verify auth-service connectivity
   - Check database connectivity
   - Verify health endpoints
   - Test under load

6. Playwright: E2E validation
   - Player CRUD operations
   - Wallet operations
   - Tenant isolation enforcement
   - Admin proxy to auth-service

VALIDATION CHECKLIST:
[ ] Auth delegated to auth-service
[ ] No local password storage
[ ] Tenant isolation verified
[ ] All queries tenant-scoped
[ ] Circuit breaker tested
[ ] Health checks passing
[ ] Performance acceptable
```

### Bonus Engine Complete Validation
```
Validate bonus-engine is production ready:

1. GitHub: Code review
   - Bonus eligibility logic
   - Wagering calculations
   - Tenant isolation

2. Filesystem: Configuration
   - Read bonus entity definitions
   - Verify tenant_id on all entities
   - Check game contribution configs

3. PostgreSQL: Data validation
   - Verify bonus templates
   - Check wagering calculations
   - Validate no cross-tenant bonuses

4. Desktop Commander: Testing
   ```bash
   cd agents/bonus-engine
   npm run lint
   npm run test:cov
   
   # Test bonus calculations
   npm run test -- --grep "wagering"
   npm run test -- --grep "eligibility"
   ```

5. Playwright: E2E tests
   - Bonus creation flow
   - Player bonus claiming
   - Wagering progress tracking
   - Bonus expiry

VALIDATION CHECKLIST:
[ ] Bonus calculations accurate
[ ] Wagering tracking correct
[ ] Eligibility rules enforced
[ ] Tenant isolation verified
[ ] Expiry handling correct
[ ] Game contributions configured
```

### Money Matrix Complete Validation
```
Validate money-matrix is production ready:

1. GitHub: Code review
   - Transaction processing logic
   - Withdrawal approval workflow
   - Idempotency handling
   - Financial calculations

2. Filesystem: Configuration
   - Read payment provider configs
   - Verify approval tier settings
   - Check fraud detection rules

3. PostgreSQL: Financial audit
   ```sql
   -- Verify no pending stuck transactions
   SELECT COUNT(*) FROM transactions 
   WHERE status = 'pending' 
   AND created_at < NOW() - INTERVAL '1 hour';
   
   -- Verify wallet balance integrity
   -- (run balance reconciliation queries)
   
   -- Check for duplicate transactions
   SELECT idempotency_key, COUNT(*) 
   FROM transactions 
   GROUP BY idempotency_key 
   HAVING COUNT(*) > 1;
   ```

4. Desktop Commander: Testing
   ```bash
   cd agents/money-matrix
   npm run lint
   npm run test:cov
   
   # Test financial calculations
   npm run test -- --grep "transaction"
   npm run test -- --grep "withdrawal"
   npm run test -- --grep "idempotency"
   ```

5. Playwright: E2E tests
   - Deposit flow
   - Withdrawal request
   - Withdrawal approval
   - Transaction history

VALIDATION CHECKLIST:
[ ] Idempotency enforced
[ ] Balance calculations correct
[ ] Approval workflow tested
[ ] Fraud detection active
[ ] Tenant isolation verified
[ ] Provider failover tested
[ ] Reconciliation passing
```

### Partner Matrix Complete Validation
```
Validate partner-matrix is production ready:

1. GitHub: Code review
   - Commission calculations
   - Network hierarchy handling
   - Auth delegation

2. Filesystem: Configuration
   - Read Prisma schema
   - Verify no passwordHash
   - Check commission deal configs

3. PostgreSQL: Data validation
   ```sql
   -- Verify commission calculations
   SELECT a.id, a.code, 
     SUM(c.commission_amount) as total_commissions,
     COUNT(c.id) as commission_count
   FROM affiliates a
   LEFT JOIN commissions c ON a.id = c.affiliate_id
   GROUP BY a.id, a.code
   ORDER BY total_commissions DESC
   LIMIT 20;
   
   -- Check network hierarchy integrity
   SELECT a.id, a.code, a.parent_id, p.code as parent_code
   FROM affiliates a
   LEFT JOIN affiliates p ON a.parent_id = p.id
   WHERE a.parent_id IS NOT NULL AND p.id IS NULL;
   ```

4. Desktop Commander: Testing
   ```bash
   cd agents/partner-matrix
   npx prisma validate
   npm run lint
   npm run test
   ```

5. Playwright: E2E tests
   - Affiliate login
   - Dashboard statistics
   - Commission history
   - Network view
   - Payment requests

VALIDATION CHECKLIST:
[ ] Auth via auth-service
[ ] Commission calculations accurate
[ ] Network hierarchy correct
[ ] No orphaned affiliates
[ ] Payment workflow tested
```

## 10.3 Integration Validation

### Cross-Service Integration Tests
```
Validate all services work together correctly:

1. User Lifecycle Test (all tools):

   a. Create player via auth-service
      - POST /auth/register
      - Verify User created in auth-service
      - Verify Player created in gammatrix-core
   
   b. Verify wallet created
      - Check gammatrix-core wallet table
   
   c. Claim bonus
      - POST /bonus/claim
      - Verify player_bonus created
      - Verify wallet credited
   
   d. Make deposit
      - POST /money/deposit
      - Verify transaction created
      - Verify wallet balance updated
   
   e. Place bet (simulated)
      - Verify wagering progress updated
   
   f. Request withdrawal
      - POST /money/withdraw
      - Verify approval workflow triggered
   
   g. Verify affiliate attribution
      - Check commission created

2. Admin Lifecycle Test:

   a. Super admin creates tenant
      - POST /whitelabel/tenants
   
   b. Super admin creates tenant admin
      - POST /auth/admin/create
   
   c. Tenant admin logs in via subdomain
      - Verify tenant context
   
   d. Tenant admin views players
      - Verify only tenant players returned
   
   e. Tenant admin cannot access other tenant
      - Verify 403 response

3. Service Failure Test:

   a. Kill auth-service pod
      - Verify circuit breaker activates
      - Verify graceful degradation
      - Verify recovery on restart
   
   b. Kill database
      - Verify health checks fail
      - Verify pods restart
      - Verify data consistency after recovery
```

### End-to-End Smoke Tests
```
Run complete smoke test suite before production:

Using Playwright, run these critical paths:

TEST 1: Player Registration to First Deposit
============================================
1. Navigate to player portal
2. Complete registration
3. Verify email (if applicable)
4. Login
5. Navigate to deposit
6. Complete deposit
7. Verify balance updated

TEST 2: Admin Login and Player Management
=========================================
1. Navigate to admin portal
2. Login as tenant admin
3. View player list
4. Search for player
5. View player details
6. Edit player status
7. Verify change persisted

TEST 3: Affiliate Dashboard
===========================
1. Navigate to affiliate portal
2. Login
3. View dashboard stats
4. Navigate to commissions
5. Navigate to network
6. Request payment

TEST 4: Super Admin Tenant Management
=====================================
1. Login as super admin
2. Create new tenant
3. Configure tenant
4. Create tenant admin
5. Switch to tenant context
6. Verify scoped view

TEST 5: Financial Operations
============================
1. Login as admin
2. View pending withdrawals
3. Approve withdrawal
4. Verify transaction status
5. View reports

Report any failures immediately with:
- Screenshot
- Network logs
- Console errors
- Steps to reproduce
```

## 10.4 Production Deployment Workflow

### Complete Deployment Checklist
```
Execute production deployment using all MCP tools:

PRE-DEPLOYMENT (T-4 hours)
==========================

1. GitHub:
   - Merge all approved PRs to release branch
   - Create release tag
   - Verify no pending security fixes

2. Notion:
   - Verify deployment plan approved
   - Confirm rollback plan documented
   - Confirm on-call scheduled

3. PostgreSQL:
   - Take database backup
   - Verify backup completed
   - Test backup restore (staging)

4. Azure:
   - Scale up resources if needed
   - Verify monitoring alerts active
   - Confirm Key Vault access

DEPLOYMENT (T-0)
================

5. Kubernetes:
   ```bash
   # Deploy services in order
   kubectl set image deployment/auth-service ...
   kubectl rollout status deployment/auth-service
   
   # Repeat for each service
   # (auth-service → white-label-engine → gammatrix-core → bonus-engine → money-matrix → partner-matrix → casino-engine)
   ```

6. Desktop Commander:
   - Run smoke tests against production
   ```bash
   BASE_URL=https://api.nexusgames.xyz npm run test:smoke
   ```

POST-DEPLOYMENT (T+1 hour)
==========================

7. Playwright:
   - Run critical path tests
   - Verify all portals accessible
   - Test login flows
   - Test financial operations

8. Azure:
   - Monitor error rates
   - Check response times
   - Verify no alerts triggered

9. Notion:
   - Update deployment log
   - Document any issues
   - Confirm successful deployment

ROLLBACK (if needed)
====================

10. Kubernetes:
    ```bash
    kubectl rollout undo deployment/auth-service
    kubectl rollout undo deployment/gammatrix-core
    # ... etc
    ```

11. Notion:
    - Document rollback reason
    - Create incident report
    - Schedule post-mortem
```

---

# 11. Quick Reference Checklists

## 11.1 Daily Operations Checklist

```
Daily MCP commands for operations:

MORNING CHECK:
=============

Kubernetes:
kubectl get pods -n applications
kubectl top pods -n applications
kubectl get events -n applications --since=12h | grep -i warn

PostgreSQL:
SELECT COUNT(*) FROM transactions WHERE status = 'pending' AND created_at < NOW() - INTERVAL '1 hour';
SELECT tenant_id, COUNT(*) FROM players WHERE created_at > NOW() - INTERVAL '1 day' GROUP BY tenant_id;

Azure:
Check Application Insights dashboard
Review overnight alerts
Check error rate trends

EVENING CHECK:
=============

Kubernetes:
kubectl logs -n applications -l app=auth-service --since=8h | grep -i error | tail -50
kubectl describe pods -n applications | grep -A5 "Restart Count"

PostgreSQL:
-- Daily stats
SELECT 
  DATE(created_at) as date,
  COUNT(*) as new_players,
  SUM(CASE WHEN type = 'deposit' THEN amount ELSE 0 END) as deposits,
  SUM(CASE WHEN type = 'withdrawal' THEN amount ELSE 0 END) as withdrawals
FROM transactions
WHERE created_at > NOW() - INTERVAL '1 day'
GROUP BY DATE(created_at);
```

## 11.2 Incident Response Checklist

```
Incident response using MCP tools:

STEP 1: Assess (5 min)
=====================
Kubernetes:
kubectl get pods -n applications
kubectl get events -n applications --sort-by='.lastTimestamp' | tail -20

Azure:
Check Application Insights live metrics
Check alert details

STEP 2: Diagnose (10 min)
========================
Kubernetes:
kubectl logs -n applications -l app=<affected-service> --since=15m | grep -i error
kubectl describe pod <pod-name> -n applications

PostgreSQL:
-- Check for database issues
SELECT * FROM pg_stat_activity WHERE state != 'idle';
SELECT * FROM pg_locks WHERE NOT granted;

Desktop Commander:
curl -v https://api.nexusgames.xyz/health
curl -v https://api.nexusgames.xyz/api/v1/auth/health

STEP 3: Mitigate (varies)
========================
Kubernetes:
# Restart pods
kubectl rollout restart deployment/<service> -n applications

# Rollback
kubectl rollout undo deployment/<service> -n applications

# Scale up
kubectl scale deployment/<service> --replicas=5 -n applications

STEP 4: Document (after resolution)
==================================
Notion:
Create incident report with:
- Timeline
- Impact
- Root cause
- Resolution
- Follow-up actions
```

## 11.3 Security Audit Checklist

```
Weekly security audit using MCP tools:

ACCESS REVIEW:
=============
PostgreSQL:
SELECT usename, rolsuper, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolcanlogin;
SELECT * FROM auth_service.users WHERE type IN ('ADMIN', 'SUPER_ADMIN') AND last_login_at > NOW() - INTERVAL '30 days';

Kubernetes:
kubectl get rolebindings -n applications -o yaml
kubectl get secrets -n applications

Azure:
Review Key Vault access logs
Check Azure AD sign-in logs

VULNERABILITY CHECK:
===================
GitHub:
Search for new security advisories
Check Dependabot alerts
Review recent dependency updates

Desktop Commander:
cd NexusGamesPlatform
for service in agents/*/; do
  cd $service
  npm audit --production
  cd ../..
done

CONFIGURATION CHECK:
===================
Filesystem:
- Verify no new .env files committed
- Check for configuration drift
- Verify secrets not in code

Kubernetes:
kubectl get configmaps -n applications -o yaml | grep -i password
kubectl get pods -n applications -o jsonpath='{.items[*].spec.containers[*].env}'
```

---

# 12. Troubleshooting Guide

## 12.1 Common Issues and MCP Solutions

### Authentication Failures
```
Diagnose authentication issues:

1. Check auth-service logs:
   kubectl logs -n applications -l app=auth-service --since=30m | grep -i "login\|auth\|jwt"

2. Verify JWT secret consistency:
   kubectl get secret jwt-secret -n applications -o jsonpath='{.data.JWT_SECRET}' | base64 -d | md5sum

3. Check token introspection:
   curl -X POST http://auth-service:3000/internal/introspect \
     -H "X-Internal-Api-Key: $KEY" \
     -d '{"token": "<token>"}'

4. Verify database user exists:
   SELECT id, email, status, type, tenant_id FROM auth_service.users WHERE email = '<email>';

5. Check rate limiting:
   kubectl logs -n applications -l app=auth-service | grep -i "rate\|limit\|throttle"
```

### Tenant Isolation Issues
```
Diagnose tenant isolation problems:

1. Verify JWT contains tenantId:
   # Decode JWT payload
   echo "<token>" | cut -d'.' -f2 | base64 -d | jq

2. Check tenant guard is applied:
   kubectl logs -n applications -l app=gammatrix-core | grep -i tenant

3. Run isolation query:
   SELECT DISTINCT tenant_id FROM players WHERE id IN (
     SELECT player_id FROM <related_table>
   );

4. Test API directly:
   curl -H "Authorization: Bearer <tenant-a-token>" \
     https://api.nexusgames.xyz/api/v1/players?tenantId=tenant-b
   # Should return only tenant-a data
```

### Performance Issues
```
Diagnose performance problems:

1. Check resource usage:
   kubectl top pods -n applications
   kubectl top nodes

2. Check database slow queries:
   SELECT query, calls, mean_time, max_time
   FROM pg_stat_statements
   ORDER BY mean_time DESC
   LIMIT 20;

3. Check connection pools:
   SELECT count(*), state FROM pg_stat_activity GROUP BY state;

4. Check Application Insights:
   # Query for slow requests
   requests
   | where duration > 1000
   | summarize count() by name
   | order by count_ desc

5. Run load test:
   k6 run /tmp/load-test.js --env BASE_URL=https://api.nexusgames.xyz
```

---

*Document Version: 2.0*
*Last Updated: Pre-Production Review*
*Services Covered: auth-service, gammatrix-core, bonus-engine, money-matrix, partner-matrix, casino-engine, white-label-engine*
*Frontend Covered: nexus-admin-portal, nexus-affiliate-portal*
