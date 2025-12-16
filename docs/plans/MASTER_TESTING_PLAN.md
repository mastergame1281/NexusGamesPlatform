# NexusGamesPlatform - Master Testing & Implementation Plan
**Created:** 2025-12-16
**Execution Method:** Subagent-Driven Development with Code Review Checkpoints
**Reference Document:** COMPREHENSIVE_PLATFORM_OVERVIEW.md

---

## EXECUTIVE SUMMARY

This is a comprehensive testing plan for validating all features in the NexusGamesPlatform staging environment before production deployment. The plan is organized by team (Backend, Frontend) with specific, actionable test cases for each service.

**Plan Execution:** Each task will be executed by a fresh subagent with code review checkpoints between tasks.

---

## PART 1: BACKEND TEAM - TESTING ROADMAP

### Phase 1: Critical Path Authentication & Security (Week 1)

#### Task 1.1: Auth Service - Multi-Tenant JWT & Token Management
**Scope:** Verify centralized authentication across all user types
**Tests Required:**
- Player registration & login with email verification
- Affiliate registration & login
- Admin (super admin & tenant admin) login flows
- Token generation, refresh, and expiration
- JWT payload validation (sub, email, type, tenantId, roles, permissions)
- Service-to-service token validation (X-Internal-Api-Key)
- OAuth integration (Google, Facebook) - if implemented
- SAML integration - if implemented
- MFA setup (TOTP) and verification
- Cross-tenant access prevention (security critical)
- Session management & logout with token invalidation

**Success Criteria:**
- All 11 test cases pass
- No cross-tenant token access possible
- Token refresh works correctly with exponential backoff
- Service tokens properly validated

**Files to Verify:**
- `agents/auth-service/src/modules/auth/`
- `agents/auth-service/src/internal/internal.controller.ts`

---

#### Task 1.2: Tenant Isolation & Multi-Tenancy Guards
**Scope:** Verify tenant context resolution and isolation across all services
**Tests Required:**
- Subdomain-based tenant detection (sports-bet.admin.staging.nexusgames.xyz)
- Header-based tenant context (X-Tenant-ID, X-Tenant-Slug)
- Custom domain lookup and routing
- TenantGuard enforcement (super admin vs tenant admin access)
- TenantScope decorator filtering
- Super admin access all tenants (or null for filtered view)
- Tenant admin locked to their tenantId (cannot switch)
- Cross-tenant query prevention (data isolation)
- Tenant-scoped query results verification

**Success Criteria:**
- All 9 test cases pass
- Zero cross-tenant data leakage
- TenantGuard properly enforces role-based scoping
- Tenant context correctly resolved from multiple sources

**Files to Verify:**
- `agents/gammatrix-core/src/middleware/tenant-resolver.middleware.ts`
- `agents/gammatrix-core/src/common/guards/tenant.guard.ts`
- `agents/gammatrix-core/src/common/decorators/tenant-scope.decorator.ts`

---

### Phase 2: Payment & Financial (Week 1-2)

#### Task 2.1: Money Matrix - Multi-Provider Payment Processing
**Scope:** Verify payment processing with multiple providers and failover
**Tests Required:**
- Deposit with Stripe (primary provider) - success path
- Deposit with PayPal (secondary provider) - fallback path
- Deposit with Crypto (tertiary provider) - cascade test
- Withdrawal processing and approval workflow
- Transaction fee calculation accuracy
- Multi-currency conversion validation
- Fraud scoring (ML-based 0-100 scale)
  - Velocity checks (max deposits per 24h)
  - Device fingerprinting
  - IP geolocation consistency
  - Amount pattern anomalies
- KYC verification enforcement (3 tiers)
- AML checks and SAR generation
- Automated daily reconciliation
- Transaction cancellation workflow
- Provider failover (when primary provider fails, cascade to secondary)
- Provider health check and circuit breaker

**Success Criteria:**
- All 14 test cases pass
- Payment processing >95% success rate with single provider
- Cascading failover works correctly
- Fraud detection accuracy >90%
- Daily reconciliation 100% accurate
- Zero payment data breaches (PCI compliance)

**Files to Verify:**
- `agents/money-matrix/src/modules/transactions/`
- `agents/money-matrix/src/modules/providers/`
- `agents/money-matrix/src/modules/fraud/`

