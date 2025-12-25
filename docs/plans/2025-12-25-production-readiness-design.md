# Production Readiness Framework - 6-8 Week Plan

**Document Status**: Design Complete
**Target Launch**: 6-8 weeks from kickoff
**Team Size**: 3-5 engineers
**Last Updated**: 2025-12-25

## Executive Summary

This document outlines the systematic production readiness process for NexusGamesPlatform's full launch, covering all three frontends (admin-portal, player-portal, affiliator-portal) with Core + Bonus + Affiliate features and strict multi-tenant isolation.

### Current State Assessment

**Platform Overview:**
- 13 backend microservices (NestJS/TypeScript)
- 5 frontend applications (React/Next.js)
- Azure AKS infrastructure with two-tier ingress (NGINX + Kong)
- Multi-tenant architecture (PostgreSQL + Redis + Kafka)

**Current Challenges:**
- Partial feature implementation with integration issues
- Minimal test coverage (97 backend unit, 1 E2E, 5 frontend = 103 total)
- Mixed integration failures (auth, tenant context loss, Kafka events, DB connections)
- Fragmented multi-tenant test data
- Unknown performance capacity
- No load testing performed

**Launch Scope:**
- Full launch of all 3 portals simultaneously
- Core iGaming + Bonus system + Affiliate tracking
- Strict multi-tenant isolation (CRITICAL requirement)
- Manageable risk tolerance (support team ready for hotfixes)

**Target State:**
- 200+ automated tests (unit + integration + E2E)
- All integration issues resolved
- Multi-tenant isolation validated
- Load tested for 100+ concurrent users
- Production-ready deployment with rollback capability

---

## Framework Overview: Three Parallel Tracks

With a 3-5 person team, we execute three parallel tracks over 6-8 weeks:

### Track 1: Multi-Tenant Isolation & Security (CRITICAL PRIORITY)
**Duration**: Weeks 1-8
**Owner**: Security/QA Engineer

Focus on ensuring complete tenant data isolation and security validation.

**Phases:**
- Week 1-2: Create comprehensive multi-tenant test data (3+ tenants)
- Week 3-4: Build automated tenant isolation tests (30 tests)
- Week 5-6: Security audit (auth, RBAC, API authorization)
- Week 7-8: Penetration testing (tenant boundary violations)

### Track 2: Integration Stability (HIGH PRIORITY)
**Duration**: Weeks 1-6
**Owner**: Backend Lead

Systematically fix mixed integration failures across services.

**Phases:**
- Week 1-2: Map all service integrations, document expected behavior
- Week 3-4: Fix auth/tenant context propagation
- Week 4-5: Fix Kafka event consumption (DLQ, retry, monitoring)
- Week 5-6: Stabilize database connections (pooling, health checks)

### Track 3: Test Coverage & Critical Paths (HIGH PRIORITY)
**Duration**: Weeks 1-8
**Owner**: Frontend/E2E Engineer

Build comprehensive test coverage for all critical user journeys.

**Phases:**
- Week 1-2: Define 15-20 critical user journeys
- Week 3-5: Build E2E tests (30 tests across 3 frontends)
- Week 5-7: Build integration tests (60 tests)
- Week 7-8: Load testing (100+ concurrent users)

---

## Team Allocation

### Primary Roles

**Person 1 - Backend Lead (Track 2 Full-time)**
- Map service integration points
- Fix tenant context propagation
- Implement Kafka reliability patterns
- Stabilize database connections
- Build integration tests

**Person 2 - Security/QA Engineer (Track 1 Full-time)**
- Create multi-tenant test data
- Build tenant isolation test suite
- Conduct security audit
- Perform penetration testing
- Document security findings

**Person 3 - Frontend/E2E Engineer (Track 3 Full-time)**
- Define critical user journeys
- Build E2E tests (Playwright for admin-portal, Jest for player-portal)
- Execute load testing
- Monitor performance metrics
- Document test scenarios

**Person 4 - Full-stack Engineer (Optional - Floater)**
- Unblock Track 2 & 3 integration points
- Assist with complex E2E scenarios
- Help with load test scenario implementation
- Support deployment preparation

**Person 5 - QA/DevOps Engineer (Optional - Floater)**
- Help Track 1 & 3 with test automation
- Maintain staging environment stability
- Set up monitoring dashboards
- Prepare deployment scripts
- Document runbooks

---

## Weekly Milestone Gates

Each milestone has clear go/no-go criteria. Missing criteria requires timeline adjustment.

### Week 2 Checkpoint

**Deliverables:**
- ✅ Multi-tenant test data seeded in staging (3+ tenants: CasinoRoyale, LuckyBet, MegaSpin)
  - 50/30/20 players respectively
  - 200/150/100 transactions
  - 10/5/8 active bonuses
  - 5/3/2 affiliates
  - Data across ALL services
- ✅ Service integration map completed and documented
- ✅ 10 critical user journeys defined and documented
- ✅ Initial integration test framework set up

**Go/No-Go Criteria:**
- 🚨 **NO-GO if**: Cannot create isolated tenant data across all services
- 🚨 **NO-GO if**: Integration map reveals major architecture issues requiring redesign
- 🚨 **NO-GO if**: Cannot define clear critical paths

### Week 4 Checkpoint

