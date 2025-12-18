# BACKEND TEAM TESTING CONSOLE
**Team:** Backend Engineers (2-3 engineers)
**Duration:** Weeks 1-4 (Phases 1-7)
**Reference Documents:**
- `COMPREHENSIVE_PLATFORM_OVERVIEW.md` (Part 1: Backend Architecture)
- `MASTER_TESTING_PLAN.md` (Part 1: Backend Roadmap - Tasks 1-7)

---

## YOUR MISSION

Test all **13 backend services** to ensure:
- ✅ Multi-tenant isolation (zero data leakage)
- ✅ Authentication & authorization (all user types)
- ✅ Payment processing (multi-provider failover)
- ✅ Compliance (KYC/AML, PCI DSS, GDPR)
- ✅ Bonuses & gamification (accurate wagering)
- ✅ Game integration (30,000+ games)
- ✅ Affiliate tracking (commission accuracy)
- ✅ Infrastructure (Kafka, monitoring, backup)

---

## PHASE 1: CRITICAL PATH - AUTH & SECURITY (Week 1)

### Task 1.1: Auth Service - Multi-Tenant JWT & Token Management
**Subagent Dispatch Prompt:**
```
You are implementing backend testing for Task 1.1: Auth Service Testing

Reference Files:
- agents/auth-service/src/modules/auth/
- agents/auth-service/src/internal/internal.controller.ts
- docs/COMPREHENSIVE_PLATFORM_OVERVIEW.md (Section 1.2: Auth Service)

TEST CASES (11 total):
1. Player registration & login with email verification
2. Affiliate registration & login
3. Admin (super admin & tenant admin) login flows
4. Token generation, refresh, and expiration
5. JWT payload validation (sub, email, type, tenantId, roles, permissions)
6. Service-to-service token validation (X-Internal-Api-Key header)
7. OAuth integration (Google, Facebook) - if implemented
8. SAML integration - if implemented
9. MFA setup (TOTP) and verification
10. Cross-tenant access prevention (CRITICAL - security)
11. Session management & logout with token invalidation

SUCCESS CRITERIA:
- All 11 test cases pass
- No cross-tenant token access possible
- Token refresh works with exponential backoff
- Service tokens properly validated
- Zero security vulnerabilities found

WORK REQUIRED:
1. Write Jest test suites for each test case
2. Create test fixtures (mock users, tokens, credentials)
3. Test against staging environment API
4. Verify error handling (invalid tokens, expired tokens)
5. Run full test suite and report results

VERIFICATION:
1. All tests pass
2. Code coverage >90%
3. No security warnings
4. Document any issues found

Report: What you tested, test results, files changed, any issues found
```

**Success Criteria:**
- ✅ All 11 test cases passing
- ✅ Cross-tenant access properly blocked
- ✅ Token refresh working correctly

---

### Task 1.2: Tenant Isolation & Multi-Tenancy Guards
**Subagent Dispatch Prompt:**
```
You are implementing backend testing for Task 1.2: Tenant Isolation Verification

Reference Files:
- agents/gammatrix-core/src/middleware/tenant-resolver.middleware.ts
- agents/gammatrix-core/src/common/guards/tenant.guard.ts
- agents/gammatrix-core/src/common/decorators/tenant-scope.decorator.ts
- docs/COMPREHENSIVE_PLATFORM_OVERVIEW.md (Section 1.4: Multi-Tenancy)

TEST CASES (9 total):
1. Subdomain-based tenant detection (sports-bet.admin.staging.nexusgames.xyz)
2. Header-based tenant context (X-Tenant-ID, X-Tenant-Slug)
3. Custom domain lookup and routing
4. TenantGuard enforcement (super admin vs tenant admin access)
5. TenantScope decorator filtering
6. Super admin access all tenants (or null for filtered view)
7. Tenant admin locked to their tenantId (cannot switch)
8. Cross-tenant query prevention (data isolation)
9. Tenant-scoped query results verification

SUCCESS CRITERIA:
- ✅ All 9 test cases pass
- ✅ Zero cross-tenant data leakage
- ✅ TenantGuard properly enforces role-based scoping
- ✅ Tenant context correctly resolved

WORK REQUIRED:
1. Create test tenants (sports-bet, casino-royale, test-default)
2. Test tenant resolution from multiple sources
3. Verify data isolation across services
4. Test role-based access control
5. Document any cross-tenant vulnerabilities

Report: What you tested, test results, any data leakage found
```

**Success Criteria:**
- ✅ All 9 test cases passing
- ✅ Zero cross-tenant data leakage
- ✅ Tenant context properly enforced

---

## PHASE 2: PAYMENT & FINANCIAL (Week 1-2)