---

#### Task 2.2: GamMatrix Core - Wallet & Transaction Management
**Scope:** Verify player wallets, balances, and transaction accuracy
**Tests Required:**
- Wallet creation on player registration
- Balance accuracy after deposit
- Balance accuracy after withdrawal
- Balance accuracy after bonus allocation (reserve)
- Balance accuracy after bonus completion (release)
- Multi-currency wallet support
- Transaction history retrieval and accuracy
- Reserve/release funds for bonuses (double-spend prevention)
- Insufficient balance prevention (critical)
- Transaction rollback on failure
- Concurrent transaction handling (race condition prevention)
- Wallet reconciliation reports

**Success Criteria:**
- All 12 test cases pass
- Balance calculations 100% accurate
- Zero balance discrepancies after transactions
- No race conditions with concurrent transactions
- All transactions properly logged and audited

**Files to Verify:**
- `agents/gammatrix-core/src/modules/wallet/`
- `agents/gammatrix-core/src/modules/transaction/`

---

### Phase 3: Bonuses & Gamification (Week 2)

#### Task 3.1: Bonus Engine - Bonus Campaigns & Claiming
**Scope:** Verify bonus creation, claiming, and validation
**Tests Required:**
- Create bonus campaign (all 10 bonus types)
- Bonus eligibility checks per player
- Player bonus claiming workflow
- Bonus expiration handling
- Bonus status transitions (PENDING → ACTIVE → COMPLETED/EXPIRED)
- Wagering requirement calculation
- Game contribution rates validation (slot 100%, table 50%, etc.)
- Negative carryover support (wagering across multiple bonuses)
- Bonus cap enforcement per player
- Abuse detection and flagging
- A/B testing variant assignment
- Campaign audience segmentation

**Success Criteria:**
- All 12 test cases pass
- Wagering calculations 100% accurate
- Abuse detection catches >95% of fraudulent claims
- A/B testing properly randomizes variants
- No bonus double-claiming possible

**Files to Verify:**
- `agents/bonus-engine/src/modules/bonus/`
- `agents/bonus-engine/src/modules/wagering/`

---

#### Task 3.2: Bonus Engine - Gamification (Achievements & Leaderboards)
**Scope:** Verify achievement system and leaderboards
**Tests Required:**
- Achievement unlock triggers
- Achievement rarity levels (common, rare, epic, legendary)
- Leaderboard ranking accuracy (daily, weekly, monthly)
- Leaderboard tie-breaking logic
- Player level progression (1-100)
- Loyalty tier advancement (Bronze → Platinum)
- Loyalty tier benefits application
- Real-time points calculation
- Player achievement display
- Leaderboard reset on schedule (daily, weekly, monthly)

**Success Criteria:**
- All 10 test cases pass
- Leaderboard rankings 100% accurate
- Achievement unlock logic verified
- Level progression properly tracked
- No duplicate entries in leaderboards

**Files to Verify:**
- `agents/bonus-engine/src/modules/achievement/`
- `agents/bonus-engine/src/modules/leaderboard/`
- `agents/bonus-engine/src/modules/loyalty/`

---

### Phase 4: Compliance & Responsible Gaming (Week 2)

#### Task 4.1: Responsible Gaming - Limits & Self-Exclusion
**Scope:** Verify responsible gaming controls enforcement
**Tests Required:**
- Set deposit limit (daily, weekly, monthly)
- Deposit limit enforcement (reject over-limit deposits)
- Set loss limit (daily, weekly, monthly)
- Loss limit tracking and enforcement
- Session duration limit enforcement
- Bet amount limit enforcement
- Self-exclusion request and approval
- Self-exclusion status enforcement (no play allowed)
- Self-exclusion reversal after cooldown (24h to 6 months)
- Time-out (temporary disable) functionality
- GAMSTOP integration (UK voluntary exclusion)
- Reality checks at intervals (1h, 2h, 4h)

**Success Criteria:**
- All 12 test cases pass
- Limits enforced 100% (zero bypass possible)
- Self-exclusion completely prevents play
- GAMSTOP integration verified
- Reality checks trigger at correct times

**Files to Verify:**
- `agents/gammatrix-core/src/modules/responsible-gaming/`
- `agents/gammatrix-core/src/modules/self-exclusion/`

---

