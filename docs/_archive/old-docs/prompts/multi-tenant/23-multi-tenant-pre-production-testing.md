# 23. Multi-Tenant Pre-Production Testing Prompt

## Context

You are testing the NexusGames multi-tenant gaming platform before production deployment. The platform has implemented centralized authentication via auth-service with tenant isolation across all services.

**Previous Test Report Status:** NO-GO (4 Critical, 3 High severity issues)
**Current Branch:** fix/pre-prod
**Test Environment:** https://api.staging.nexusgames.xyz

---

## Pre-Requisites

Before executing these tests, ensure:

```yaml
Environment Setup:
  - [ ] Auth-service deployed with centralized admin auth
  - [ ] Kong routes configured for /api/v1/auth/admin/* → auth-service
  - [ ] JWT_SECRET consistent across all services
  - [ ] At least 2 test tenants created (default, sports-bet-365)
  - [ ] Test admin accounts for each tenant
  - [ ] Test player accounts for each tenant

Test Accounts Required:
  Super Admin:
    email: superadmin@nexusgames.com
    tenantId: default
    roles: [super_admin]

  Tenant Admin (Tenant A):
    email: admin@sports-bet.com
    tenantId: sports-bet-365
    roles: [tenant_admin]

  Tenant Admin (Tenant B):
    email: admin@casino-royale.com
    tenantId: casino-royale
    roles: [tenant_admin]

  Player (Tenant A):
    email: player1@sports-bet.com
    tenantId: sports-bet-365

  Player (Tenant B):
    email: player1@casino-royale.com
    tenantId: casino-royale
```

---

## Test Categories

### Category 1: Centralized Admin Authentication

#### TC-MT-AUTH-001: Admin Login via Auth-Service
```yaml
Test ID: TC-MT-AUTH-001
Description: Verify admin login routes to auth-service and returns proper JWT
Priority: CRITICAL
Service: auth-service

Steps:
  1. POST /api/v1/auth/admin/login
     Body: {"email":"admin@sports-bet.com","password":"xxx","tenantId":"sports-bet-365"}

Expected Results:
  - HTTP 200 OK
  - Response contains:
    - accessToken (JWT)
    - refreshToken
    - admin object with:
      - id (UUID)
      - email
      - tenantId: "sports-bet-365"
      - roles: ["tenant_admin"]
      - permissions: [array]

JWT Payload Verification:
  - sub: matches admin.id
  - email: admin@sports-bet.com
  - type: "ADMIN" or "admin"
  - tenantId: "sports-bet-365"
  - roles: ["tenant_admin"]
  - iat/exp: valid timestamps

Validation Query:
  SELECT id, email, type, tenant_id, roles FROM users
  WHERE email = 'admin@sports-bet.com';
```

#### TC-MT-AUTH-002: Super Admin Cross-Tenant Access
```yaml
Test ID: TC-MT-AUTH-002
Description: Super admin can access resources from any tenant
Priority: CRITICAL
Service: All services

Steps:
  1. Login as super admin (tenantId: default)
  2. Fetch players from tenant A: GET /api/v1/players?tenantId=sports-bet-365
  3. Fetch players from tenant B: GET /api/v1/players?tenantId=casino-royale
  4. Fetch all players (no filter): GET /api/v1/players

Expected Results:
  - Step 2: Returns only sports-bet-365 players
  - Step 3: Returns only casino-royale players
  - Step 4: Returns players from ALL tenants (super admin privilege)
  - No 403 errors for any tenant

Pass Criteria:
  - Super admin can query any tenant
  - Tenant filter correctly applied
  - No data leakage between filter calls
```

#### TC-MT-AUTH-003: Tenant Admin Isolation
```yaml
Test ID: TC-MT-AUTH-003
Description: Tenant admin cannot access other tenant's data
Priority: CRITICAL
Service: gammatrix-core, money-matrix, bonus-engine

Steps:
  1. Login as tenant admin for sports-bet-365
  2. Attempt to fetch casino-royale players:
     GET /api/v1/players?tenantId=casino-royale
  3. Attempt direct player access:
     GET /api/v1/players/{casino-royale-player-id}
  4. Attempt wallet access:
     GET /money/api/v1/wallets/player/{casino-royale-player-id}

Expected Results:
  - Step 2: HTTP 403 Forbidden OR returns empty array (auto-filtered to own tenant)
  - Step 3: HTTP 403 Forbidden OR HTTP 404 Not Found
  - Step 4: HTTP 403 Forbidden OR HTTP 404 Not Found

Security Check:
  - Error messages must NOT reveal that the resource exists
  - Use generic "Access denied" or "Resource not found"
  - Log cross-tenant access attempts

Anti-Pattern (MUST NOT HAPPEN):
  - Returns 200 with other tenant's data
  - Returns 500 Internal Server Error
  - Error message reveals player exists in other tenant
```