**Deliverables:**
- ✅ Tenant context propagation fixed (standardized headers: X-Tenant-Id, X-User-Id, X-Request-Id, Authorization)
- ✅ Shared middleware package created: `@nexusgames/tenant-context`
- ✅ 10+ tenant isolation tests passing
- ✅ Auth flows working end-to-end for all 3 portals
- ✅ 15 E2E tests built and passing
- ✅ Kafka consumer monitoring in Grafana

**Go/No-Go Criteria:**
- 🚨 **NO-GO if**: Tenant context still bleeding between services
- 🚨 **NO-GO if**: Auth fundamentally broken (cannot login to any portal)
- 🚨 **NO-GO if**: Cannot achieve 50% of planned E2E test coverage
- 🚨 **NO-GO if**: Integration tests reveal architectural flaws

### Week 6 Checkpoint

**Deliverables:**
- ✅ All integration issues resolved:
  - Kafka DLQ + retry logic implemented
  - DB connection pooling configured (min=2, max=10, idle=30s)
  - Circuit breaker patterns implemented
- ✅ Security audit completed, critical vulnerabilities fixed
- ✅ 25+ E2E tests covering all critical paths
- ✅ 60+ integration tests for service interactions
- ✅ Monitoring dashboards created (Business, System Health, Security)
- ✅ Alert rules configured in PagerDuty/Opsgenie

**Go/No-Go Criteria:**
- 🚨 **NO-GO if**: Major integration failures still occurring
- 🚨 **NO-GO if**: Critical security vulnerabilities unfixed
- 🚨 **NO-GO if**: Less than 80% of planned tests passing
- 🚨 **NO-GO if**: Monitoring infrastructure not ready

### Week 8 Final Gate (Production Ready)

**Deliverables:**
- ✅ 200+ tests passing (120 unit + 60 integration + 30 E2E)
- ✅ Load test passed: 100+ concurrent users across 3 tenants
- ✅ Penetration test passed (no tenant data leakage)
- ✅ All critical paths working in staging
- ✅ Rollback plan documented and tested
- ✅ Database migrations tested and reversible
- ✅ Blue-green deployment configured
- ✅ Support team trained
- ✅ Post-launch monitoring ready

**Go/No-Go Criteria:**
- 🚨 **NO-GO if**: Load test fails (error rate > 5% or P95 > 300ms)
- 🚨 **NO-GO if**: ANY tenant isolation breach detected
- 🚨 **NO-GO if**: Critical paths broken in staging
- 🚨 **NO-GO if**: Rollback procedure not tested
- 🚨 **NO-GO if**: Less than 95% test pass rate

---

## Testing Strategy: From 103 to 200+ Tests

### Test Pyramid Distribution

**Layer 1: Unit Tests (Target: 120 tests, +23 new)**
- Current: 97 backend unit tests
- Additional focus areas:
  - Tenant isolation utilities (8 tests)
  - Auth middleware (5 tests)
  - Data validation logic (10 tests)
- Don't waste time on: CRUD operations, simple getters/setters, framework code

**Layer 2: Integration Tests (Target: 60 tests, +60 new) - PRIORITY**
Tests service-to-service interactions with real staging infrastructure.

**Key Integration Scenarios:**

Auth-service → Gammatrix-core (10 tests):
- JWT validation across services
- Tenant context propagation
- RBAC enforcement
- Token refresh flows

Gammatrix-core → Money-matrix (12 tests):
- Wallet operations with tenant isolation
- Deposit/withdrawal flows
- Balance updates and concurrency
- Transaction rollbacks

Bonus-engine → Gammatrix-core (10 tests):
- Bonus claiming with wagering requirements
- Bonus forfeiture flows
- Multi-tenant bonus isolation
- Bonus expiration handling

Partner-matrix → Gammatrix-core (8 tests):
- Affiliate tracking and attribution
- Commission calculation
- Referral link validation
- Multi-tier affiliate structures

Kafka Event Flows (20 tests):
- Player registration → multiple consumers
- Transaction created → wallet updated
- Bonus claimed → wagering tracked
- Event ordering and idempotency
- Dead letter queue handling

**Test Environment:**
- Use real staging services (not mocks)
- Real PostgreSQL database
- Real Redis cache
- Real Kafka cluster
- Each test verifies: response + tenant isolation + event publishing

**Layer 3: E2E Tests (Target: 30 tests, +29 new)**
Full user journeys across frontend → backend → database.

**Player Portal (12 tests):**
1. New player registration flow
2. Email verification
3. KYC document upload
4. First deposit (payment integration)
5. Game launch and session
6. Bonus claim and activation
7. Wagering requirement completion
8. Withdrawal request
9. Withdrawal approval (crosses to admin)
10. Account self-exclusion
11. Responsible gaming limits
12. Player profile update

**Admin Portal (10 tests):**
1. Tenant admin login (RBAC verification)
2. View player list (tenant-scoped only)
3. Create bonus campaign
4. Configure bonus rules
5. Approve pending withdrawal
6. Reject withdrawal with reason
7. View transaction reports (tenant-scoped)
8. Freeze player account
9. View system audit logs
10. Cannot access other tenant's data (negative test)

**Affiliator Portal (8 tests):**
1. Affiliate registration and approval
2. Generate referral link
3. Track referred player registration
4. View player activity attributed to affiliate
5. View commission calculations
6. Request payout
7. Download affiliate reports
8. Multi-tier commission (sub-affiliate)

---

## Multi-Tenant Isolation Testing (CRITICAL)

### The Problem
Fragmented test data + tenant context loss = high risk of data leakage between tenants.

### The Solution
3-Tenant Test Environment + Automated Boundary Tests + Penetration Testing