#### Task 4.2: KYC/AML - Document Verification & Fraud Prevention
**Scope:** Verify Know-Your-Customer and Anti-Money-Laundering processes
**Tests Required:**
- KYC Tier 1 (Basic): Email verification, age check, country validation
- KYC Tier 2 (Intermediate): Government ID, address, proof of funds
- KYC Tier 3 (Advanced): Video KYC, face matching, EDD, PEP/Sanctions
- Document upload and verification
- Automated document scanning (if implemented)
- Manual review workflow
- KYC status transitions (PENDING → REVIEWING → VERIFIED/REJECTED)
- AML risk scoring
- PEP/Sanctions list checking (monthly update)
- SAR (Suspicious Activity Report) generation
- Enhanced Due Diligence (EDD) for high-risk accounts

**Success Criteria:**
- All 11 test cases pass
- KYC verification >95% accuracy
- AML scoring properly identifies risk tiers
- PEP/Sanctions checks up to date
- SAR generation automatic and accurate

**Files to Verify:**
- `agents/auth-service/src/modules/kyc/`
- `agents/money-matrix/src/modules/aml/`

---

### Phase 5: Game Integration (Week 3)

#### Task 5.1: Casino Engine - Game Launching & Session Management
**Scope:** Verify game aggregation and launch functionality
**Tests Required:**
- Load game catalog (30,000+ games)
- Game search and filtering
- Game metadata accuracy
- Game session creation
- Seamless wallet integration (game session → wallet credit/debit)
- Game round settlement
- Free spins allocation and tracking
- Demo mode (play for fun)
- Game session timeout handling
- Provider event webhook processing
- Game launch URL generation
- Multi-provider game availability

**Success Criteria:**
- All 12 test cases pass
- Game catalog loads in <2 seconds
- Game sessions created reliably
- Seamless wallet balance updates accurate
- No game launch failures (resolve Evolution game sync issue)
- Provider webhooks processed correctly

**Files to Verify:**
- `agents/casino-engine/src/modules/game/`
- `agents/casino-engine/src/modules/session/`
- `agents/casino-engine/src/modules/free-round/`

**BLOCKER:** Resolve Evolution game sync issue (Task 1.1 from Known Issues)

---

#### Task 5.2: Casino Engine - Provider Integration (Evolution, Pragmatic, NetEnt)
**Scope:** Verify all major game provider integrations
**Tests Required:**
- Evolution Gaming integration (live games)
- Pragmatic Play integration (slots)
- NetEnt integration (slots/tables)
- Play'n GO integration
- Push Gaming integration
- Hacksaw Gaming integration
- Provider session state tracking
- Provider round result processing
- Multi-currency provider support
- Provider downtime handling (circuit breaker)
- Provider rate limiting
- Provider API key rotation

**Success Criteria:**
- All 6 major providers accessible
- Game launches succeed >99% of the time
- Provider session states tracked accurately
- Zero game result discrepancies
- Fallback provider works when primary fails

**Files to Verify:**
- `agents/casino-engine/src/modules/provider/`
- `agents/aggregator-integration/`

---

### Phase 6: Affiliate System (Week 3)

#### Task 6.1: Partner Matrix - Affiliate Management & Commissions
**Scope:** Verify affiliate registration, hierarchy, and commission calculation
**Tests Required:**
- Affiliate registration workflow
- Affiliate KYC verification
- Affiliate account approval/rejection
- Affiliate hierarchy (master → agent → affiliate)
- Affiliate downline visualization
- Commission deal creation (Revenue Share, CPA, Hybrid, Turnover)
- Commission calculation accuracy (all 4 models)
- Commission payment processing
- Commission settlement (monthly/weekly)
- Affiliate performance reporting
- Fraud prevention (click fraud, conversion fraud)
- Marketing material library access

**Success Criteria:**
- All 12 test cases pass
- Commission calculations 100% accurate
- Affiliate hierarchy properly tracked
- Fraud detection prevents >95% of fraudulent clicks
- Payment settlement completed reliably

**Files to Verify:**
- `agents/partner-matrix/src/modules/affiliate/`
- `agents/partner-matrix/src/modules/commission/`

---