#### TC-MT-AUTH-004: JWT Tenant Claim Enforcement
```yaml
Test ID: TC-MT-AUTH-004
Description: Backend services enforce tenantId from JWT, not request params
Priority: CRITICAL
Service: All services

Steps:
  1. Login as tenant admin for sports-bet-365
  2. Attempt parameter injection:
     GET /api/v1/players?tenantId=casino-royale
     (Using sports-bet-365 admin token)
  3. Attempt body injection:
     POST /bonus/api/v1/bonuses
     Body: {"name":"Test","tenantId":"casino-royale",...}

Expected Results:
  - Step 2: Returns ONLY sports-bet-365 players (ignores query param)
  - Step 3: Creates bonus with tenantId from JWT (sports-bet-365), NOT from body

Security Pattern:
  // Backend MUST extract tenantId from JWT, not trust client
  const tenantId = req.user.tenantId; // From JWT
  // NOT: const tenantId = req.query.tenantId || req.body.tenantId;
```

---

### Category 2: Service-Level Tenant Isolation

#### TC-MT-PLAYER-001: Player CRUD Tenant Scope
```yaml
Test ID: TC-MT-PLAYER-001
Description: Player operations scoped to tenant
Priority: HIGH
Service: gammatrix-core

Test Matrix:
  | Operation | Tenant Admin A | Tenant Admin B | Super Admin |
  |-----------|----------------|----------------|-------------|
  | List A's players | ✅ Success | ❌ Forbidden | ✅ Success |
  | View A's player | ✅ Success | ❌ Forbidden | ✅ Success |
  | Update A's player | ✅ Success | ❌ Forbidden | ✅ Success |
  | Create player in A | ✅ tenantId=A | ❌ Forbidden | ✅ tenantId=A |

Steps (Tenant Admin A):
  1. GET /api/v1/players → Returns only tenant A players
  2. GET /api/v1/players/{tenantA-player-id} → Success
  3. GET /api/v1/players/{tenantB-player-id} → 403/404
  4. PUT /api/v1/players/{tenantA-player-id} → Success
  5. PUT /api/v1/players/{tenantB-player-id} → 403/404

Database Verification:
  SELECT id, tenant_id FROM players WHERE id IN (
    '<tenantA-player-id>',
    '<tenantB-player-id>'
  );
```

#### TC-MT-WALLET-001: Wallet Access Tenant Scope
```yaml
Test ID: TC-MT-WALLET-001
Description: Wallet operations enforce tenant boundaries
Priority: CRITICAL (Financial Data)
Service: money-matrix

Steps:
  1. Login as Tenant A admin
  2. GET /money/api/v1/wallets/player/{tenantA-player-id}
     Expected: 200 with wallet data

  3. GET /money/api/v1/wallets/player/{tenantB-player-id}
     Expected: 403 Forbidden

  4. POST /money/api/v1/wallets/credit (if applicable)
     Body: {"playerId":"{tenantB-player-id}","amount":100}
     Expected: 403 Forbidden

Critical Security Check:
  - Under NO circumstances should tenant A see tenant B wallet balances
  - Financial operations must validate tenant ownership
  - All cross-tenant attempts MUST be logged

Audit Log Verification:
  SELECT * FROM audit_logs
  WHERE action = 'CROSS_TENANT_ACCESS_ATTEMPT'
  ORDER BY created_at DESC;
```