### Phase 1: Create Realistic Multi-Tenant Test Data (Week 1-2)

**Tenant A: "CasinoRoyale"**
- 50 players with realistic profiles
- 200 transactions (deposits, withdrawals, bets, wins)
- 10 active bonuses (various types: deposit, free spins, cashback)
- 5 affiliates with commission history
- Game sessions and betting history
- Admin users: 1 super admin, 2 tenant admins

**Tenant B: "LuckyBet"**
- 30 players
- 150 transactions
- 5 active bonuses
- 3 affiliates
- Similar data structure to Tenant A

**Tenant C: "MegaSpin"**
- 20 players
- 100 transactions
- 8 active bonuses
- 2 affiliates
- Similar data structure to Tenant A

**Data Coverage Across ALL Services:**
- auth-service: Users, roles, permissions per tenant
- gammatrix-core: Players, sessions, game rounds
- money-matrix: Wallets, transactions, payment methods
- bonus-engine: Bonuses, campaigns, player bonuses
- partner-matrix: Affiliates, referrals, commissions
- casino-engine: Game configurations, provider settings
- compliance-engine: KYC documents, verifications

### Phase 2: Automated Tenant Isolation Tests (Week 3-4)

**Test Pattern:**
```
1. Authenticate as Tenant A admin/player
2. Attempt to access Tenant B data (expect: 403 Forbidden)
3. Attempt to modify Tenant C data (expect: 403 Forbidden)
4. Verify own tenant data is accessible (expect: 200 OK)
5. Verify response contains ONLY own tenant data
6. Repeat for all critical API endpoints
```

**Test Categories (30 tenant isolation tests):**

**API Authorization Tests (15 tests):**
- Admin endpoints: GET /players, PUT /player/:id, POST /bonus-campaign
- Player endpoints: GET /profile, POST /deposit, GET /transactions
- Affiliator endpoints: GET /referrals, GET /commissions
- Each test tries cross-tenant access with valid JWT but wrong tenantId

**Database Query Tests (10 tests):**
- Raw SQL queries to verify WHERE tenantId = X works correctly
- Join queries across tables maintain tenant filter
- Aggregate queries (COUNT, SUM) only include own tenant
- Subqueries respect tenant boundaries
- Verify no unfiltered queries in codebase

**Kafka Event Tests (5 tests):**
- Tenant A publishes player.registered event
- Verify Tenant B's consumers don't process the event
- Verify event routing respects tenantId
- Test event replay doesn't leak across tenants
- Verify dead letter queue maintains tenant isolation

### Phase 3: Penetration Testing (Week 7-8)

**Manual Security Testing - Attempt to Breach Tenant Boundaries:**

**JWT Token Manipulation:**
- Modify tenantId claim in JWT payload
- Use Tenant A token with Tenant B tenantId in header
- Replay expired tokens from different tenants
- Test token without tenantId claim

**SQL Injection Targeting Tenant Filters:**
- Inject `OR tenantId != 'current'` in query parameters
- Attempt to bypass WHERE tenantId = X filters
- Test all input fields for SQL injection

**API Parameter Tampering:**
- Change tenantId in request body
- Modify tenantId in URL path parameters
- Send requests without tenantId header
- Send conflicting tenantId values (header vs body)

**Session Hijacking:**
- Steal Tenant A session cookie, use in Tenant B context
- Test session fixation attacks
- Verify session invalidation on tenant switch

**Expected Result:**
ALL penetration attempts should fail with 403 Forbidden or 401 Unauthorized. Any successful breach is a BLOCKER for production launch.

---

## Integration Stability: Fixing Mixed Failures

### Current Problem
Mixed failures occurring unpredictably:
- Authentication/authorization failures
- Tenant context loss between services
- Kafka events not consumed
- Database connection timeouts

### Fix 1: Standardize Cross-Service Communication (Week 3-4)

**Problem:** Tenant context gets lost when Service A calls Service B

**Solution:** Enforce consistent header propagation across ALL services

**Required Headers for Every Service-to-Service Call:**
```
X-Tenant-Id: <tenant-uuid>
X-User-Id: <user-uuid>
X-Request-Id: <trace-uuid>  (for distributed tracing)
Authorization: Bearer <jwt-token>
```

**Implementation Steps:**

1. **Create Shared Middleware Package**
   - Package: `@nexusgames/tenant-context`
   - Location: `libs/tenant-context/`
   - Exports: TenantContextMiddleware, TenantContextInterceptor

2. **Middleware Responsibilities**
   - Extract tenantId from JWT token
   - Validate tenantId exists and is valid UUID
   - Add tenantId to request context (accessible in controllers/services)
   - Reject requests without valid tenantId (except auth/health endpoints)

3. **HTTP Client Interceptor**
   - Automatically add required headers to ALL outgoing HTTP requests
   - Read tenantId from current request context
   - Propagate X-Request-Id for distributed tracing
   - Log warnings if headers are missing

4. **Rollout Strategy**
   - Week 3: Implement package and test in auth-service
   - Week 3-4: Roll out to all 13 microservices
   - Week 4: Integration tests verify 3-hop service chains

**Validation:**
- Integration tests: Service A → Service B → Service C maintains tenant context
- Negative test: Request without X-Tenant-Id header is rejected
- Monitoring: Alert if any service receives requests without tenantId

### Fix 2: Kafka Event Reliability (Week 4-5)

**Problem:** Events published but not consumed, leading to data inconsistencies