#### Task 6.2: Partner Matrix - Tracking & Attribution
**Scope:** Verify click tracking and player attribution accuracy
**Tests Required:**
- Click tracking (affiliate → player conversion)
- Click ID generation and uniqueness
- Player attribution (30-day window)
- Multi-click attribution logic (last-click vs first-click)
- Impression tracking
- Registration tracking from affiliate link
- Deposit tracking from affiliate players
- Commission attribution accuracy
- Fraud prevention (IP spoofing, bot clicks)
- Tracking link expiration
- Network lag handling (async click logging)

**Success Criteria:**
- All 10 test cases pass
- Click tracking >99% accurate
- Attribution delay <100ms
- Zero duplicate click logging
- Fraud prevention catches suspicious patterns

**Files to Verify:**
- `agents/partner-matrix/src/modules/tracking/`
- `agents/partner-matrix/src/modules/attribution/`

---

### Phase 7: Infrastructure & Operations (Week 3-4)

#### Task 7.1: Data Hub & Kafka Event Streaming
**Scope:** Verify real-time event streaming and data pipeline
**Tests Required:**
- Kafka cluster health (3-node, all in sync)
- Event topic creation (game events, transaction events, etc.)
- Event publishing (games → data-hub → kafka)
- Event consumption reliability
- Schema validation (Avro/JSON schemas)
- Event ordering guarantee
- Dead-letter queue handling (poison messages)
- Event replay capability
- Stream processing (real-time analytics)
- Storage in data lake (MinIO/parquet)
- Event latency (<100ms p99)
- Event deduplication

**Success Criteria:**
- All 12 test cases pass
- Kafka operates reliably with 3-node setup
- Events processed >99.99% without loss
- Event latency <100ms p99
- Data lake properly partitioned by date
- Stream processing produces accurate results

**Files to Verify:**
- `agents/data-hub/src/`
- Docker compose: Kafka, Schema Registry, MinIO

---

#### Task 7.2: Monitoring & Observability (Jaeger, Prometheus)
**Scope:** Verify distributed tracing and metrics collection
**Tests Required:**
- Jaeger trace collection (request spans)
- Trace correlation across services
- Trace latency visibility
- Service dependency mapping
- Prometheus metrics collection
- Custom application metrics
- Alert thresholds configuration
- Grafana dashboard accuracy
- Log aggregation (all services)
- Error rate tracking
- Performance metrics (p50, p95, p99 latencies)

**Success Criteria:**
- All 11 test cases pass
- Distributed traces show complete request path
- Metrics collected from all services
- Grafana dashboards display accurate data
- No missing traces or metrics
- Alerting triggers correctly on anomalies

**Files to Verify:**
- Infrastructure: Jaeger, Prometheus, Grafana configs
- Kong gateway: tracing headers

---

---

## PART 2: FRONTEND TEAM - TESTING ROADMAP

### Frontend Testing Stack
**Primary Tools:**
- **Chrome DevTools MCP** - Browser automation, DOM inspection, network monitoring
- **Playwright** - E2E test framework (integrated with Chrome DevTools MCP)
- **Chrome/Chromium** - Test browser via Chrome DevTools Protocol (CDP)
- **TypeScript** - Test code language

**Advantages of Chrome DevTools MCP:**
- Direct access to Chrome DevTools Protocol (CDP) for advanced debugging
- Full DOM inspection and manipulation during tests
- Network request/response monitoring
- Performance metrics (Core Web Vitals, page load times)
- Browser console access (error logging, debugging)
- Local storage/session storage inspection
- Screenshot and video recording on failures
- Accessibility testing via ARIA attributes

**Test Execution Method:**
1. Use Chrome DevTools MCP to launch Chrome instances
2. Navigate to frontend URLs (admin portal, player portal, affiliate portal)
3. Interact with UI elements using CDP
4. Verify page state and metrics using Chrome DevTools
5. Collect performance data and accessibility results
6. Record failures with screenshots/video

---

### Phase 1: Admin Portal (White Label Engine) - Week 1-2

#### Task 8.1: Admin Portal - Authentication & Multi-Tenancy
**Scope:** Verify super admin and tenant admin login and context switching
**Tests Required:**
- Super admin login (admin.staging.nexusgames.xyz)
- Tenant admin login (sports-bet.admin.staging.nexusgames.xyz)
- Admin JWT validation
- Token refresh flow
- Logout and token clearing
- Super admin tenant switching via UI dropdown
- Tenant admin context locked to their tenant
- Subdomain-based auto-tenant-detection
- Cross-tenant access prevention (security)
- Session persistence on page refresh
- Token expiration and re-login prompt