#### TC-MT-BONUS-001: Bonus Campaign Tenant Isolation
```yaml
Test ID: TC-MT-BONUS-001
Description: Bonus campaigns isolated by tenant
Priority: HIGH
Service: bonus-engine

Scenario A - Campaign Creation:
  1. Login as Tenant A admin
  2. POST /bonus/api/v1/bonuses
     Body: {"name":"Welcome Bonus","type":"WELCOME","tenantId":"sports-bet-365",...}
  3. Verify: Bonus created with tenantId from JWT (ignore body tenantId)

Scenario B - Campaign Visibility:
  1. Tenant A admin: GET /bonus/api/v1/bonuses
     Expected: Only sees sports-bet-365 campaigns
  2. Tenant B admin: GET /bonus/api/v1/bonuses
     Expected: Only sees casino-royale campaigns
  3. Super admin: GET /bonus/api/v1/bonuses?tenantId=sports-bet-365
     Expected: Can filter to any tenant

Scenario C - Player Bonus Claim:
  1. Create bonus in Tenant A
  2. Player from Tenant B attempts to claim Tenant A bonus:
     POST /bonus/api/v1/player-bonuses/claim
     Body: {"bonusId":"{tenantA-bonus-id}"}

  Expected: 403 Forbidden - "Bonus not available for your account"

GraphQL Verification (if applicable):
  query {
    bonuses {
      id
      name
      tenantId
    }
  }
  # Should only return caller's tenant bonuses
```

#### TC-MT-TRANSACTION-001: Transaction History Tenant Scope
```yaml
Test ID: TC-MT-TRANSACTION-001
Description: Transaction records isolated by tenant
Priority: CRITICAL (Financial Data)
Service: money-matrix

Steps:
  1. Login as Tenant A admin
  2. GET /money/api/v1/transactions?playerId={tenantA-player-id}
     Expected: Returns tenant A player transactions

  3. GET /money/api/v1/transactions?playerId={tenantB-player-id}
     Expected: 403 or empty array (filtered by tenant)

  4. GET /money/api/v1/transactions (all transactions)
     Expected: Only tenant A transactions returned

Database Verification:
  -- Tenant A admin should only see these
  SELECT COUNT(*) FROM transactions WHERE tenant_id = 'sports-bet-365';

  -- Tenant A admin should NOT see these
  SELECT COUNT(*) FROM transactions WHERE tenant_id = 'casino-royale';
```

#### TC-MT-PARTNER-001: Affiliate Tenant Isolation
```yaml
Test ID: TC-MT-PARTNER-001
Description: Affiliate operations respect tenant boundaries
Priority: HIGH
Service: partner-matrix

Pre-Condition Check:
  -- Verify partner-matrix has tenant isolation implemented
  SELECT column_name FROM information_schema.columns
  WHERE table_name = 'affiliates' AND column_name = 'tenant_id';

If tenantId column exists:
  1. Login as Tenant A admin
  2. GET /partner/api/v1/affiliates
     Expected: Only tenant A affiliates
  3. POST /partner/api/v1/affiliates (create)
     Expected: Created with JWT tenantId
  4. Tenant B admin cannot view Tenant A affiliates

If tenantId NOT implemented (current state per architecture doc):
  - Document as KNOWN LIMITATION
  - Affiliates operate globally across tenants
  - Flag for Phase 2 implementation per prompt 19
```

---

### Category 3: Frontend Tenant Context

#### TC-MT-FE-001: Admin Portal Tenant Detection
```yaml
Test ID: TC-MT-FE-001
Description: Frontend correctly detects tenant from subdomain
Priority: HIGH
Service: nexus-admin-portal

Test URLs:
  - https://admin.nexusgames.xyz → Super admin portal (default tenant)
  - https://sports-bet.admin.nexusgames.xyz → Tenant A admin portal
  - https://casino-royale.admin.nexusgames.xyz → Tenant B admin portal

Steps:
  1. Access sports-bet.admin.nexusgames.xyz
  2. Login as Tenant A admin
  3. Verify:
     - Tenant context shows "sports-bet-365"
     - No tenant selector visible (tenant admin)
     - All data filtered to tenant A

  4. Access as wrong tenant admin:
     - Go to sports-bet.admin.nexusgames.xyz
     - Login with casino-royale admin credentials

  Expected: Login rejected - "Access denied for this tenant"
```

#### TC-MT-FE-002: Super Admin Tenant Switching
```yaml
Test ID: TC-MT-FE-002
Description: Super admin can switch tenant context
Priority: HIGH
Service: nexus-admin-portal

Steps:
  1. Login as super admin at admin.nexusgames.xyz
  2. Verify tenant selector is visible
  3. Select "sports-bet-365" from dropdown
  4. Navigate to Players page
  5. Verify: Only sports-bet-365 players displayed
  6. Switch to "casino-royale"
  7. Verify: Players list updates to casino-royale players
  8. Select "All Tenants"
  9. Verify: Players from all tenants displayed

UI Verification:
  - Tenant selector dropdown exists for super admin
  - Current tenant clearly indicated
  - Data refreshes on tenant change
  - URL may include tenant context: ?tenantId=sports-bet-365
```