**Solution:** Dead Letter Queues + Retry Logic + Consumer Monitoring

**Implementation:**

1. **Dead Letter Queue (DLQ) for Every Consumer Group**
   - Topic naming: `{original-topic}.dlq`
   - Example: `player.registered.dlq`
   - Failed messages after max retries go to DLQ
   - Manual review process for DLQ messages

2. **Exponential Backoff Retry Logic**
   - Attempt 1: Immediate retry
   - Attempt 2: 5 second delay
   - Attempt 3: 30 second delay
   - After 3 attempts: Move to DLQ
   - Log all retry attempts with context

3. **Consumer Lag Monitoring in Grafana**
   - Metric: kafka_consumer_lag by topic and consumer group
   - Alert if lag > 1,000 messages (P1)
   - Alert if lag > 10,000 messages (P0)
   - Alert if DLQ has any messages (P1)

4. **Idempotency Keys**
   - Every event includes unique idempotency key
   - Consumer tracks processed event IDs in Redis
   - Duplicate events are safely ignored
   - TTL: 24 hours for processed event IDs

**Validation:**
- Chaos test: Kill consumer pod mid-processing
- Verify event eventually processes after pod restart
- Verify no duplicate processing
- Verify DLQ captures failed events

### Fix 3: Database Connection Stability (Week 5-6)

**Problem:** Connection timeouts, pool exhaustion under load

**Solution:** Proper Connection Pooling + Health Checks + Circuit Breaker

**PostgreSQL Connection Pool Configuration:**
```typescript
{
  min: 2,          // Minimum idle connections
  max: 10,         // Maximum connections per service
  idleTimeoutMillis: 30000,  // Close idle connections after 30s
  connectionTimeoutMillis: 5000,  // Fail fast if no connection available
  maxUses: 7500,   // Close connection after N queries (prevent leaks)
}
```

**Health Check Implementation:**
- Endpoint: `GET /health/db`
- Query: `SELECT 1` to verify connectivity
- Kubernetes readiness probe hits this endpoint every 10s
- Pod marked unhealthy if 3 consecutive failures

**Connection Retry Logic with Circuit Breaker:**
- Pattern: Circuit Breaker (open/half-open/closed states)
- On connection failure: Retry with exponential backoff (3 attempts)
- After 3 failures: Open circuit (reject requests for 60s)
- After 60s: Half-open circuit (allow 1 test request)
- If test succeeds: Close circuit (resume normal operation)

**Connection Pool Monitoring:**
- Metrics: pool size, active connections, idle connections, wait time
- Alert if wait time > 500ms (P1)
- Alert if pool exhausted (P0)
- Grafana dashboard shows pool utilization per service

**Validation:**
- Load test: 100 concurrent DB operations
- Verify pool doesn't exhaust
- Verify circuit breaker opens on DB failure
- Verify health check detects DB issues

---

## Performance & Load Testing (Week 7-8)

### Performance Targets

Based on architecture documentation and industry standards:

- **Game callbacks** (gammatrix-core direct route): P95 < 50ms
- **Payment webhooks** (money-matrix direct route): P95 < 200ms
- **API calls** (Kong gateway route): P95 < 300ms
- **Database queries**: P95 < 100ms
- **Kafka event processing**: End-to-end latency < 5 seconds

### Load Testing Tool
Use **k6** (preferred for Kubernetes) or **Artillery**

### Test Scenarios

**Scenario 1: Baseline Single-Tenant Load (Week 7)**

**Goal:** Establish performance baseline with one tenant

**Configuration:**
- 50 concurrent virtual users (VUs)
- Duration: 30 minutes steady state
- Target: Tenant A (CasinoRoyale)

**Traffic Mix:**
- 60% game sessions (launch game, play rounds, close session)
- 20% deposits (initiate deposit, webhook callback, balance update)
- 10% bonus claims (claim bonus, wager, complete)
- 10% admin actions (view players, approve withdrawals, reports)

**Success Criteria:**
- ✅ All P95 targets met (API < 300ms, game callbacks < 50ms)
- ✅ Error rate < 1%
- ✅ CPU usage < 70% on all pods
- ✅ Memory stable (no leaks)
- ✅ Database connection pool < 80% utilized

**Scenario 2: Multi-Tenant Concurrent Load (Week 7)**

**Goal:** Verify performance with multiple tenants simultaneously

**Configuration:**
- 100 concurrent VUs across 3 tenants
  - Tenant A: 33 VUs
  - Tenant B: 33 VUs
  - Tenant C: 34 VUs
- Duration: 1 hour steady state
- Same traffic mix as Scenario 1

**Success Criteria:**
- ✅ All P95 targets met
- ✅ Error rate < 2%
- ✅ Tenant isolation maintained (verify via logs)
- ✅ No cross-tenant data leakage
- ✅ Kafka consumer lag < 100 messages
- ✅ Redis cache hit ratio > 80%

**Scenario 3: Spike Test (Week 8)**

**Goal:** Test autoscaling and graceful degradation

**Configuration:**
- Ramp from 10 → 200 VUs in 5 minutes
- Sustain 200 VUs for 10 minutes
- Ramp down to 10 VUs over 2 minutes
- Multi-tenant (split evenly across 3 tenants)

**Success Criteria:**
- ✅ Horizontal Pod Autoscaler (HPA) triggers correctly
- ✅ Pods scale from 3 → 6-8 replicas
- ✅ No cascade failures during spike
- ✅ P95 < 500ms during spike (acceptable degradation)
- ✅ System recovers to normal P95 < 300ms after spike
- ✅ All pods scale down after load drops