**Success Criteria:**
- All 11 test cases pass
- Zero cross-tenant access
- Super admin can switch tenants seamlessly
- Tenant admin cannot switch contexts
- Session state preserved correctly

**Test File:** `tests/e2e/admin-portal-auth.test.ts`
**Tools:** Chrome DevTools MCP, Playwright
**Browser:** Chrome/Chromium via Chrome DevTools Protocol

---

#### Task 8.2: Admin Portal - Tenant Management
**Scope:** Verify CRUD operations for tenant management
**Tests Required:**
- List tenants (with pagination)
- Create tenant (form validation, database verification)
- Update tenant name/slug/configuration
- Change tenant status (ACTIVE → SUSPENDED → ACTIVE)
- Delete tenant (soft delete verification)
- View tenant details (all properties)
- Edit resource limits (players, API calls, storage)
- Edit jurisdiction settings
- Edit payment method configuration
- Bulk operations (if supported)

**Success Criteria:**
- All 10 test cases pass
- Tenant creation takes <5 seconds
- Updates reflect in UI immediately
- Status changes reflected in real-time
- No data loss on update/delete
- Pagination works correctly (50 items per page)

**Test File:** `tests/e2e/admin-portal-tenants.test.ts`

---

#### Task 8.3: Admin Portal - Theme & Branding
**Scope:** Verify theme customization and preview
**Tests Required:**
- Load theme editor
- Change primary color
- Change secondary color
- Upload logo image
- Upload favicon
- Update typography (font family, sizes)
- Add custom CSS
- Preview theme changes
- Save theme configuration
- Rollback to default theme
- Multi-brand theme inheritance
- Theme application across portal

**Success Criteria:**
- All 11 test cases pass
- Color changes apply immediately in preview
- Logo/favicon upload succeeds
- Custom CSS properly scoped (no conflicts)
- Preview accurately reflects changes
- Theme persists after save
- No CSS injection vulnerabilities

**Test File:** `tests/e2e/admin-portal-theme.test.ts`

---

#### Task 8.4: Admin Portal - API Keys & Webhooks
**Scope:** Verify API key management and webhook configuration
**Tests Required:**
- Generate API key
- Display API key (show/hide toggle)
- Copy API key to clipboard
- List API keys with usage stats
- Update API key permissions
- Rotate API key (generate new, invalidate old)
- Delete API key
- Track API key usage (requests, latency, errors)
- Configure webhook (URL, event types)
- Test webhook (send test event)
- View webhook logs (delivery attempts, responses)
- Delete webhook

**Success Criteria:**
- All 12 test cases pass
- API key generation instant
- Webhook delivery <5 second latency
- Usage stats accurate
- Webhook logs retain 30 days of history
- Test webhook successfully delivers event
- Key rotation doesn't break active clients

**Test File:** `tests/e2e/admin-portal-api-keys.test.ts`

---

### Phase 2: Player Portal - Week 2-3

#### Task 9.1: Player Portal - Registration & KYC
**Scope:** Verify player registration and KYC workflow
**Tests Required:**
- Register new player (email, password, basic info)
- Email verification link (check inbox, click link)
- Account activation
- Set responsible gaming limits (optional)
- Upload KYC documents (ID, proof of address)
- Document verification status tracking
- KYC approval flow (Tier 1 → Tier 2 → Tier 3)
- KYC rejection with reason display
- Resubmit documents after rejection
- Two-factor authentication setup
- Account confirmation email

**Success Criteria:**
- All 10 test cases pass
- Registration <2 minutes start-to-finish
- Email verification email arrives <1 minute
- KYC submission <5 minutes
- Document verification status updates in real-time
- No player can play before email verification
- Account locked after failed MFA attempts

**Test File:** `tests/e2e/player-portal-registration.test.ts`

---

#### Task 9.2: Player Portal - Wallet & Payments
**Scope:** Verify deposit and withdrawal functionality
**Tests Required:**
- Display wallet balance (accurate)
- Deposit flow with Stripe (test card)
- Deposit flow with PayPal (test account)
- Deposit fee preview (accurate calculation)
- Deposit confirmation and balance update
- Transaction history display
- Withdrawal request form
- Withdrawal approval workflow (3-tier)
- Withdrawal fee calculation
- Multi-currency deposit/withdrawal
- Deposit limit enforcement (daily/weekly/monthly)
- Withdrawal limit enforcement
- Payment method management (saved cards)