#### TC-MT-FE-003: Affiliate Portal Tenant Context
```yaml
Test ID: TC-MT-FE-003
Description: Affiliate portal respects tenant boundaries
Priority: MEDIUM
Service: nexus-affilator-portal

Steps:
  1. Access affiliate portal
  2. Login as affiliate (associated with tenant A)
  3. Verify dashboard shows only tenant A data:
     - Players referred: Only tenant A players
     - Commissions: Only from tenant A activity
     - Stats: Scoped to tenant A

  4. Verify API calls include tenant context:
     - Check network tab
     - Verify X-Tenant-ID header or JWT tenantId

Expected:
  - Affiliate sees only their tenant's data
  - No ability to view cross-tenant information
  - JWT payload includes affiliate's tenantId
```

---

### Category 4: Security Regression Tests

These tests verify the critical issues from the previous test report are resolved.

#### TC-MT-SEC-001: Cross-Player Authorization (REGRESSION)
```yaml
Test ID: TC-MT-SEC-001
Description: Fix verification for previous CRITICAL finding
Priority: CRITICAL
Service: money-matrix

Previous Issue:
  Player A could access Player B wallet using Player A's token

Regression Test:
  1. Login as Player 1 (sports-bet-365)
  2. Note Player 1's ID from JWT: {player1-id}
  3. GET /money/api/v1/wallets/player/{player1-id}
     Expected: 200 OK with Player 1 wallet

  4. Identify another player in same tenant: {player2-id}
  5. GET /money/api/v1/wallets/player/{player2-id}
     Expected: 403 Forbidden (player can only access own wallet)

  6. Identify player in different tenant: {playerB-id}
  7. GET /money/api/v1/wallets/player/{playerB-id}
     Expected: 403 Forbidden

Fix Verification:
  // Code should check: req.user.sub === playerId
  if (user.sub !== playerId && !user.roles.includes('ADMIN')) {
    throw new ForbiddenException('Cannot access other player wallets');
  }

Pass Criteria:
  - Player can ONLY access their own wallet
  - Cross-player access returns 403
  - Cross-tenant access returns 403
  - No sensitive data in error response
```

#### TC-MT-SEC-002: Admin Tenant Boundary Enforcement
```yaml
Test ID: TC-MT-SEC-002
Description: Tenant admin cannot escalate to other tenants
Priority: CRITICAL
Service: All services

Attack Vectors to Test:
  1. Parameter Tampering:
     GET /api/v1/players?tenantId=casino-royale
     (With sports-bet-365 admin token)
     Expected: Ignored, returns sports-bet-365 data

  2. Header Injection:
     GET /api/v1/players
     Header: X-Tenant-ID: casino-royale
     (With sports-bet-365 admin token)
     Expected: Header ignored, JWT tenantId used

  3. Body Injection:
     PUT /api/v1/players/{id}
     Body: {"tenantId":"casino-royale",...}
     Expected: tenantId field ignored/rejected

  4. JWT Tampering (should fail signature):
     Manually modify JWT payload tenantId
     Expected: 401 Invalid token

Security Verification:
  SELECT * FROM audit_logs
  WHERE action LIKE '%TENANT%'
  AND severity = 'WARNING'
  ORDER BY created_at DESC;
```

#### TC-MT-SEC-003: Input Sanitization (REGRESSION)
```yaml
Test ID: TC-MT-SEC-003
Description: XSS prevention verified
Priority: CRITICAL
Service: gammatrix-core

Previous Issue:
  <script> tags stored in firstName/lastName fields

Regression Test:
  1. POST /api/v1/auth/register
     Body: {
       "email": "xsstest2@tenant-a.com",
       "firstName": "<script>alert('xss')</script>",
       "lastName": "<img src=x onerror=alert('xss')>",
       "tenantId": "sports-bet-365",
       ...
     }

  2. Check stored value:
     SELECT first_name, last_name FROM players
     WHERE email = 'xsstest2@tenant-a.com';

Expected Results:
  - Option A: Registration rejected with validation error
  - Option B: Tags stripped/escaped before storage
    - first_name = "alert('xss')" or "&lt;script&gt;..."
    - last_name = "" or "&lt;img src=x..."

NOT Acceptable:
  - Raw <script> or <img onerror stored in database
```