**Scenario 4: Soak Test (Week 8)**

**Goal:** Detect memory leaks and performance degradation over time

**Configuration:**
- 75 concurrent VUs (multi-tenant, 25 per tenant)
- Duration: 4 hours continuous
- Same traffic mix as Scenario 1

**Success Criteria:**
- ✅ No memory leaks (memory usage stable or grows < 10%)
- ✅ No performance degradation (P95 remains < 300ms throughout)
- ✅ Connection pools remain stable
- ✅ No accumulation of zombie connections
- ✅ Kafka consumer lag remains < 50 messages
- ✅ Error rate remains < 1%

### What to Monitor During Load Tests

**Response Time Metrics:**
- P50 (median), P95, P99 per endpoint
- Track trends over test duration
- Compare against baseline

**Error Metrics:**
- HTTP status codes (2xx, 4xx, 5xx) distribution
- Error rate per endpoint
- Error messages and stack traces

**Infrastructure Metrics:**
- Pod CPU and Memory usage
- Database connection pool utilization
- Redis memory usage and eviction rate
- Kafka consumer lag per topic
- Disk I/O and network throughput

**Application Metrics:**
- Active user sessions
- Transaction throughput (TPS)
- Cache hit/miss ratio
- Database query duration
- Kafka message processing latency

### Load Test Failure Actions

**If load test fails:**
1. Capture full metrics snapshot
2. Analyze bottleneck (DB, CPU, memory, network)
3. Implement fix (scale resources, optimize code, add caching)
4. Re-run failed scenario
5. Do NOT proceed to production until passing

---

## Deployment Strategy & Rollback Plan

### Deployment Approach: Blue-Green with Gradual Rollout

**Why Blue-Green?**
- Instant rollback capability (< 5 minutes)
- Zero downtime deployment
- Full pre-production validation
- Minimize blast radius

### Environments

**Blue Environment (Staging):**
- Fully tested, stable build
- All 200+ tests passing
- Load test validated
- Keeps running for 24 hours post-deployment

**Green Environment (Production):**
- Receives production traffic
- Identical configuration to Blue
- Database migrations applied first
- DNS points here after validation

### Pre-Deployment Checklist (Day Before Launch)

**Code & Testing:**
- ✅ All 200+ tests passing in staging
- ✅ Load test completed successfully (all 4 scenarios)
- ✅ Penetration test passed (no tenant isolation breaches)
- ✅ Code freeze in effect (no new changes)
- ✅ Git tag created for production release

**Infrastructure:**
- ✅ Database migrations tested and reversible
- ✅ Database backup completed
- ✅ All environment variables configured in production secrets
- ✅ SSL certificates valid (not expiring in next 30 days)
- ✅ DNS records prepared (not yet pointing to production)
- ✅ ArgoCD configured for production sync

**Monitoring & Support:**
- ✅ Grafana dashboards configured
- ✅ Alert rules tested (PagerDuty/Opsgenie)
- ✅ On-call rotation assigned (2 engineers for first week)
- ✅ Support team trained on new features
- ✅ Runbooks updated with common issues
- ✅ Communication plan ready (user notifications)

### Deployment Day Timeline (Go-Live)

**Hour 0-1: Deploy Backend Services**

**Step 1: Database Migrations (T+0:00)**
- Take final database backup
- Run migrations on production database
- Verify migrations succeeded
- Test rollback migrations on backup copy

**Step 2: Deploy Microservices (T+0:15)**
- ArgoCD sync all 13 services to production
- Wait for all pods to reach Ready state
- Check pod logs for startup errors
- Verify health check endpoints returning 200 OK

**Step 3: Smoke Tests (T+0:30)**
- Run automated smoke test suite against production APIs
- Test critical paths: auth, player creation, deposit, game launch
- Verify tenant isolation working
- Check Kafka consumers are running

**Hour 1-2: Deploy Frontend Applications**

**Step 1: Deploy Admin Portal (T+1:00)**
- Deploy to production
- Verify build artifacts loaded
- Test login with test admin account
- Verify API connectivity

**Step 2: Deploy Player Portal (T+1:15)**
- Deploy to production
- Verify build artifacts loaded
- Test player registration and login
- Verify game integration working

**Step 3: Deploy Affiliator Portal (T+1:30)**
- Deploy to production
- Verify build artifacts loaded
- Test affiliate login and dashboard
- Verify commission tracking

**Hour 2-3: Gradual Traffic Rollout**

**Phase 1: Internal Users (T+2:00)**
- Update DNS for admin portal to production
- Notify internal team to test
- Monitor for 15 minutes
- Verify: no errors, response times normal

**Phase 2: Limited Beta Users (T+2:15)** *(if available)*
- Enable player portal for beta testers only
- Monitor for 15 minutes
- Verify: registration working, deposits processing, games launching

**Phase 3: Affiliate Portal (T+2:30)**
- Enable affiliator portal for beta affiliates
- Monitor for 15 minutes
- Verify: tracking working, referrals counted

**Phase 4: Full Production Traffic (T+2:45)**
- Update all DNS records to production
- Announce launch to users
- Monitor dashboards continuously

### Automated Rollback Triggers

System automatically initiates rollback if ANY of these occur:

**Critical Triggers (Immediate Rollback):**
- Error rate > 5% on any critical endpoint
- ANY tenant isolation breach detected in logs
- Database connection failures > 50% of attempts
- Pod crash loop (> 3 restarts in 10 minutes)

**Warning Triggers (Manual Review Required):**
- P95 response time > 2x baseline (> 600ms for API)
- Error rate > 2% on non-critical endpoints
- Kafka consumer lag > 10,000 messages
- Memory usage > 90% on any pod

### Rollback Procedure (< 5 Minutes)

**Step 1: Stop New Deployments (T+0:00)**
- Pause ArgoCD auto-sync
- Prevent any new changes

**Step 2: Revert Application Code (T+0:30)**
- ArgoCD: sync to previous git commit tag
- Wait for pods to roll back
- Verify health checks passing

**Step 3: Revert Database (T+1:00)** *(only if migrations ran)*
- Run rollback migrations
- Or restore from backup (slower, last resort)

**Step 4: Update DNS (T+2:00)** *(if needed)*
- Point DNS back to staging/blue environment
- Wait for DNS propagation (TTL: 60 seconds)

**Step 5: Notify Users (T+3:00)**
- Send maintenance notification
- Provide status update timeline
- Acknowledge the issue

**Step 6: Post-Mortem (Within 24 hours)**
- Root cause analysis
- Document what went wrong
- Plan fix and re-deployment

---

## Monitoring, Alerting & Post-Launch Support

### Monitoring Infrastructure

**Tools Already in Place:**
- Prometheus (metrics collection)
- Grafana (visualization)
- Azure Monitor (cloud infrastructure)
- Application Insights (APM)

### Critical Dashboards (Build in Week 6-7)

**Dashboard 1: Business Metrics (Executive View)**

Purpose: High-level KPIs for business stakeholders

**Panels:**
- Active users per tenant (last 5 min, 1 hour, 24 hours)
- New player registrations (by tenant, by hour)
- Transaction success rate per tenant (deposits, withdrawals)
- Game session metrics:
  - Average session duration
  - Session completion rate
  - Unique games played
- Bonus metrics:
  - Bonuses claimed vs forfeited
  - Wagering requirement completion rate
  - Bonus cost per tenant
- Affiliate metrics:
  - Conversion rate (referral → registration → deposit)
  - Commission payouts by affiliate tier

**Dashboard 2: System Health (Operations View)**

Purpose: Technical health for engineers on-call

**Panels:**
- API response times (P50, P95, P99) per service
- Error rate per endpoint (last 5min, 1h, 24h)
- Request throughput (requests/sec) per service
- Database metrics:
  - Connection pool utilization
  - Query duration (P95, P99)
  - Slow query count (> 1 second)
- Kafka metrics:
  - Consumer lag per topic
  - Message processing rate
  - DLQ message count
- Pod metrics:
  - CPU usage per service
  - Memory usage per service
  - Pod restart count
  - Pod status (running/pending/failed)
- Redis metrics:
  - Cache hit ratio
  - Memory usage
  - Eviction rate
  - Connection count

**Dashboard 3: Security & Tenant Isolation (Security View)**

Purpose: Detect security incidents and tenant breaches

**Panels:**
- Failed authentication attempts (by tenant, by IP)
- Cross-tenant access attempts (should be ZERO):
  - Logged when user tries to access different tenant's data
  - Includes: user ID, target tenant, endpoint, timestamp
- Rate limiting triggers:
  - IP addresses hitting rate limits
  - User accounts hitting rate limits
- Suspicious activity patterns:
  - Multiple failed logins from same IP
  - Unusual geographic access patterns
  - Rapid succession of API calls (potential bot)
- JWT token anomalies:
  - Expired token usage attempts
  - Invalid signature attempts
  - Missing tenantId claims
- SQL injection attempts (detected by WAF)
- XSS attempts (detected by WAF)

### Alert Rules Configuration

**Alert Severity Levels:**

**P0 - Critical (Immediate Wake-Up Call)**
- Triggers: Phone call + SMS + Slack + PagerDuty
- Response SLA: 5 minutes
- Escalation: After 10 minutes, escalate to secondary on-call

**P1 - High (Alert Within 15 Minutes)**
- Triggers: Slack + PagerDuty notification
- Response SLA: 15 minutes
- Escalation: After 30 minutes, escalate to manager

**P2 - Medium (Alert Within 1 Hour)**
- Triggers: Slack notification only
- Response SLA: 1 hour
- Escalation: After 2 hours, create Jira ticket

**Alert Rules:**

**P0 Alerts:**
- **Tenant Isolation Breach**: ANY cross-tenant access attempt succeeds
  - Query: `sum(cross_tenant_access_success) > 0`
  - Action: Immediate investigation, potential rollback
- **Database Down**: All database connections failing
  - Query: `up{job="postgres"} == 0`
  - Action: Check Azure Database health, failover if needed
- **Critical Endpoint Failure**: Error rate > 10% on login/deposit/game launch
  - Query: `rate(http_requests_total{status=~"5..", endpoint=~"login|deposit|game"}[5m]) > 0.1`
  - Action: Check service logs, consider rollback
- **All Pods Crashed**: Zero healthy pods in a critical service
  - Query: `sum(kube_pod_status_phase{phase="Running"}) by (service) == 0`
  - Action: Check pod logs, redeploy if needed

**P1 Alerts:**
- **High Error Rate**: Error rate > 5% on any endpoint
  - Query: `rate(http_requests_total{status=~"5.."}[5m]) > 0.05`