**Success Criteria:**
- All 13 test cases pass
- Deposit succeeds in <30 seconds
- Withdrawal queued for processing
- Balance updates immediately after deposit
- Fee calculations 100% accurate
- Limits enforced (no over-limit deposits possible)
- Transaction history complete and accurate
- Payment methods securely stored (no card display)

**Test File:** `tests/e2e/player-portal-payments.test.ts`

**Prerequisite:** Task 2.1 (Payment Processing) completed and verified

---

#### Task 9.3: Player Portal - Game Launching
**Scope:** Verify game catalog and launching
**Tests Required:**
- Load game catalog (search <2s)
- Browse game categories
- Search games by name
- Filter games by provider/type
- Game details display
- Favorite/bookmark games
- Launch game (slot)
- Launch live game (Evolution)
- Demo mode (play for fun)
- Game session timeout (auto-close after inactivity)
- Return to lobby from game
- Game history display (recent plays)
- Balance update after game session

**Success Criteria:**
- All 13 test cases pass
- Game catalog loads <2 seconds
- Game launch <5 seconds
- Seamless wallet balance sync
- Game history accurate
- No game launch failures (Evolution sync completed)
- Demo games don't affect real balance
- Game session properly closes on timeout

**Test File:** `tests/e2e/player-portal-games.test.ts`

**Prerequisite:** Task 5.1 (Game Launching) completed

---

#### Task 9.4: Player Portal - Bonuses & Responsible Gaming
**Scope:** Verify bonus claiming and responsible gaming tools
**Tests Required:**
- View available bonuses
- Bonus eligibility check
- Claim bonus (automatic balance update)
- View claimed bonuses with wagering progress
- Complete wagering and claim bonus balance
- Bonus expiration handling
- Set deposit limits (daily/weekly/monthly)
- Deposit limit enforcement (reject over-limit)
- Set loss limits
- Set session duration limits
- Self-exclusion request
- Self-exclusion confirmation and enforcement
- View reality check reminders
- Verify game restrictions based on limits

**Success Criteria:**
- All 13 test cases pass
- Bonus claiming instant
- Wagering progress updates in real-time
- Limits enforced 100% (zero bypass)
- Self-exclusion prevents login
- Balance correctly reflects bonus allocation
- Reality checks display at correct intervals
- No games playable when limits exceeded

**Test File:** `tests/e2e/player-portal-bonuses.test.ts`

**Prerequisite:** Task 3.1 (Bonus System) and Task 4.1 (Responsible Gaming) completed

---

### Phase 3: Affiliate Portal Verification - Week 3

#### Task 10.1: Affiliate Portal - Dashboard & Metrics
**Scope:** Verify affiliate dashboard accuracy and real-time metrics
**Tests Required:**
- Load affiliate dashboard (<3 seconds verified)
- Display total earnings
- Display pending commissions
- Display paid commissions
- Display conversion metrics (clicks, registrations, deposits)
- Display affiliate code (with copy button)
- Generate tracking link (with copy button)
- Real-time metric updates
- Chart rendering (earnings trend)
- Time period selection (today/week/month)
- Export dashboard data (CSV/PDF)
- Mobile responsiveness verification

**Success Criteria:**
- All 12 test cases pass
- Dashboard load time <3 seconds (confirmed)
- Metrics accuracy 100%
- Real-time updates within 10 seconds
- Export generates valid file
- Mobile layout responsive and usable
- No console errors or warnings

**Test File:** `tests/e2e/affiliate-portal-dashboard.test.ts`

---

#### Task 10.2: Affiliate Portal - Network & Reporting
**Scope:** Verify network management and reporting features
**Tests Required:**
- View downline tree (hierarchical visualization)
- View downline player list
- View downline commissions
- Filter by time period (weekly/monthly)
- Commission history with detailed breakdown
- Player attribution display (conversion source)
- Marketing material library
- Banner preview and download
- Performance reports (daily/weekly/monthly)
- Compare periods (week-over-week, month-over-month)
- Export reports (CSV, PDF)
- Webhook notification testing