#### TC-MT-SEC-004: Account Lockout (REGRESSION)
```yaml
Test ID: TC-MT-SEC-004
Description: Account lockout after failed attempts
Priority: CRITICAL
Service: auth-service, gammatrix-core

Regression Test:
  1. Attempt 6 failed logins with wrong password:
     for i in {1..6}; do
       curl -X POST /api/v1/auth/login \
         -d '{"email":"player1@sports-bet.com","password":"wrong"}'
     done

  2. Attempt 7th login with CORRECT password:
     curl -X POST /api/v1/auth/login \
       -d '{"email":"player1@sports-bet.com","password":"correct"}'

Expected Results:
  - Attempts 1-5: 401 Invalid credentials
  - Attempt 6: 401 + Account locked message
  - Attempt 7: 401 Account locked (even with correct password)

Verification:
  SELECT failed_login_attempts, lockout_until
  FROM players WHERE email = 'player1@sports-bet.com';
  -- OR for auth-service:
  SELECT failed_login_attempts, lockout_until
  FROM users WHERE email = 'player1@sports-bet.com';

Lockout Duration: 30 minutes
Reset: Successful login after lockout expires
```

---

### Category 5: Data Integrity Tests

#### TC-MT-DATA-001: Tenant ID Immutability
```yaml
Test ID: TC-MT-DATA-001
Description: Tenant ID cannot be modified after creation
Priority: HIGH
Service: All services

Steps:
  1. Create a player in tenant A
  2. Attempt to update player's tenantId:
     PUT /api/v1/players/{id}
     Body: {"tenantId":"casino-royale"}

  3. Attempt via direct SQL (if accessible):
     UPDATE players SET tenant_id = 'casino-royale'
     WHERE id = '{id}';

Expected Results:
  - API: tenantId field ignored OR 400 Bad Request
  - Database: Should have trigger/constraint preventing change

Verification:
  SELECT tenant_id FROM players WHERE id = '{id}';
  -- Must still be "sports-bet-365"
```

#### TC-MT-DATA-002: Orphan Prevention
```yaml
Test ID: TC-MT-DATA-002
Description: Records cannot exist without valid tenant
Priority: HIGH
Service: All services

Steps:
  1. Attempt to create player without tenantId:
     POST /api/v1/auth/register
     Body: {...} // No tenantId field

  2. Attempt to create player with invalid tenant:
     POST /api/v1/auth/register
     Body: {"tenantId":"non-existent-tenant",...}

Expected Results:
  - Step 1: Uses default tenant OR 400 Bad Request
  - Step 2: 400 Bad Request - "Invalid tenant"

Database Constraints:
  -- Tenant ID should be NOT NULL
  ALTER TABLE players
  ADD CONSTRAINT fk_tenant
  FOREIGN KEY (tenant_id) REFERENCES tenants(id);
```

#### TC-MT-DATA-003: Cascade Tenant Deletion Safety
```yaml
Test ID: TC-MT-DATA-003
Description: Tenant deletion doesn't orphan or leak data
Priority: HIGH
Service: white-label-engine

Scenario:
  1. Create test tenant: "test-tenant-delete"
  2. Create player in test tenant
  3. Create wallet, transactions, bonuses
  4. Soft-delete tenant:
     DELETE /whitelabel/api/v1/tenants/test-tenant-delete

Expected Results:
  - Tenant status: "SUSPENDED" or "DELETED"
  - Related data: Soft-deleted OR preserved but inaccessible
  - No data leakage to other tenants
  - Audit trail of deletion

Verification:
  SELECT status FROM tenants WHERE slug = 'test-tenant-delete';
  SELECT COUNT(*) FROM players WHERE tenant_id = 'test-tenant-delete' AND deleted_at IS NULL;
```

---

### Category 6: Integration Tests

#### TC-MT-INT-001: End-to-End Tenant Journey
```yaml
Test ID: TC-MT-INT-001
Description: Complete tenant admin workflow
Priority: HIGH
Service: All services

Journey Steps:
  1. Super Admin creates new tenant "test-journey"
  2. Super Admin creates tenant admin for "test-journey"
  3. Tenant Admin logs in at test-journey.admin.nexusgames.xyz
  4. Tenant Admin views dashboard (empty)
  5. Player registers via test-journey player portal
  6. Tenant Admin sees new player in list
  7. Player makes deposit (if payment configured)
  8. Tenant Admin views transaction
  9. Super Admin can view same data with tenant filter

Checkpoints:
  □ Tenant created successfully
  □ Tenant admin JWT contains correct tenantId
  □ Player auto-assigned to tenant
  □ All data queries filter by tenant
  □ Super admin cross-tenant access works
  □ Tenant admin restricted to own data
```