- **Slow Response Time**: P95 > 1000ms on critical endpoints
  - Query: `histogram_quantile(0.95, http_request_duration_ms) > 1000`
- **Kafka Consumer Lag**: Lag > 10,000 messages
  - Query: `kafka_consumer_lag > 10000`
- **Memory Pressure**: Memory usage > 90% on any pod
  - Query: `container_memory_usage_bytes / container_memory_limit_bytes > 0.9`
- **Failed Payments**: Payment webhook failure rate > 5%
  - Query: `rate(payment_webhook_failures[5m]) > 0.05`

**P2 Alerts:**
- **Moderate Error Rate**: Error rate > 2% on non-critical endpoints
- **Disk Usage High**: Disk usage > 80%
  - Query: `node_filesystem_avail_bytes / node_filesystem_size_bytes < 0.2`
- **Certificate Expiring Soon**: SSL certificate expires in < 7 days
  - Query: `ssl_cert_expiry_days < 7`
- **Low Cache Hit Ratio**: Redis hit ratio < 60%
  - Query: `redis_hit_rate < 0.6`

### Post-Launch Support Plan

**Week 1 Post-Launch: Hypercare Mode**

**Coverage:**
- 24/7 on-call rotation
- 2-person coverage (primary + secondary)
- Dedicated war room Slack channel
- Daily standup at 9 AM to review metrics

**Activities:**
- Monitor dashboards every 2 hours
- Review all alerts (even resolved ones)
- Proactive log scanning for errors
- User feedback triage

**Deployment Policy:**
- Hotfix deployment window: Anytime (emergencies only)
- Approval required: 2 engineers + manager
- Rollback plan mandatory for every hotfix

**Success Metrics:**
- System uptime > 99% (allow for 1.68 hours downtime in first week)
- P95 response time within targets
- Zero critical (P0) incidents
- Zero tenant isolation breaches

**Week 2-4 Post-Launch: Stabilization**

**Coverage:**
- Business hours on-call (8 AM - 8 PM local time)
- Single-person coverage
- Slack monitoring during off-hours

**Activities:**
- Monitor dashboards every 4 hours
- Review P0/P1 alerts only
- Weekly metrics review meeting
- User feedback incorporated into backlog

**Deployment Policy:**
- Scheduled hotfix windows: Tuesday/Thursday evenings (7-9 PM)
- Approval required: 1 engineer + manager
- Change advisory board review for non-hotfixes

**Success Metrics:**
- System uptime > 99.5% (allow for 0.84 hours downtime per week)
- P95 response time < 300ms
- Error rate < 1% across all endpoints
- User-reported critical bugs < 5 per week

**Week 5+ Post-Launch: Normal Operations**

**Coverage:**
- Business hours on-call rotation
- Escalation path for emergencies

**Activities:**
- Dashboard review once daily
- Weekly production health review
- Monthly performance optimization sprint

**Deployment Policy:**
- Regular release cadence: Every 2 weeks
- Standard change approval process
- Maintenance windows: Sunday 2-4 AM (lowest traffic)

**Success Metrics:**
- System uptime > 99.9% (target: 99.95%)
- All performance targets met consistently
- User satisfaction score > 4.0/5.0
- Mean time to recovery (MTTR) < 1 hour

### Post-Launch Success Metrics (30-Day Targets)

**Reliability:**
- Overall uptime: > 99.5% (allow 3.6 hours downtime in 30 days)
- Zero data loss incidents
- Zero tenant isolation breaches
- Successful disaster recovery test performed

**Performance:**
- P95 API response time: < 300ms
- P95 game callback: < 50ms
- P95 payment webhook: < 200ms
- Database query P95: < 100ms
- Cache hit ratio: > 80%

**Quality:**
- Production error rate: < 1%
- Critical bugs (P0): 0
- High priority bugs (P1): < 5
- User-reported bugs: < 20

**Security:**
- Zero security incidents
- Zero failed security audits
- All vulnerabilities patched within SLA
- No unauthorized access attempts succeeded

---

## Risk Register & Mitigation

### High Risks

**Risk 1: Timeline Slippage**
- **Probability**: Medium
- **Impact**: High (missed business deadlines)
- **Mitigation**:
  - Weekly milestone gates with go/no-go criteria
  - Buffer time in week 8 for unexpected issues
  - Parallel track execution to minimize dependencies
- **Contingency**: Delay launch by 2 weeks if Week 6 checkpoint fails

**Risk 2: Tenant Isolation Breach in Production**
- **Probability**: Low (if testing is thorough)
- **Impact**: Critical (data breach, regulatory penalties, business failure)
- **Mitigation**:
  - 30 automated tenant isolation tests
  - Penetration testing in week 7-8
  - Real-time monitoring for cross-tenant access
  - Automated rollback on breach detection
- **Contingency**: Immediate production rollback, full security audit

**Risk 3: Integration Issues Not Fully Resolved**
- **Probability**: Medium
- **Impact**: High (poor user experience, data inconsistencies)
- **Mitigation**:
  - Dedicated backend lead on Track 2 full-time
  - 60 integration tests covering all service interactions
  - Week 4 and Week 6 checkpoints validate fixes
- **Contingency**: Extend timeline to week 10 if Week 6 shows unresolved issues

**Risk 4: Performance Doesn't Meet Targets**
- **Probability**: Medium
- **Impact**: High (poor user experience, potential outages under load)
- **Mitigation**:
  - Load testing in week 7-8 with 4 progressive scenarios
  - HPA configured to scale automatically
  - Circuit breaker patterns prevent cascade failures