### Task 2.1: Money Matrix - Multi-Provider Payment Processing
**Subagent Dispatch Prompt:**
```
You are implementing backend testing for Task 2.1: Payment Processing

Reference Files:
- agents/money-matrix/src/modules/transactions/
- agents/money-matrix/src/modules/providers/
- agents/money-matrix/src/modules/fraud/
- docs/MASTER_TESTING_PLAN.md (Task 2.1)

TEST CASES (14 total):
1. Deposit with Stripe (primary provider) - success path
2. Deposit with PayPal (secondary provider) - fallback
3. Deposit with Crypto (tertiary provider) - cascade
4. Withdrawal processing and approval workflow
5. Transaction fee calculation accuracy
6. Multi-currency conversion validation
7. Fraud scoring (ML-based 0-100 scale)
8. Velocity checks (max deposits per 24h)
9. Device fingerprinting
10. KYC verification enforcement (3 tiers)
11. AML checks and SAR generation
12. Automated daily reconciliation
13. Transaction cancellation workflow
14. Provider failover (when primary fails, cascade to secondary)

CRITICAL TESTS:
- Provider failover must work perfectly
- Fraud detection must be accurate >90%
- Daily reconciliation must be 100% accurate
- PCI DSS compliance must be maintained

WORK REQUIRED:
1. Setup test payment provider credentials (Stripe test key, PayPal sandbox)
2. Test each provider independently
3. Test failover scenarios (provider unavailable)
4. Test fraud scoring accuracy
5. Run reconciliation process and verify accuracy
6. Document any issues

Report: Test results, provider success rates, any failover issues
```

**Success Criteria:**
- ✅ All 14 test cases passing
- ✅ Payment success rate >95%
- ✅ Provider failover working correctly
- ✅ Daily reconciliation 100% accurate

---

### Task 2.2: GamMatrix Core - Wallet & Transaction Management
**Subagent Dispatch Prompt:**
```
You are implementing backend testing for Task 2.2: Wallet Management

TEST CASES (12 total):
1. Wallet creation on player registration
2. Balance accuracy after deposit
3. Balance accuracy after withdrawal
4. Balance accuracy after bonus allocation (reserve)
5. Balance accuracy after bonus completion (release)
6. Multi-currency wallet support
7. Transaction history retrieval and accuracy
8. Reserve/release funds for bonuses
9. Insufficient balance prevention (CRITICAL)
10. Transaction rollback on failure
11. Concurrent transaction handling
12. Wallet reconciliation reports

CRITICAL TESTS:
- Balance accuracy MUST be 100%
- Insufficient balance MUST be prevented
- Race conditions MUST NOT occur

WORK REQUIRED:
1. Create test players with various wallet states
2. Test all transaction types
3. Test concurrent transactions (100+ simultaneous)
4. Verify balance accuracy throughout
5. Test error handling and rollbacks

Report: Test results, any balance discrepancies, concurrency issues
```

**Success Criteria:**
- ✅ All 12 test cases passing
- ✅ Balance accuracy 100%
- ✅ No race conditions
- ✅ All transactions properly logged

---

## PHASE 3: BONUSES & GAMIFICATION (Week 2)

### Task 3.1: Bonus Engine - Campaigns & Claiming
**Scope:** Test bonus creation, claiming, and wagering calculation
**Test Cases:** 12 (bonus types, eligibility, claiming, expiration, abuse detection)
**Success Criteria:** All tests pass, wagering 100% accurate, abuse detection >95%

### Task 3.2: Bonus Engine - Achievements & Leaderboards
**Scope:** Test achievement system and leaderboards
**Test Cases:** 10 (achievements, leaderboards, tier progression)
**Success Criteria:** All tests pass, leaderboard rankings 100% accurate

---

## PHASE 4: COMPLIANCE & RESPONSIBLE GAMING (Week 2)

### Task 4.1: Responsible Gaming - Limits & Self-Exclusion
**Scope:** Test responsible gaming controls
**Test Cases:** 12 (deposit limits, loss limits, self-exclusion, GAMSTOP)
**Success Criteria:** All tests pass, limits enforced 100%, no bypass possible

### Task 4.2: KYC/AML - Document Verification
**Scope:** Test Know-Your-Customer and Anti-Money-Laundering
**Test Cases:** 11 (KYC tiers, document verification, AML scoring, SAR generation)
**Success Criteria:** All tests pass, KYC accuracy >95%, SAR generation automated

---

## PHASE 5: GAME INTEGRATION (Week 3)

### Task 5.1: Casino Engine - Game Launching
**Scope:** Test game catalog and launching
**Test Cases:** 12 (catalog loading, game launch, sessions, free spins)
**Critical Blocker:** Resolve Evolution game sync issue before testing
**Success Criteria:** All tests pass, no game launch failures, catalog <2s load time