**Success Criteria:**
- All 12 test cases pass
- Downline tree renders correctly
- Commission history 100% accurate
- Report generation <10 seconds
- Export file contains complete data
- Period comparison calculations correct
- Marketing materials accessible and previewed

**Test File:** `tests/e2e/affiliate-portal-reporting.test.ts`

---

### Phase 4: Cross-Portal Integration - Week 4

#### Task 11.1: Multi-Portal Security & Isolation
**Scope:** Verify security between all three portals
**Tests Required:**
- Player token cannot access admin portal
- Player token cannot access affiliate portal
- Admin token cannot access player portal (with affiliate scope)
- Affiliate token cannot access admin/player portals
- Cross-origin requests properly blocked (CORS)
- API endpoints properly gated by user type
- Tenant isolation across portals
- Session isolation (concurrent logins)
- Token validation on all sensitive operations
- Permission checks on restricted endpoints

**Success Criteria:**
- All 10 test cases pass
- Zero cross-portal access
- All unauthorized requests blocked (401/403)
- CORS properly configured
- Session isolation verified
- No privilege escalation possible

**Test File:** `tests/e2e/multi-portal-security.test.ts`

---

#### Task 11.2: End-to-End Payment Flow (Full Cycle)
**Scope:** Verify complete payment flow across portals
**Tests Required:**
- Player deposits via player portal
- Money reaches player wallet
- Affiliate views deposit in reports
- Admin verifies transaction in admin portal
- Withdrawal request from player
- Approval in admin portal
- Payout to affiliate commission wallet
- All parties see consistent balance
- Reconciliation report accuracy
- Audit trail completeness

**Success Criteria:**
- All 10 test cases pass
- Deposit → wallet update <10 seconds
- Affiliate reports updated within 1 minute
- Withdrawal approval workflow completes in <5 minutes
- All balances consistent across portals
- Audit trail captures all operations

**Test File:** `tests/e2e/payment-flow-full-cycle.test.ts`

**Prerequisites:** All payment and portal tasks completed

---

---

## PART 3: INTEGRATION & INFRASTRUCTURE TESTING

### Phase 5: Service Integration - Week 4