- **Contingency**: Scale infrastructure (upgrade DB tier, add pods), retest

### Medium Risks

**Risk 5: Inadequate Test Coverage**
- **Probability**: Low (200+ tests planned)
- **Impact**: Medium (bugs slip to production, more hotfixes needed)
- **Mitigation**:
  - Clear test targets (120 unit, 60 integration, 30 E2E)
  - Dedicated test engineer on Track 3
  - Code coverage tracking (target: 70%+)
- **Contingency**: Extend hypercare period to 2 weeks, add more QA resources post-launch

**Risk 6: Database Migration Failure**
- **Probability**: Low
- **Impact**: High (production downtime)
- **Mitigation**:
  - Test migrations in staging first
  - Verify rollback migrations work
  - Full database backup before migration
  - Dry-run in blue environment before production
- **Contingency**: Restore from backup, delay launch

**Risk 7: Team Burnout (Aggressive Timeline)**
- **Probability**: Medium
- **Impact**: Medium (quality suffers, team morale drops)
- **Mitigation**:
  - Clear workload distribution across 3-5 people
  - Parallel tracks minimize blocking/waiting
  - No weekend work required (except launch day)
  - Post-launch comp time for hypercare week
- **Contingency**: Bring in contractors for specific tasks, extend timeline

### Low Risks

**Risk 8: Third-Party Service Outage (Payment Provider, Game Provider)**
- **Probability**: Low
- **Impact**: Medium (degraded functionality, but not full outage)
- **Mitigation**:
  - Circuit breaker patterns for all external APIs
  - Fallback mechanisms where possible
  - Status page monitoring for critical providers
- **Contingency**: Manual workarounds, communicate to users

---

## Success Criteria Summary

### Week 8 Production Readiness Criteria

**All criteria must be met to launch:**

**Testing:**
- ✅ 200+ tests passing (120 unit + 60 integration + 30 E2E)
- ✅ Test pass rate > 95%
- ✅ Code coverage > 70% on critical paths

**Multi-Tenant Isolation:**
- ✅ 30 tenant isolation tests passing
- ✅ Penetration test passed with zero breaches
- ✅ 3-tenant test data operational in staging

**Integration Stability:**
- ✅ All service integrations documented
- ✅ Tenant context propagation working (standardized headers)
- ✅ Kafka DLQ and retry logic implemented
- ✅ Database connection pooling configured and stable

**Performance:**
- ✅ Load test passed: 100+ concurrent users
- ✅ P95 API < 300ms, game callbacks < 50ms, payment webhooks < 200ms
- ✅ Error rate < 1% under load
- ✅ Autoscaling working correctly

**Security:**
- ✅ Security audit completed
- ✅ Critical vulnerabilities fixed
- ✅ Auth flows working for all 3 portals
- ✅ RBAC enforced across all endpoints

**Infrastructure:**
- ✅ Blue-green deployment configured
- ✅ Rollback procedure tested
- ✅ Monitoring dashboards operational
- ✅ Alert rules configured and tested

**Documentation:**
- ✅ Runbooks updated
- ✅ Support team trained
- ✅ Rollback plan documented
- ✅ Post-launch metrics defined

### 30-Day Post-Launch Success Criteria

**Reliability:**
- System uptime > 99.5%
- Zero tenant isolation breaches
- Zero data loss incidents

**Performance:**
- P95 API response time < 300ms
- Error rate < 1%
- All performance targets met

**Quality:**
- Critical bugs (P0): 0
- High priority bugs (P1): < 5 total
- User-reported bugs: < 20 total

**Security:**
- Zero security incidents
- All vulnerabilities patched within SLA

---

## Appendix: Key Artifacts

### Documents to Create

**Week 2:**
- Service Integration Map (Mermaid diagram)
- Critical User Journeys Document (15-20 journeys defined)
- Multi-Tenant Test Data Schema

**Week 4:**
- Tenant Context Middleware Documentation
- Integration Test Suite Report (tests + coverage)
- Security Audit Report (findings + remediation plan)

**Week 6:**
- Load Test Plan (scenarios + success criteria)
- Monitoring Dashboard Screenshots
- Alert Runbook (what each alert means + how to respond)

**Week 8:**
- Production Deployment Checklist
- Rollback Procedure Document
- Post-Launch Support Runbook
- 30-Day Success Metrics Baseline

### Code Artifacts

**Shared Libraries:**
- `@nexusgames/tenant-context` (middleware package)
- Kafka DLQ consumer utilities
- Database health check utilities
- Load test scripts (k6)

**Test Suites:**
- Integration test suite (60 tests)
- E2E test suite (30 tests, Playwright)
- Tenant isolation test suite (30 tests)
- Load test scenarios (4 scenarios)

**Infrastructure as Code:**
- ArgoCD application manifests (production)
- Kubernetes HPA configurations
- Prometheus alert rules
- Grafana dashboard JSON exports

---

## Next Steps

1. **Review and approve this design** with stakeholders
2. **Create implementation plan** (detailed task breakdown using superpowers:writing-plans)
3. **Set up git worktree** for isolated development (superpowers:using-git-worktrees)
4. **Assign team members** to Track 1, 2, and 3
5. **Kick off Week 1** with team alignment meeting

---

**Document Owner**: Production Readiness Team
**Approved By**: [Pending]
**Approval Date**: [Pending]
**Next Review Date**: Weekly during execution