#### TC-MT-INT-002: Service-to-Service Tenant Context
```yaml
Test ID: TC-MT-INT-002
Description: Internal service calls preserve tenant context
Priority: HIGH
Service: Inter-service communication

Scenario:
  1. Bonus claimed triggers wallet update
  2. bonus-engine calls money-matrix internally

Verification:
  - Internal API key used for auth
  - tenantId passed in request or context
  - money-matrix validates tenant ownership
  - Transaction created with correct tenantId

Internal Call Pattern:
  // bonus-engine → money-matrix
  POST /money/internal/v1/wallets/credit
  Headers:
    X-Internal-API-Key: {service-key}
    X-Tenant-ID: {from-original-request}
  Body: {
    "playerId": "...",
    "amount": 100,
    "tenantId": "sports-bet-365"  // MUST match player's tenant
  }
```

---

## Test Execution Checklist

### Pre-Flight
```
□ All test accounts created
□ Database backup taken
□ Services deployed and healthy
□ Kong routes configured correctly
□ JWT_SECRET synchronized
```

### Execution Order
```
1. □ Category 1: Auth Tests (TC-MT-AUTH-*)
2. □ Category 4: Security Regressions (TC-MT-SEC-*)
3. □ Category 2: Service Isolation (TC-MT-PLAYER/WALLET/BONUS/TRANSACTION/PARTNER-*)
4. □ Category 5: Data Integrity (TC-MT-DATA-*)
5. □ Category 3: Frontend Tests (TC-MT-FE-*)
6. □ Category 6: Integration Tests (TC-MT-INT-*)
```

### Pass/Fail Criteria
```yaml
Production Go Criteria:
  - Category 1 (Auth): 100% PASS required
  - Category 2 (Isolation): 100% PASS required
  - Category 3 (Frontend): 95% PASS required
  - Category 4 (Security): 100% PASS required (blockers)
  - Category 5 (Data): 100% PASS required
  - Category 6 (Integration): 95% PASS required

Overall: All CRITICAL and HIGH tests must pass
```

---

## Test Result Template

```markdown
## Multi-Tenant Pre-Production Test Results

**Date:** YYYY-MM-DD
**Tester:** [Name]
**Environment:** staging/pre-prod
**Build:** [version/commit]

### Summary
| Category | Total | Pass | Fail | Blocked | Rate |
|----------|-------|------|------|---------|------|
| Auth | X | X | X | X | X% |
| Isolation | X | X | X | X | X% |
| Frontend | X | X | X | X | X% |
| Security | X | X | X | X | X% |
| Data | X | X | X | X | X% |
| Integration | X | X | X | X | X% |

### Failed Tests
| Test ID | Description | Severity | Failure Reason |
|---------|-------------|----------|----------------|
| TC-MT-XXX | ... | CRITICAL | ... |

### Blocked Tests
| Test ID | Description | Block Reason |
|---------|-------------|--------------|
| TC-MT-XXX | ... | ... |

### Recommendation
[ ] GO - All criteria met
[ ] NO-GO - Critical issues remain

### Sign-Off
- [ ] Tech Lead
- [ ] Security Lead
- [ ] QA Lead
```

---

## Quick Reference Commands

```bash
# Login as super admin
curl -X POST "https://api.staging.nexusgames.xyz/api/v1/auth/admin/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"superadmin@nexusgames.com","password":"xxx","tenantId":"default"}'

# Login as tenant admin
curl -X POST "https://api.staging.nexusgames.xyz/api/v1/auth/admin/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@sports-bet.com","password":"xxx","tenantId":"sports-bet-365"}'

# Test cross-tenant access (should fail)
TOKEN="<tenant-a-admin-token>"
curl -X GET "https://api.staging.nexusgames.xyz/api/v1/players?tenantId=casino-royale" \
  -H "Authorization: Bearer $TOKEN"

# Verify JWT payload
echo $TOKEN | cut -d'.' -f2 | base64 -d | python -m json.tool

# Database tenant check
PGPASSWORD=xxx psql -h nexusgames-staging-db.postgres.database.azure.com \
  -U pgadmin -d nexusgames \
  -c "SELECT id, email, tenant_id FROM users WHERE type = 'ADMIN';"
```

---

*Document Version: 1.0*
*Created: December 2025*
*For: NexusGames Pre-Production Multi-Tenant Testing*