#### Task 12.1: API Gateway - Routing & Rate Limiting
**Scope:** Verify Kong gateway functionality
**Tests Required:**
- Route /api/v1/auth/* → gammatrix-core (8001)
- Route /auth/* → auth-service (3000)
- Route /bonus/* → bonus-engine (3003)
- Route /money/* → money-matrix (3004)
- Route /casino/* → casino-engine (3006)
- Route /partner/* → partner-matrix (3002)
- Route /whitelabel/* → white-label-engine (3005)
- Rate limiting per API key (verify limits enforced)
- Request header passthrough (X-Tenant-ID, Authorization)
- Response header handling (CORS, Content-Type)
- Error response consistency
- Circuit breaker (service down handling)

**Success Criteria:**
- All 12 test cases pass
- Routing 100% accurate (requests go to correct service)
- Rate limiting enforced correctly
- No header loss during routing
- Consistent error responses
- Circuit breaker activates on service failure

**Test File:** `tests/e2e/api-gateway-routing.test.ts`

---

#### Task 12.2: Database & Kafka Persistence
**Scope:** Verify data persistence and event streaming
**Tests Required:**
- Data persists in PostgreSQL after insert
- Data retrieves correctly after restart
- Transactions properly committed
- Transactions properly rolled back on error
- Kafka events published and consumed reliably
- Event schema validation
- Dead-letter queue handling (poison messages)
- Event ordering guarantee (per partition)
- MinIO data lake storage (game events, transactions)
- Database backup (export all tables)
- Database restore (import backup)
- Data migration between environments

**Success Criteria:**
- All 12 test cases pass
- Zero data loss after restart
- Events processed 100% reliably
- Database backup/restore works correctly
- Event ordering guaranteed
- Schema validation prevents corrupt events

**Test File:** `tests/e2e/persistence-streaming.test.ts`

---

---

## PART 4: PERFORMANCE & SECURITY TESTING

### Phase 6: Performance Validation - Week 4-5

#### Task 13.1: Load Testing (1K → 10K concurrent users)
**Scope:** Verify system performance under load
**Tests Required:**
- Baseline performance (1K concurrent users)
- Ramp to 5K concurrent users (sustained 5 minutes)
- Ramp to 10K concurrent users (sustained 5 minutes)
- API response time p50, p95, p99
- Database connection pool limits
- Cache hit rate monitoring
- Error rate under load (<0.1%)
- Graceful degradation (no crashes)
- Recovery time (load drops to baseline)
- Resource utilization (CPU, memory)
- Network saturation monitoring

**Success Criteria:**
- Response time p99 <1 second at 10K users
- Error rate <0.1% under peak load
- Zero crashes or deadlocks
- Graceful recovery after load drop
- CPU <80%, Memory <70% at peak

**Tool:** Apache JMeter or Locust
**Output:** Load test report with metrics

---

#### Task 13.2: Security Penetration Testing
**Scope:** Identify and verify security vulnerabilities
**Tests Required:**
- SQL injection attempts (OWASP Top 10 #3)
- XSS (Cross-Site Scripting) attempts (OWASP #7)
- CSRF (Cross-Site Request Forgery) protection
- Authentication bypass attempts
- Authorization bypass attempts (privilege escalation)
- Sensitive data exposure (logs, error messages)
- API rate limiting bypass
- Token manipulation and reuse
- Session fixation attempts
- Insecure deserialization
- Missing security headers (HSTS, CSP, X-Frame-Options)
- TLS/SSL certificate validation

**Success Criteria:**
- All injection attacks blocked
- XSS protection verified (output encoding)
- Session tokens cannot be reused
- No privilege escalation possible
- Sensitive data masked in logs
- All security headers present
- Zero "High" or "Critical" vulnerabilities

**Tool:** OWASP ZAP or Burp Suite Community
**Output:** Security audit report

---

---

## EXECUTION SUMMARY

**Total Tasks:** 13 major tasks (each with 10-14 subtests)
**Total Test Cases:** 150+ individual test cases
**Estimated Duration:** 4-5 weeks for comprehensive testing
**Team Composition:**
- **Backend Team:** 2-3 engineers (Tasks 1-7)
- **Frontend Team:** 2-3 engineers (Tasks 8-11)
- **QA/DevOps:** 1-2 engineers (Tasks 12-13)

**Execution Method:** Subagent-Driven Development
- Fresh subagent per task
- Code review checkpoint after each task
- Build trust through verification
- Continuous progress tracking with TodoWrite

**Tools & Technologies:**
- **Backend Testing:** Jest, NestJS testing utilities, TypeORM test database
- **Frontend Testing:** Chrome DevTools MCP, Playwright, TypeScript
- **Load Testing:** Apache JMeter or Locust
- **Security Testing:** OWASP ZAP or Burp Suite Community
- **Monitoring:** Jaeger (tracing), Prometheus (metrics), Grafana (dashboards)

**Success Criteria for Full Release:**
- All 13 tasks completed and verified
- All 150+ test cases passing
- Zero "Critical" or "High" issues remaining
- Performance benchmarks met (p99 <1s at 10K users)
- Security audit passed (zero OWASP Top 10 vulnerabilities)
- Load testing successful (>10K concurrent users)
- Stakeholder sign-off obtained

**Team Responsibilities:**
- **Backend Team (Tasks 1-7):** Service integration, payment flows, compliance, game integration, affiliate system
- **Frontend Team (Tasks 8-11):** Admin portal, player portal, affiliate portal, cross-portal security
- **QA/DevOps (Tasks 12-13):** API gateway, database, infrastructure, load testing, security testing

---

## QUICK START

**To begin execution:**
1. Create development branch from `dev`
2. Dispatch first backend subagent for Task 1.1 (Auth Service)
3. Dispatch first frontend subagent for Task 8.1 (Admin Portal Auth)
4. Use code-reviewer after each task completes
5. Mark tasks complete in TodoWrite
6. Proceed to next tasks

**Expected Timeline:** 4-5 weeks for complete testing coverage

**Success Indicator:** All 13 tasks shown as [✓ COMPLETE] in final report

---

**This plan will be executed using subagent-driven-development with code review checkpoints between tasks.**

Generated: 2025-12-16
Last Updated: 2025-12-16
Frontend Testing Tool: Chrome DevTools MCP
Backend Testing Tool: Jest + NestJS Testing Utilities