### Task 5.2: Casino Engine - Provider Integration
**Scope:** Test all 6 major game providers
**Test Cases:** 12 (Evolution, Pragmatic, NetEnt, etc.)
**Success Criteria:** All providers accessible, >99% launch success rate

---

## PHASE 6: AFFILIATE SYSTEM (Week 3)

### Task 6.1: Partner Matrix - Affiliate Management
**Scope:** Test affiliate registration and commission calculation
**Test Cases:** 12 (registration, hierarchy, commission calculation, payment)
**Success Criteria:** All tests pass, commission accuracy 100%, fraud detection >95%

### Task 6.2: Partner Matrix - Tracking & Attribution
**Scope:** Test click tracking and player attribution
**Test Cases:** 10 (click tracking, attribution, fraud prevention)
**Success Criteria:** All tests pass, tracking accuracy >99%

---

## PHASE 7: INFRASTRUCTURE & OPERATIONS (Week 3-4)

### Task 7.1: Data Hub & Kafka Event Streaming
**Scope:** Test real-time event streaming
**Test Cases:** 12 (Kafka cluster, event publishing/consumption, schema validation)
**Success Criteria:** All tests pass, events processed >99.99% without loss

### Task 7.2: Monitoring & Observability
**Scope:** Test distributed tracing and metrics
**Test Cases:** 11 (Jaeger tracing, Prometheus metrics, Grafana dashboards)
**Success Criteria:** All tests pass, traces show complete request path, metrics accurate

---

## TESTING TOOLS & COMMANDS

**Test Framework:**
```bash
# Run all backend tests
npm test --workspace=auth-service
npm test --workspace=gammatrix-core
npm test --workspace=bonus-engine
npm test --workspace=money-matrix
npm test --workspace=casino-engine
npm test --workspace=partner-matrix
npm test --workspace=white-label-engine

# Run specific test suite
npm test -- Task1.1.spec.ts
```

**API Testing (curl):**
```bash
# Test Auth Service
curl -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"player@test.com","password":"test123"}'

# Test Tenant Guard
curl -X GET http://localhost:8001/api/v1/players \
  -H "Authorization: Bearer <tenant-admin-token>" \
  -H "X-Tenant-ID: sports-bet-365"
```

**Database Inspection:**
```bash
# Connect to PostgreSQL
psql postgresql://postgres:postgres@localhost:5432/nexusgames

# Check tenant isolation
SELECT * FROM "Player" WHERE "tenantId" = 'sports-bet-365';
SELECT * FROM "Transaction" WHERE "tenantId" = 'sports-bet-365';
```

---

## KNOWN BLOCKERS TO RESOLVE

1. **Evolution Game Sync Issue** (CRITICAL)
   - Games not synced to aggregator_game_mappings table
   - Blocks Task 5.1 (Casino Engine testing)
   - Fix: Run game sync or implement auto-sync

2. **Payment Provider Credentials** (HIGH)
   - Need test credentials for PayPal, Crypto providers
   - Required for full payment testing

3. **Email Verification** (FIXED in hotfix branch)
   - Verify deposit eligibility fix is working

---

## SUCCESS CHECKLIST

- [ ] Task 1.1: Auth Service - 11 tests passing
- [ ] Task 1.2: Tenant Isolation - 9 tests passing
- [ ] Task 2.1: Payment Processing - 14 tests passing
- [ ] Task 2.2: Wallet Management - 12 tests passing
- [ ] Task 3.1: Bonus Campaigns - 12 tests passing
- [ ] Task 3.2: Achievements & Leaderboards - 10 tests passing
- [ ] Task 4.1: Responsible Gaming - 12 tests passing
- [ ] Task 4.2: KYC/AML - 11 tests passing
- [ ] Task 5.1: Game Launching - 12 tests passing (after Evolution sync fix)
- [ ] Task 5.2: Provider Integration - 12 tests passing
- [ ] Task 6.1: Affiliate Management - 12 tests passing
- [ ] Task 6.2: Tracking & Attribution - 10 tests passing
- [ ] Task 7.1: Kafka Streaming - 12 tests passing
- [ ] Task 7.2: Monitoring - 11 tests passing

**Total:** 157 test cases passing
**Timeline:** 4 weeks
**Team Size:** 2-3 engineers

---

## QUICK LINKS

- **Reference:** docs/COMPREHENSIVE_PLATFORM_OVERVIEW.md
- **Master Plan:** docs/MASTER_TESTING_PLAN.md
- **Staging Environment:** Azure AKS (staging.nexusgames.xyz)
- **Local Development:** docker-compose.yml in root directory

---

**Ready to begin? Dispatch first subagent for Task 1.1 (Auth Service Testing)**
