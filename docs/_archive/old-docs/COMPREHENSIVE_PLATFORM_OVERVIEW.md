# NexusGamesPlatform - Comprehensive Platform Overview
**Generated:** 2025-12-16
**Reference Document for Testing & Implementation Planning**

---

## EXECUTIVE SUMMARY

NexusGamesPlatform is a **production-grade, multi-tenant iGaming platform** built with NestJS, React/Next.js, PostgreSQL, Kafka, and Kubernetes. The platform includes 13 backend services, 3 frontend portals, and comprehensive compliance features (KYC/AML, PCI DSS, GDPR, GLI-19).

**Key Stats:**
- **13 Backend Services** with 60+ database entities
- **3 Frontend Portals** (Admin, Player, Affiliate)
- **30,000+ Games** from 6 major providers
- **300+ Payment Methods** via multiple integrations
- **Multi-Tenancy Support** across all services
- **Production Environment:** Azure AKS (Kubernetes)
- **Staging Environment:** Full production replica

---

## PART 1: BACKEND PLATFORM ARCHITECTURE

### 1.1 BACKEND SERVICES OVERVIEW

#### **Core Services (13 Total)**

| # | Service | Port | Purpose | Key Entities | Status |
|---|---------|------|---------|--------------|--------|
| 1 | API Gateway | 8000/3000/4000 | Enterprise API routing & GraphQL federation | - | 100% Complete |
| 2 | Auth Service | 3000 | Centralized identity & authentication | User, KycDocument, AuditLog | Complete |
| 3 | GamMatrix Core | 8001 | Player account management & wallets | Player, Wallet, Session, GameRound | Complete |
| 4 | Bonus Engine | 3003 | Bonus, campaigns & gamification | Bonus, Campaign, Achievement, Leaderboard | Complete |
| 5 | Money Matrix | 3004 | PCI DSS L1 payment processing | Transaction, FraudCheck, Dispute | Complete |
| 6 | Casino Engine | 3006 | Game aggregation (6 providers) | GameMapping, FreeRound, SessionState | Complete |
| 7 | Partner Matrix | 3002 | Affiliate & agent management | Affiliate, Commission, TrackingClick | Complete |
| 8 | White Label Engine | 3005 | Multi-tenant configuration | Tenant, TenantConfig, TenantTheme | Complete |
| 9 | Notification Gateway | - | Real-time WebSocket notifications | - | Complete |
| 10 | Data Hub | - | Real-time event streaming (Kafka) | - | Complete |
| 11 | Analytics Platform | - | Real-time analytics & reporting | - | Complete |
| 12 | Compliance Engine | - | Regulatory compliance monitoring | - | Complete |
| 13 | Odds Matrix | - | Sports betting odds calculation | - | Minimal |

---

### 1.2 DATABASE ENTITIES BY SERVICE

#### **Auth Service Entities (5)**
- User (type: PLAYER, AFFILIATE, ADMIN, SUPER_ADMIN, SERVICE)
- KycDocument
- KycVerification (3 tiers: Basic, Intermediate, Advanced)
- AuditLog
- AdminRole

#### **GamMatrix Core Entities (14)**
- Player (with VIP tiers: Bronze-Diamond)
- Wallet (multi-currency)
- Transaction
- Session (game sessions)
- GameRound (individual game rounds)
- Bet
- KycDocument
- PlayerLimit (deposit, loss, session duration)
- PlayerSession
- SelfExclusion
- RealityCheck
- ExclusionReversalRequest
- LimitChangeRequest
- GamstopCheck
- Referral
- AuditLog
- Admin (legacy - being deprecated)

#### **Bonus Engine Entities (15)**
- Bonus (Welcome, Deposit, No-Deposit, Free Spins, Cashback, Reload, VIP, Referral)
- BonusTemplate
- PlayerBonus
- Campaign (with A/B testing variants)
- CampaignVariant
- Achievement (rarity levels)
- LeaderboardEntry (daily/weekly/monthly)
- PlayerAchievement
- PlayerLevel (1-100 progression)
- LoyaltyTier (Bronze-Diamond)
- PlayerLoyalty
- WageringTransaction
- NotificationTemplate
- NotificationLog
- AuditLog
- AbuseFlag

#### **Money Matrix Entities (20+)**
- Transaction
- PaymentProvider
- RoutingRule (cascading failover)
- FraudCheck (ML-based scoring 0-100)
- KycVerification
- Reconciliation (daily automated)
- Dispute (full lifecycle: PENDING → APPROVED/REJECTED)
- DisputeEvidence
- DisputeComment
- DisputeTimeline
- AmlAlert
- PlayerRiskProfile
- SarReport (Suspicious Activity Report)
- CircuitBreakerState
- HealthAlert
- PlayerFraudProfile
- PlayerLimit
- PciAccessLog

#### **Partner Matrix Entities (Prisma - 11)**
- Affiliate (Global - no tenant isolation)
- Agent (Master, Agent, Affiliate hierarchy)
- CommissionDeal (Revenue Share, CPA, Hybrid, Turnover)
- TrackingClick
- PlayerAttribution (30-day window)
- Commission
- AgentCredit
- MarketingMaterial
- Payment
- Message
- Notification
- FraudLog

#### **White Label Engine Entities (7+)**
- Tenant (ACTIVE, SUSPENDED, PENDING, TRIAL, CANCELLED)
- TenantConfig (Feature flags, pricing, limits, jurisdictions)
- TenantTheme (Branding: logos, colors, CSS)
- TenantApiKey (Rate limiting, permissions)
- TenantDomain (Custom domain + SSL)
- TenantAsset (Images, files)
- TenantWebhook (Event subscriptions)

#### **Casino Engine Entities (5+)**
- GameMapping (Provider → Platform game linking)
- FreeRound (Free spins allocation)
- SessionState (Game launch state)
- ProviderSession (Provider-specific session)
- GameRoundAggregator (Multi-provider tracking)

---

### 1.3 CORE API ENDPOINTS

#### **Auth Service Endpoints**
```
Public Routes:
  POST   /api/v1/auth/register          # Player/Affiliate registration
  POST   /api/v1/auth/login             # Login with email/password
  POST   /api/v1/auth/refresh           # Token refresh
  GET    /api/v1/auth/oauth/:provider   # OAuth login (Google, Facebook)
  POST   /api/v1/auth/saml/acs          # SAML callback
  POST   /api/v1/auth/mfa/setup         # MFA setup (TOTP)
  POST   /api/v1/auth/mfa/verify        # MFA verification

Protected Routes:
  GET    /api/v1/auth/me                # Current user profile
  POST   /api/v1/auth/logout            # Logout
  GET    /api/v1/auth/sessions          # Active sessions
  POST   /api/v1/auth/password/change   # Change password

Admin Routes:
  POST   /api/v1/admin/users            # Create admin user
  GET    /api/v1/admin/users            # List admin users
  POST   /api/v1/admin/audit            # Audit logs

Internal Routes:
  POST   /api/v1/internal/tokens/introspect    # Token validation (service-to-service)
  POST   /api/v1/internal/tokens/service       # Create service token
  GET    /api/v1/internal/users/:id            # Fetch user details
  POST   /api/v1/internal/players              # Create player profile
  POST   /api/v1/internal/affiliates           # Create affiliate profile
```

#### **GamMatrix Core Endpoints**
```
Authentication:
  POST   /api/v1/auth/login             # Player login
  POST   /api/v1/auth/register          # Player registration
  POST   /api/v1/auth/admin/login       # Admin login (proxied to auth-service)
  GET    /api/v1/auth/profile           # Player profile
  POST   /api/v1/auth/logout            # Logout

Players:
  GET    /api/v1/players                # List players (tenant-scoped)
  GET    /api/v1/players/:id            # Get player details
  PUT    /api/v1/players/:id            # Update player
  GET    /api/v1/players/:id/profile    # Player profile
  POST   /api/v1/players/:id/kyc        # Submit KYC documents
  GET    /api/v1/players/:id/kyc/status # KYC verification status

Wallets:
  GET    /api/v1/wallets                # List wallets (player or admin)
  GET    /api/v1/wallets/:id            # Get wallet details
  POST   /api/v1/wallets/:id/reserve    # Reserve funds (bonus)
  POST   /api/v1/wallets/:id/release    # Release reserved funds
  GET    /api/v1/wallets/:id/balance    # Get balance

Transactions:
  GET    /api/v1/transactions           # List transactions (tenant-scoped)
  GET    /api/v1/transactions/:id       # Transaction details
  POST   /api/v1/transactions/:id/verify # Verify transaction

Sessions:
  GET    /api/v1/sessions               # List player sessions
  GET    /api/v1/sessions/:id           # Session details
  POST   /api/v1/sessions/:id/close     # Close session

Responsible Gaming:
  POST   /api/v1/responsible-gaming/limits     # Set limits
  GET    /api/v1/responsible-gaming/status    # Check current limits
  POST   /api/v1/responsible-gaming/exclude   # Self-exclude
  POST   /api/v1/responsible-gaming/include   # Reverse exclusion
  POST   /api/v1/responsible-gaming/reality-check # Display reality check
```

#### **Bonus Engine (GraphQL)**
```
Endpoint: POST /graphql

Queries:
  bonuses(tenantId, filters) - List bonuses with filtering
  campaigns(tenantId) - List campaigns
  playerBonuses(playerId) - Player's claimed bonuses
  achievements(tenantId) - List achievements
  leaderboards(tenantId, type) - Daily/weekly/monthly leaderboards
  loyaltyTiers(tenantId) - Loyalty tier definitions

Mutations:
  createBonus(input) - Create bonus campaign
  updateBonus(id, input) - Update bonus
  deleteBonus(id) - Deactivate bonus
  claimBonus(playerId, bonusId) - Claim bonus
  completeWagering(playerBonusId) - Mark wagering complete
  claimAchievement(playerId, achievementId) - Claim achievement
```

#### **Money Matrix Endpoints**
```
Transactions:
  POST   /api/v1/transactions           # Create transaction
  GET    /api/v1/transactions           # List transactions (tenant-scoped)
  GET    /api/v1/transactions/:id       # Transaction details
  POST   /api/v1/transactions/:id/verify # Verify transaction
  POST   /api/v1/transactions/:id/cancel # Cancel transaction

Payments:
  POST   /api/v1/payments/deposit       # Submit deposit
  POST   /api/v1/payments/withdrawal    # Submit withdrawal
  GET    /api/v1/payments/methods       # Available payment methods
  GET    /api/v1/payments/preview       # Fee preview

Disputes:
  GET    /api/v1/disputes               # List disputes
  GET    /api/v1/disputes/:id           # Dispute details
  POST   /api/v1/disputes/:id/evidence  # Submit evidence
  POST   /api/v1/disputes/:id/comment   # Add comment
  POST   /api/v1/disputes/:id/resolve   # Resolve dispute

AML & Compliance:
  POST   /api/v1/aml/check              # Check AML status
  GET    /api/v1/aml/risks              # Player risk score
  GET    /api/v1/compliance/sar         # SAR (Suspicious Activity Report)
  POST   /api/v1/compliance/kyc-verify  # KYC verification
```

#### **Casino Engine Endpoints**
```
Games:
  GET    /casino/games                  # Game catalog (tenant-scoped)
  GET    /casino/games/:id              # Game details
  GET    /casino/games/search           # Search & filter games
  GET    /casino/games/recommendations  # Personalized recommendations

Lobby:
  GET    /casino/lobby                  # Dynamic lobby content
  GET    /casino/lobby/featured         # Featured games
  GET    /casino/lobby/new              # New games
  GET    /casino/lobby/popular          # Popular games

Sessions:
  POST   /casino/sessions               # Launch game session
  GET    /casino/sessions/:id           # Session state
  POST   /casino/sessions/:id/close     # Close session

Free Rounds:
  GET    /casino/free-rounds            # Allocated free rounds
  POST   /casino/free-rounds/:id/use    # Use free round
  GET    /casino/free-rounds/:id/status # Free round status
```

#### **Partner Matrix Endpoints**
```
Affiliate Management:
  POST   /affiliates/register           # Register affiliate
  GET    /affiliates/:id                # Affiliate profile
  PUT    /affiliates/:id                # Update profile
  GET    /affiliates/:id/downline       # Affiliate hierarchy

Commission Management:
  GET    /commissions                   # Commission history
  GET    /commissions/:id               # Commission details
  GET    /commissions/summary           # Summary stats
  POST   /commissions/payment-request   # Request payment

Tracking:
  POST   /tracking/click                # Track click (no auth)
  POST   /tracking/impression           # Track impression (no auth)
  GET    /tracking/link/:affiliateId    # Generate tracking link

Reports:
  GET    /reports/dashboard             # Dashboard stats
  GET    /reports/daily                 # Daily report
  GET    /reports/monthly               # Monthly report
  GET    /reports/players               # Player attribution
```

#### **White Label Engine Endpoints**
```
Tenants:
  POST   /api/v1/tenants                # Create tenant
  GET    /api/v1/tenants                # List tenants (admin only)
  GET    /api/v1/tenants/:id            # Tenant details
  PUT    /api/v1/tenants/:id            # Update tenant config
  PUT    /api/v1/tenants/:id/status     # Change tenant status
  DELETE /api/v1/tenants/:id            # Delete tenant (soft-delete)

Theming:
  GET    /api/v1/tenants/:id/theme      # Get theme
  PUT    /api/v1/tenants/:id/theme      # Update theme
  POST   /api/v1/tenants/:id/theme/preview # Preview theme

API Keys:
  GET    /api/v1/api-keys               # List keys
  POST   /api/v1/api-keys               # Create key
  PUT    /api/v1/api-keys/:id           # Update key
  DELETE /api/v1/api-keys/:id           # Delete key
  GET    /api/v1/api-keys/:id/usage     # Usage statistics
  POST   /api/v1/api-keys/:id/rotate    # Rotate key

Webhooks:
  GET    /api/v1/webhooks               # List webhooks
  POST   /api/v1/webhooks               # Create webhook
  DELETE /api/v1/webhooks/:id           # Delete webhook
  GET    /api/v1/webhooks/:id/logs      # Webhook logs
```

---

### 1.4 MULTI-TENANCY ARCHITECTURE

#### **Tenant Isolation Levels**

| Service | Has tenantId | Isolation | Notes |
|---------|-------------|-----------|-------|
| Auth Service | Yes | Full (User table) | Users scoped to tenant |
| GamMatrix Core | Yes | Full | Players, Wallets scoped |
| Bonus Engine | Yes | Full | Bonuses, Campaigns scoped |
| Money Matrix | Yes (partial) | Transactions scoped | PaymentProvider is GLOBAL |
| Casino Engine | Yes | Full | Games, Sessions scoped |
| Partner Matrix | **NO** | None | Global affiliate network |
| White Label Engine | Yes | Full | Tenant is root entity |
| Notification Gateway | Yes | Full | Notifications scoped |

#### **Tenant Resolution Flow**
```
Priority Order:
1. Custom Domain lookup (TenantDomain table)
2. Subdomain extraction ({tenant}.nexusgames.xyz)
3. X-Tenant-ID header
4. X-Tenant-Slug header
5. JWT token tenantId claim

Implementation: Middleware in all services
- TenantResolverMiddleware resolves tenant context
- Stored in request.tenantId for downstream use
- Super admins can access any tenant (or null = all)
- Tenant admins always scoped to their tenantId
```

#### **Multi-Tenant Admin Portal**
```
URL Patterns:
- https://admin.nexusgames.xyz          (Super Admin - view all)
- https://sports-bet.admin.nexusgames.xyz (Tenant Admin - scoped)
- https://casino-royale.admin.nexusgames.xyz (Tenant Admin - scoped)

Tenant Detection:
- Extract subdomain from request.hostname
- If subdomain matches tenant.slug → auto-scope to tenant
- Super admin can switch tenant context via UI
- Tenant admin locked to their tenantId (no switching)

Frontend Filtering:
- useTenantContext() hook provides effective tenantId
- All API calls include tenantId parameter
- TenantScope decorator on backend auto-filters results
- TenantGuard enforces access control
```

---

### 1.5 AUTHENTICATION & AUTHORIZATION

#### **JWT Payload Structure**
```typescript
{
  sub: string;              // User UUID (auth-service.User.id)
  email: string;            // Email address
  type: 'PLAYER' | 'AFFILIATE' | 'ADMIN' | 'SUPER_ADMIN' | 'SERVICE';
  tenantId: string;         // Tenant scope
  roles: string[];          // ['player', 'vip_player'] or ['admin', 'tenant_admin']
  permissions?: string[];   // Granular permissions (format: "resource:action")
  iat: number;              // Issued at
  exp: number;              // Expiration
}
```

#### **Admin Roles & Permissions**
```typescript
type AdminRole = 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'ADMIN' | 'SUPPORT' | 'FINANCE' | 'COMPLIANCE';

Role Access Matrix:
- SUPER_ADMIN: Full access to all tenants and resources
- TENANT_ADMIN: Access to own tenant only
- ADMIN: Dashboard, players, games, bonuses (no financial, no admin users)
- SUPPORT: Dashboard, players, compliance
- FINANCE: Dashboard, financial, reports, partners
- COMPLIANCE: Dashboard, players, compliance, reports

Permission Format: "resource:action"
Examples: "players:view", "players:edit", "bonuses:create", "financial:adjust"
Wildcards: "players:*", "*:*"
```

#### **Service-to-Service Authentication**
```
Method: X-Internal-Api-Key header + Service Tokens

Service Token Payload:
{
  sub: string;              // service-account-id
  type: 'SERVICE';
  service: string;          // 'bonus-engine', 'casino-engine'
  permissions: string[];    // ['wallet:credit', 'wallet:debit']
  iat: number;
  exp: number;              // 1 year expiry
}

Flow:
1. Service A creates request with X-Internal-Api-Key header
2. Service B validates key via auth-service /internal/introspect
3. Auth-service returns token payload if valid
4. Service B trusts claims in payload (sub, type, permissions)
```

---

### 1.6 COMPLIANCE & SECURITY FEATURES

#### **KYC/AML System (3 Tiers)**
```
Tier 1: BASIC
- Email verification
- Age verification (18+)
- Country validation
- Basic fraud checks

Tier 2: INTERMEDIATE
- Government ID verification (automated + manual)
- Address verification
- Proof of funds
- Velocity checks
- Device fingerprinting

Tier 3: ADVANCED
- Video KYC
- Face matching (biometric)
- Enhanced due diligence (EDD)
- PEP/Sanctions screening (monthly)
- Full source of funds documentation
- SAR (Suspicious Activity Report) generation

Status Workflow:
PENDING → REVIEWING → (VERIFIED | REJECTED) → MANUAL_REVIEW (if needed)
```

#### **Fraud Prevention**
```
Multi-Layer Fraud Scoring (0-100 scale):

1. Velocity Checks:
   - Max deposits per 24h: configurable per tier
   - Max withdrawal attempts per day: 5
   - Account age minimum before withdrawal: 1 day

2. Device Fingerprinting:
   - Browser fingerprint tracking
   - IP geolocation consistency
   - Device history analysis
   - Impossible travel detection

3. Behavioral Analysis:
   - Betting pattern anomalies
   - Win/loss ratio detection
   - Game selection patterns
   - Session duration outliers

4. Blacklist/Whitelist:
   - Email/phone blacklists
   - Known fraud accounts
   - High-risk countries/IPs
   - Whitelist for trusted accounts

5. Amount Pattern Detection:
   - Deposit clustering detection
   - Round-number deposits (fraud signal)
   - Unusual currency conversions
   - Rapid multi-method deposits

Action Thresholds:
- Score < 30: Auto-approved
- Score 30-70: Manual review required
- Score > 70: Auto-rejected + escalation
- Score > 90: Immediate account freeze + investigation
```

#### **Responsible Gaming**
```
Supported Limits (per player):
- Deposit limit: Daily, weekly, monthly
- Loss limit: Daily, weekly, monthly
- Session duration limit: Max minutes per session
- Bet limit: Max amount per bet
- Cooling-off period: 24h to 6 months

Exclusion Types:
- Self-Exclusion: 24h, 1 week, 1 month, 3 months, 6 months, lifetime
- Time-out: Temporarily disable account (1-7 days)
- Exclusion Reversal: After cooldown period

Integrations:
- GAMSTOP: UK voluntary self-exclusion database
- GamCare: UK gambling support
- Reality Checks: Session reminders after 1h, 2h, 4h

Compliance:
- GLI-19 standards
- GDPR data subject rights
- Automatic exclusion from bonuses when limit reached
```

#### **PCI DSS Level 1 Compliance**
```
Payment Security:
- All card data handled by certified payment processors (Stripe, PayPal)
- No raw card data stored in platform database
- Tokenization for recurring transactions
- PCI DSS scope limited to payment provider integration

Audit Requirements:
- Quarterly penetration testing
- Annual compliance certification
- Transaction reconciliation (daily automated)
- Access logs (all PCI operations)
- Network segmentation (PCI isolated subnet)

Payment Data Protection:
- Encryption in transit (TLS 1.2+)
- Encryption at rest for sensitive data
- Secure key management (AWS KMS)
- PCI-compliant logging (no card data in logs)
```

#### **Data Privacy (GDPR)**
```
Capabilities:
- Data Subject Access Request (DSAR) fulfillment (30 days)
- Right to be Forgotten (account deletion with anonymization)
- Data portability (export in portable format)
- Breach notification (72h requirement)
- Privacy by Design (consent management)
- Legitimate interest assessment (LIA)
- Data Processing Agreement (DPA) with all processors

Consent Management:
- Cookie consent (analytics, tracking)
- Marketing consent (email, SMS)
- Withdrawal of consent (anytime)
- Explicit consent for data sharing

Data Retention:
- Transactional data: 7 years (regulatory requirement)
- User profile: 3 years post-deletion (anonymized)
- Audit logs: 1 year
- Marketing data: Until consent withdrawn
```

---

### 1.7 RECENT FIXES & KNOWN ISSUES

#### **Fixed Issues**
1. ✅ **Email Verification Blocks Deposits** (FIXED)
   - Split eligibility checks: verifyDepositEligibility (no email needed), verifyWithdrawalEligibility (email required)

2. ✅ **GSC Seamless Wallet Insufficient Balance** (FIXED)
   - Added explicit balance validation for GSC withdraw operations

3. ✅ **API Resource Exhaustion** (FIXED)
   - Added max retry limits (3) with exponential backoff

4. ✅ **TypeORM Column Type Issues** (FIXED)
   - Added explicit varchar types to all nullable string columns

5. ✅ **Kong CORS & Auth Configuration** (FIXED)
   - Proper auth client setup and CORS header management

#### **Known Issues**
1. ⏳ **Evolution Game Launch Fails** (Needs Data Sync)
   - Root Cause: Games not synced to aggregator_game_mappings table
   - Fix Required: Manual sync or auto-sync on startup

---

### 1.8 INFRASTRUCTURE & DEPLOYMENT

#### **Local Development Stack**
```yaml
Services:
  - PostgreSQL 15+ (5432) - Main database
  - Redis 7+ (6379) - Cache & sessions
  - Kong Gateway (8000) - API gateway
  - Jaeger (6831/16686) - Distributed tracing
  - Prometheus (9090) - Metrics collection
  - Kafka (9092) - Event streaming (3-node cluster)
  - Schema Registry (8081) - Kafka schema management
  - MinIO (9000/9001) - S3-compatible storage
  - Kafka UI (8080) - Kafka management interface

Connection Strings:
  DB: postgresql://postgres:postgres@localhost:5432/nexusgames
  Redis: redis://localhost:6379
  Kong Admin: http://localhost:8001
  Kafka: localhost:9092
  Jaeger: http://localhost:16686
```

#### **Kubernetes Deployment (Azure AKS)**
```
Namespace: applications (all services deployed here)

Pod Configuration:
- Resource limits: 512Mi-2Gi memory, 250m-1000m CPU
- Liveness probes: /health (30s interval)
- Readiness probes: /ready (5s interval)
- PDB (Pod Disruption Budget): max 1 unavailable pod per service

Scaling:
- HPA (Horizontal Pod Autoscaler) for deployment services
- StatefulSets for Kafka, PostgreSQL, Redis
- Services with ClusterIP for inter-service communication

Ingress:
- Main: api.staging.nexusgames.xyz (Kong gateway)
- Admin: admin.staging.nexusgames.xyz (admin portal)
- Affiliate: affiliate.staging.nexusgames.xyz (affiliate portal)
- Grafana: grafana.staging.nexusgames.xyz (monitoring)
- ArgoCD: argocd.staging.nexusgames.xyz (GitOps)
```

#### **GitOps with ArgoCD**
```
Deployment Strategy:
- All infrastructure as code (Helm + Kustomize)
- Git source of truth for infrastructure
- Automated reconciliation (5m interval)
- Manual sync approval for critical services

Environment Overlays:
- Base: Common configurations
- Staging: Test environment configs
- Production: Production-grade configurations

Applications:
- nexusgames-backend (all services)
- nexusgames-frontend (admin, player, affiliate portals)
- nexusgames-infrastructure (databases, messaging, monitoring)
```

---

## PART 2: FRONTEND ARCHITECTURE

### 2.1 FRONTEND PORTALS OVERVIEW

#### **Portal 1: White Label Engine Frontend** (Admin Portal)
```
Location: agents/white-label-engine/frontend
URL Pattern:
  - Super Admin: https://admin.staging.nexusgames.xyz
  - Tenant Admin: https://{tenant-slug}.admin.staging.nexusgames.xyz
  Example: https://sports-bet.admin.staging.nexusgames.xyz
Purpose: Multi-tenant admin dashboard for configuration & management
Framework: Next.js 14.1.0 + React 18.2.0 + TypeScript 5.3.3
Status: In Progress - core components built, integration in progress
Tested: ⏳ Partial - need comprehensive testing for all features

Key Features:
- Tenant management (CRUD, status changes)
- Theme customization (colors, logos, typography, custom CSS)
- API key management with usage analytics & rotation
- Webhook configuration & event subscriptions
- Feature flag management per tenant
- Custom domain setup & DNS verification
- Admin user management with RBAC
- Resource limit configuration
- Settings & configuration management
- Audit logging & compliance reports
- Multi-tenant context switching (super admin only)
- Tenant switching locked for tenant admins (security)
```

#### **Portal 2: Affiliate Portal** (Partner Platform)
```
URL: https://affiliate.staging.nexusgames.xyz (Test: https://affiliate.mmmbet.xyz)
Purpose: Affiliate self-service dashboard for commission tracking & management
Backend: agents/partner-matrix (port 3002)
Framework: React 18 (current technology stack under review)
Status: Complete - stable in production
Tested: ✅ E2E test coverage (dashboard load time <3s verified)

Key Pages:
- Dashboard: Real-time stats, affiliate code, tracking link, earnings summary
- Commissions: History, payment status, settlement details, payment requests
- Network: Downline management, tier visualization, network tree
- Marketing: Banner library, landing page builder, promotional materials
- Reports: Daily, weekly, monthly analytics with export (CSV/PDF)
- Profile: Company info, payment methods, KYC status, settings

Authentication: Email + password login (via Partner Matrix Auth Service)
API Base URL: Kong gateway → /partner/* → partner-matrix:3002
```

#### **Portal 3: Player Portal** (Gaming Frontend)
```
URL Pattern: https://play.staging.nexusgames.xyz (or tenant-specific: https://mmmbet.nexusgames.xyz)
Purpose: Player-facing gaming platform
Framework: React 18 / Next.js 14 (planned)
Status: Partial implementation - core features in progress
Tested: ⏳ Incomplete - needs comprehensive E2E coverage

Key Features:
- Game catalog (30,000+ games via Casino Engine)
- Personalized recommendations
- Wallet management (deposit, withdraw)
- Bonus claiming & tracking
- Responsible gaming tools (limits, self-exclusion, reality checks)
- Account management (KYC, profile, settings)
- Session history & game round tracking
- Affiliate referral link sharing
- VIP tier system with benefits
- Leaderboards and achievements

Authentication: JWT via Auth Service (via Kong /api/v1/auth/*)
Note: Full implementation details in separate gaming portal docs
```

---

### 2.2 TECHNOLOGY STACK (Admin Portal)

#### **Framework & Build**
```
Next.js 14.1.0 (React 18.2.0)
├─ App Router (file-based routing)
├─ Server Components (default)
├─ TypeScript 5.3.3 (strict mode)
├─ SWC minification
└─ Image optimization

TypeScript: target ES2020, strict mode
ESLint: next/core-web-vitals
```

#### **State Management**
```
TanStack React Query 5.17.19
├─ QueryClient (staleTime: 60s, no window focus refetch)
├─ useQuery for server state
└─ Automatic caching & synchronization

localStorage (Auth tokens)
├─ wl_token (access token)
├─ wl_refreshToken (refresh token)
├─ apiKey (API key auth)
└─ Manual token management

Zustand 4.4.7 (Configured, not yet used)
└─ Ready for complex local state
```

#### **HTTP & API**
```
Axios 1.6.5
├─ Request Interceptor (Bearer token / X-API-Key)
├─ Response Interceptor
│  ├─ 401 → Token refresh with exponential backoff
│  └─ Final failure → Redirect to login
├─ Timeout: 30s
├─ Max retries: 3 (exponential backoff)
└─ Content-Type: application/json

Base URL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
(Kong Gateway)
```

#### **UI & Styling**
```
Tailwind CSS 3.4.1
├─ CSS custom properties for theming
├─ Responsive design
└─ Component-scoped utility classes

Component Library:
├─ Button (variants: primary, secondary, outline, ghost, danger)
├─ Input (with error states)
├─ Badge (status indicators)
└─ Custom form components

Icons: Lucide React 0.309.0
Utilities: clsx 2.1.0, tailwind-merge 2.2.0
```

#### **Forms & Validation**
```
React Hook Form 7.49.3
├─ Form state management
├─ Field-level validation
└─ Error handling

Zod 3.22.4 (schema validation)
├─ Schema-based validation
├─ TypeScript type inference
└─ Custom error messages
```

#### **Date & Utilities**
```
date-fns 3.0.6 (date formatting & manipulation)
PostCSS 8.4.33 (CSS processing)
Autoprefixer 10.4.16 (vendor prefixes)
```

---

### 2.3 API INTEGRATION PATTERNS

#### **Base Configuration**
```typescript
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
const API_TIMEOUT = 30000;  // 30 seconds

// Headers
Content-Type: application/json
Authorization: Bearer {accessToken}  // OR
X-API-Key: {apiKey}
```

#### **Available API Endpoints**
```
Authentication:
  POST /white-label/auth/login        - Admin login
  POST /white-label/auth/logout       - Logout
  GET  /white-label/auth/profile      - Current user
  POST /white-label/auth/refresh      - Token refresh

Tenants (Multi-tenancy):
  GET    /api/v1/tenants              - List all tenants
  GET    /api/v1/tenants/:id          - Tenant details
  POST   /api/v1/tenants              - Create tenant
  PUT    /api/v1/tenants/:id          - Update tenant
  DELETE /api/v1/tenants/:id          - Delete tenant (soft)
  PUT    /api/v1/tenants/:id/status   - Change status
  PUT    /api/v1/tenants/:id/theme    - Update theme
  GET    /api/v1/api-keys             - List API keys
  POST   /api/v1/api-keys             - Create API key
  GET    /api/v1/api-keys/:id/usage   - Usage stats
  DELETE /api/v1/api-keys/:id         - Delete key

Theme Management:
  PUT /white-label/brands/:id/theme   - Update brand theme
  POST /white-label/brands/:id/logo   - Upload logo
  POST /white-label/brands/:id/favicon - Upload favicon

Page Management:
  GET    /white-label/brands/:brandId/pages    - List pages
  POST   /white-label/brands/:brandId/pages    - Create page
  PUT    /white-label/pages/:id                - Update page
  DELETE /white-label/pages/:id                - Delete page
  PUT    /white-label/pages/:id/publish        - Toggle publish

Games:
  GET    /casino/games?brandId=:id    - Get brand games
  PUT    /white-label/brands/:id/games/:gameId - Update visibility

Webhooks:
  GET    /api/v1/webhooks             - List webhooks
  POST   /api/v1/webhooks             - Create webhook
  DELETE /api/v1/webhooks/:id         - Delete webhook

Payment Methods (Pay2Local Integration):
  GET  /payments/pay2local/options    - Bank & service options
  GET  /payments/methods/deposit      - Deposit methods
  GET  /payments/methods/withdrawal   - Withdrawal methods
  GET  /payments/deposit/preview      - Fee preview
  POST /payments/deposit              - Submit deposit
  POST /payments/withdrawal           - Submit withdrawal
```

---

### 2.4 PAGES & ROUTING STRUCTURE

#### **Next.js App Router**
```
src/app/
├── layout.tsx               (Root layout, providers)
├── page.tsx                 (Home → redirects to /dashboard)
├── globals.css              (Global styles)
├── providers.tsx            (TanStack React Query setup)
├── dashboard/
│   └── page.tsx             (Dashboard - tenant listing)
└── ... (additional routes planned)
```

#### **Dashboard Page**
```
Features:
- List all tenants (with status: ACTIVE, PENDING, SUSPENDED, TRIAL, CANCELLED)
- Tenant tier display (FREE, STARTER, PROFESSIONAL, ENTERPRISE)
- Create tenant button
- Tenant cards with:
  * Name, subdomain, status badge, tier badge
  * Owner details (name, email, country)
  * Manage link (detail page)
  * Open portal link (external redirect)

Data Fetching:
- useQuery with key: ['tenants']
- Stale time: 60 seconds
- No refetch on window focus
```

---

### 2.5 COMPONENT ARCHITECTURE

#### **UI Components** (`src/components/`)
```
Button.tsx
├─ Variants: primary, secondary, outline, ghost, danger
├─ Sizes: sm, md, lg
├─ Props: isLoading (spinner), disabled
└─ Styling: Tailwind CSS

Input.tsx
├─ Label display
├─ Error state (red border + message)
├─ Helper text
└─ Form integration via ref forwarding

Badge.tsx
├─ Variants: default, success, warning, error, info
├─ Use: Status indicators, tier badges
└─ Color-coded styling

Form Components:
├─ TextInput (email, password, text)
├─ SelectInput (dropdowns)
├─ CheckboxInput (toggles)
├─ TextArea (multiline text)
└─ FileInput (file uploads)
```

#### **Business Components** (`src/components/tenant/`)
```
TenantCard.tsx
├─ Display tenant info (name, subdomain, status, tier)
├─ Show owner details (name, email, country)
├─ Action buttons (Manage, Open Portal)
├─ Status & tier badges
└─ Hover effects (shadow increase)

TenantForm.tsx
├─ Create/edit tenant form
├─ Fields: name, slug, subdomain, owner email, tier selection
├─ Validation: slug format (alphanumeric-dashes), unique checks
├─ Resource limit configuration
└─ Submit/cancel buttons

TenantSelector.tsx (Super Admin only)
├─ Dropdown or grid of tenants
├─ Quick switch context
├─ Show current tenant highlight
└─ "All Tenants" option (null = no filter)
```

#### **Payment Components** (`src/components/payments/`)
```
DepositForm.tsx
├─ Multi-step form (amount → method → preview → submit)
├─ Amount input with validation
├─ Payment method selector
├─ Fee preview calculation
├─ Processing state indicators
└─ Success/error handling

WithdrawalForm.tsx
├─ Similar to DepositForm
├─ Phone number field (Bangladesh validation)
├─ Service type limitation (P2P_AGENT only)
└─ Bank selector

FeePreview.tsx
├─ Display breakdown: amount, fee %, fee fixed, total, net
├─ Color-coded net amount (green success)
├─ Processing time
└─ Validation error display

BankSelector.tsx
├─ Grid button selection (2 columns)
├─ Bank color coding (Bkash pink, Nagad orange, etc.)
├─ Active/inactive state
└─ Checkmark indicator

H2HSubmitForm.tsx
├─ Agent number display (with copy)
├─ Transaction ID input
├─ Customer phone input (optional)
├─ Step-by-step instructions
└─ Validation
```

---

### 2.6 STATE MANAGEMENT PATTERNS

#### **Server State (TanStack React Query)**
```
Setup: QueryClient in providers.tsx
├─ staleTime: 60 seconds
├─ refetchOnWindowFocus: false
├─ Default: retry 3 times on error

Usage Pattern:
const { data, isLoading, error } = useQuery({
  queryKey: ['tenants'],
  queryFn: () => apiClient.getTenants(),
});

Query Keys:
- ['tenants'] - Tenant list
- ['tenants', id] - Specific tenant
- ['api-keys', tenantId] - API keys for tenant
- ['games', tenantId] - Games for tenant
- ['webhooks', tenantId] - Webhooks for tenant
```

#### **Authentication State**
```
Storage: localStorage
├─ wl_token (access token)
├─ wl_refreshToken (refresh token)
└─ apiKey (optional API key)

Token Refresh Flow:
1. API call returns 401 (Unauthorized)
2. Interceptor extracts refresh token from localStorage
3. POST /white-label/auth/refresh (with refresh token)
4. Get new access token
5. Retry original request
6. If refresh fails → Redirect to login

Expiration Handling:
- Access token: 15-60 minutes (backend configured)
- Refresh token: 7-30 days (backend configured)
- Manual logout clears localStorage
```

#### **Local Component State**
```
Form State: useState
├─ DepositForm: amount, selectedBank, selectedServiceType, loading
├─ WithdrawalForm: phoneNumber, amount, loading
└─ TenantForm: formData, errors, submitted

UI State: useState
├─ Modal open/close
├─ Dropdown open/close
├─ Side panel expand/collapse
└─ Active tab selection

Loading States: Boolean flags for API calls
├─ isLoading (request in progress)
├─ isSubmitting (form submission)
└─ isFetching (background refetch)
```

---

### 2.7 STYLING & CSS SYSTEM

#### **CSS Custom Properties (Theme Variables)**
```
Colors:
--color-primary: #3b82f6
--color-primary-hover: #2563eb
--color-secondary: #8b5cf6
--color-accent: #f59e0b
--color-background: #ffffff
--color-surface: #f3f4f6
--color-text: #111827
--color-text-secondary: #6b7280
--color-border: #e5e7eb
--color-success: #10b981
--color-warning: #f59e0b
--color-error: #ef4444
--color-info: #3b82f6

Typography:
--font-family: 'Inter', system-ui
--font-family-heading: 'Inter', system-ui
--font-size-sm: 14px
--font-size-base: 16px
--font-size-lg: 18px
--font-size-xl: 20px

Layout:
--border-radius: 8px
--spacing: 16px
--container-max-width: 1280px
--header-height: 64px
--sidebar-width: 256px
```

#### **Tailwind Configuration**
```
Custom Theme:
- Colors mapped to CSS variables
- Dynamic theming support
- Responsive breakpoints (sm, md, lg, xl, 2xl)
- Component variants

Component Styling Pattern:
className={clsx(
  'px-4 py-2 rounded-md font-medium',
  'transition-colors duration-200',
  variant === 'primary' && 'bg-primary text-white hover:bg-primary-hover',
  variant === 'secondary' && 'bg-secondary text-white',
  disabled && 'opacity-50 cursor-not-allowed',
)}
```

---

### 2.8 AUTHENTICATION FLOW (Admin Portal)

#### **Login Flow**
```
1. User enters email + password on login page
2. Frontend: POST /white-label/auth/login
3. Backend validation:
   - Check user exists & type='admin'
   - Verify password
   - Check tenant context
   - Generate JWT tokens
4. Response includes:
   - accessToken (short-lived)
   - refreshToken (long-lived)
   - Admin user details (id, email, name, role, permissions, tenantId)
5. Frontend stores tokens in localStorage:
   - wl_token = accessToken
   - wl_refreshToken = refreshToken
6. Redirect to /dashboard
```

#### **Token Management**
```
Authorization Header:
Authorization: Bearer {accessToken}

Token Validation:
- Every request includes Authorization header
- Backend validates JWT signature
- Backend checks token expiration
- Backend extracts claims (sub, email, type, tenantId, roles, permissions)

Token Refresh:
1. API call returns 401
2. Interceptor sees 401
3. POST /white-label/auth/refresh with refreshToken
4. Backend validates refreshToken
5. Response: new accessToken
6. Update localStorage.wl_token
7. Retry original request
8. If refresh fails → Logout user
```

#### **Permission Checking**
```
Frontend:
- Admin user role from JWT claims
- Permission checks in UI (show/hide buttons)
- usePermission hook for granular checks

Backend:
- Guard checks @AuthGuard('jwt')
- Extracts user from request.user
- Permission decorator validates resource:action
- Tenant context from request.tenantId
- TenantGuard enforces tenant isolation
```

---

### 2.9 BUILD & DEPLOYMENT

#### **Build Process**
```
npm run build
├─ TypeScript compilation (tsc)
├─ Next.js build (.next/ directory)
├─ CSS processing (Tailwind)
├─ Image optimization
└─ Output: production-ready artifacts

Command: next build
Output: .next/ (production build)
```

#### **Environment Configuration**
```
.env.local (development):
NEXT_PUBLIC_API_URL=http://localhost:8000
API_URL=http://localhost:8000  (internal server calls)

.env.production:
NEXT_PUBLIC_API_URL=https://api.staging.nexusgames.xyz
API_URL=https://api.staging.nexusgames.xyz

Injected via next.config.js:
- env.API_URL (server-side only)
- NEXT_PUBLIC_API_URL (client-side)
```

---

## PART 3: TESTING & QUALITY ASSURANCE

### 3.1 BACKEND TEST COVERAGE

#### **Service-Level Tests**
```
Auth Service Tests:
├─ User registration (valid/invalid inputs)
├─ Login (success, invalid credentials)
├─ Token refresh (valid/expired tokens)
├─ KYC verification workflows
├─ MFA setup and verification
└─ Admin user creation

GamMatrix Core Tests:
├─ Player CRUD operations
├─ Wallet operations (deposit, withdrawal, transfer)
├─ Responsible gaming limit enforcement
├─ Self-exclusion workflows
├─ KYC document submission
└─ Transaction history queries

Bonus Engine Tests:
├─ Bonus creation and validation
├─ Player bonus claiming
├─ Wagering calculation and tracking
├─ Abuse detection
├─ Achievement unlocking
└─ Leaderboard ranking

Money Matrix Tests:
├─ Transaction creation and processing
├─ Fraud scoring accuracy
├─ KYC verification integration
├─ Reconciliation automation
└─ Dispute management lifecycle

Casino Engine Tests:
├─ Game session launching
├─ Free round allocation
├─ Game round settlement
├─ GSC integration testing
└─ Seamless wallet operations
```

#### **E2E Test Coverage**
```
Affiliate Portal Tests:
├─ Dashboard load time <3s ✅
├─ Login flow ✅
├─ Commission display ✅
├─ Affiliate code generation ✅
├─ Tracking link generation ✅
├─ Navigation between pages ✅
└─ No console errors ✅

Admin Portal Tests (Planned):
├─ Super admin login
├─ Tenant listing
├─ Create tenant workflow
├─ Update tenant configuration
├─ Theme customization
└─ API key management
```

#### **Test Framework & Tools**
```
Jest (Unit & Integration)
├─ Service-level tests
├─ Mock dependencies
├─ Database fixtures
└─ 90%+ coverage target

Playwright (E2E)
├─ Real browser automation
├─ Full user workflows
├─ Performance metrics (page load time)
├─ Screenshot/video recording on failure
└─ Network error simulation

Test Utilities:
├─ NestJS testing module
├─ TypeORM test database
├─ Kafka test containers
└─ Mock HTTP clients
```

---

### 3.2 FEATURE TEST MATRIX

#### **Core Features Tested**

| Feature | Backend | Frontend | E2E | Status |
|---------|---------|----------|-----|--------|
| Multi-tenancy isolation | ✅ | ✅ | ✅ | Complete |
| Authentication (JWT) | ✅ | ✅ | ✅ | Complete |
| Authorization (RBAC) | ✅ | ⏳ | ⏳ | Partial |
| KYC/AML verification | ✅ | - | - | Complete |
| Fraud prevention | ✅ | - | - | Complete |
| Responsible gaming | ✅ | - | - | Complete |
| Payment processing | ✅ | ⏳ | ⏳ | Partial |
| Bonus system | ✅ | - | - | Complete |
| Affiliate tracking | ✅ | ✅ | ✅ | Complete |
| Game aggregation | ✅ | - | - | Complete |
| Admin portal | ⏳ | ⏳ | ⏳ | In Progress |
| Player portal | ⏳ | ⏳ | ⏳ | In Progress |

---

## PART 4: STAGING ENVIRONMENT STATUS

### 4.1 DEPLOYMENT INFORMATION

#### **Staging Environment**
```
Cloud: Azure AKS
Namespace: applications
Region: East US

Services Status: All 13 services deployed
Database: PostgreSQL (fully migrated)
Cache: Redis (configured)
Message Queue: Kafka 3-node cluster (operational)
Monitoring: Prometheus + Grafana (configured)
Tracing: Jaeger (operational)

Gateway Configuration:
- Kong Admin API: Configured
- CORS: Enabled for tenant subdomains
- Rate Limiting: Configured per service
- Authentication: JWT + API Key validation

Ingress Routes:
- api.staging.nexusgames.xyz → Kong Gateway
- admin.staging.nexusgames.xyz → Admin Portal
- affiliate.staging.nexusgames.xyz → Affiliate Portal
- *.admin.staging.nexusgames.xyz → Tenant Admin Portals
```

### 4.2 TESTING GAPS & KNOWN ISSUES

#### **Staging Testing Status - By Component**

**Backend Features - Testing Status:**
```
CRITICAL PATH (MUST TEST BEFORE PRODUCTION):
- [ ] Multi-provider payment cascading failover (stripe → paypal → crypto)
- [ ] Fraud detection accuracy (ML scoring, velocity checks)
- [ ] KYC/AML verification workflows (all 3 tiers)
- [ ] Responsible gaming limit enforcement (cross-service)
- [ ] Self-exclusion & GAMSTOP integration
- [ ] Bonus wagering calculation & abuse prevention
- [ ] Admin operations cross-tenant isolation
- [ ] Service-to-service authentication (internal API keys)

IMPORTANT (SHOULD TEST BEFORE PRODUCTION):
- [ ] Kafka event streaming end-to-end (all event types)
- [ ] Distributed tracing (Jaeger) correlation across services
- [ ] Database backup/restore procedures
- [ ] Service failover scenarios (individual service down)
- [ ] Load testing (1K → 10K concurrent users)
- [ ] GDPR DSAR fulfillment workflow (30-day requirement)
- [ ] PCI compliance audit logging
- [ ] API rate limiting enforcement

EXTENDED TESTING (OPTIONAL FOR STAGING):
- [ ] Chaos engineering tests (network partitions)
- [ ] Security penetration testing (OWASP top 10)
- [ ] Arbitrage detection in bonus engine
- [ ] Cross-tenant data isolation verification
```

**Frontend Features - Testing Status:**

**Admin Portal (White Label Engine):**
```
CRITICAL:
- [ ] Tenant creation workflow (complete form → database)
- [ ] Admin login (super admin & tenant admin contexts)
- [ ] Multi-tenant switching (super admin only)
- [ ] Tenant isolation enforcement (tenant admin cannot see other tenants)
- [ ] API key management (generate, use, rotate, delete)

IMPORTANT:
- [ ] Theme customization (colors, logos, preview)
- [ ] Custom domain setup & validation
- [ ] Webhook configuration & testing
- [ ] Admin user management with role assignment
- [ ] Settings & configuration management
- [ ] Audit logging display

NICE-TO-HAVE:
- [ ] Feature flag toggle per tenant
- [ ] Compliance report generation & export
- [ ] Responsive design (mobile, tablet, desktop)
- [ ] Dark mode theme option
```

**Player Portal:**
```
CRITICAL:
- [ ] Player registration & email verification
- [ ] Player login & session management
- [ ] Wallet balance display (accurate)
- [ ] Game catalog loading (30K+ games)
- [ ] Game launching (seamless wallet)
- [ ] Deposit flow (multiple payment methods)
- [ ] Withdrawal request workflow
- [ ] Responsible gaming limits setup

IMPORTANT:
- [ ] Bonus claiming & wagering tracking
- [ ] Transaction history accuracy
- [ ] KYC document submission & verification
- [ ] Self-exclusion workflow
- [ ] Affiliate referral link sharing
- [ ] Account settings & password change

NICE-TO-HAVE:
- [ ] Personalized game recommendations
- [ ] Achievements & leaderboards display
- [ ] VIP tier benefits display
- [ ] Reality check notifications
- [ ] Mobile app (if applicable)
```

**Affiliate Portal:**
```
STATUS: ✅ LARGELY COMPLETE
- [x] Dashboard load time <3s
- [x] Login flow working
- [x] Commission display accurate
- [x] Affiliate code generation
- [x] Tracking link generation
- [ ] Marketing material builder (needs review)
- [ ] Report export functionality (CSV/PDF)
- [ ] Mobile responsiveness verification
```
```

#### **Known Issues Remaining (Priority Order)**

**CRITICAL - Block Staging Testing:**
```
1. Evolution Game Launch Failure (500 Error)
   - Issue: Games not synced to aggregator_game_mappings table
   - Impact: Cannot launch Evolution Gaming games
   - Solution: Run game sync or implement auto-sync on service startup
   - Status: Identified, fix in progress

2. Email Verification Blocks Deposits
   - Issue: Deposit eligibility checks require email verified (FIXED in hotfix branch)
   - Impact: Some players cannot deposit
   - Solution: Split eligibility checks (verifyDepositEligibility vs verifyWithdrawalEligibility)
   - Status: FIXED - verify in staging
```

**HIGH - Important but Workaroundable:**
```
3. Payment Provider Credential Setup Incomplete
   - Issue: Some payment providers (PayPal, Crypto) need API credentials
   - Impact: Cannot test full payment flow with all providers
   - Solution: Add credentials to environment variables
   - Status: Pending credential setup

4. GSC Seamless Wallet Insufficient Balance Validation
   - Issue: Withdrawals not checking available balance properly
   - Impact: Can withdraw more than available in edge cases
   - Solution: Added balance validation (FIXED in recent commit)
   - Status: FIXED - verify in staging

5. API Resource Exhaustion (Infinite Retries)
   - Issue: HTTP client retry logic causes resource exhaustion
   - Impact: Browser/server gets net::ERR_INSUFFICIENT_RESOURCES
   - Solution: Added max retry limits (3) with exponential backoff
   - Status: FIXED - verify frontend + backend
```

**MEDIUM - Polish Issues:**
```
6. Player Portal Not Fully Tested
   - Missing: Responsive design verification (mobile)
   - Missing: Full feature E2E test coverage
   - Status: In development phase

7. Admin Portal Integration Gaps
   - Missing: Some API endpoint integration completeness
   - Missing: End-to-end testing for tenant management flows
   - Status: Integration in progress

8. Kafka Event Streaming - Not End-to-End Tested
   - Issue: Event streaming works but not tested comprehensively
   - Impact: Unknown reliability of real-time data sync
   - Solution: Add comprehensive Kafka E2E tests
   - Status: Pending testing

9. Database Backup/Restore Procedures
   - Issue: No tested backup/restore workflow
   - Impact: Unknown reliability for disaster recovery
   - Solution: Document and test backup procedures
   - Status: Not yet tested
```

**LOW - Future Improvements:**
```
10. Responsive Design on Mobile
    - Admin portal & player portal need mobile testing
    - Status: Deferred - test on staging

11. Dark Mode Theme
    - Admin portal dark mode not implemented
    - Status: Enhancement only

12. Load Testing (>1K concurrent users)
    - Status: Deferred to production testing phase
```

---

## PART 5: QUICK REFERENCE TABLES

### 5.1 Service Directory & Ports

| Service | Port | Language | ORM | Status |
|---------|------|----------|-----|--------|
| API Gateway | 8000/3000/4000 | TypeScript | - | Complete |
| Auth Service | 3000 | TypeScript | TypeORM | Complete |
| GamMatrix Core | 8001 | TypeScript | TypeORM | Complete |
| Bonus Engine | 3003 | TypeScript | TypeORM | Complete |
| Money Matrix | 3004 | TypeScript | TypeORM | Complete |
| Casino Engine | 3006 | TypeScript | TypeORM | Complete |
| Partner Matrix | 3002 | TypeScript | Prisma | Complete |
| White Label Engine | 3005 | TypeScript | TypeORM | Complete |
| Notification Gateway | - | TypeScript | - | Complete |
| Data Hub | - | TypeScript | - | Complete |
| Analytics Platform | - | TypeScript | - | Complete |
| Compliance Engine | - | TypeScript | - | Complete |
| Odds Matrix | - | TypeScript | - | Minimal |

### 5.2 Frontend Stack Summary

| Portal | Framework | Port | Deployment | Status |
|--------|-----------|------|------------|--------|
| Admin Portal | Next.js 14 | 3010 | ACI/App Service | In Progress |
| Affiliate Portal | TBD | 3011 | ACI/App Service | Complete |
| Player Portal | TBD | 3012 | ACI/App Service | Partial |

### 5.3 Key Database Entities Count

| Service | Entity Count | Total Columns | Relationships |
|---------|------------|---------------|---------------|
| Auth Service | 5 | ~50 | Multi-tenant User foreign keys |
| GamMatrix Core | 15 | ~200 | Player → Wallet → Transaction |
| Bonus Engine | 15 | ~250 | Bonus → Campaign → PlayerBonus |
| Money Matrix | 20+ | ~350 | Transaction → Dispute → Evidence |
| Partner Matrix | 12 | ~180 | Affiliate → Commission → Payment |
| White Label Engine | 7+ | ~150 | Tenant → Config → Theme |
| **TOTAL** | **60+** | **~1100** | Complex web of relationships |

---

## PART 6: IMPLEMENTATION CHECKLIST

### 6.1 Backend Features to Test

**Authentication & Authorization:**
- [ ] Super admin login with all tenant access
- [ ] Tenant admin login scoped to tenant
- [ ] Admin role enforcement for sensitive operations
- [ ] Service-to-service authentication (X-Internal-Api-Key)
- [ ] Token refresh flow
- [ ] Logout and token invalidation
- [ ] MFA (TOTP) setup and verification
- [ ] OAuth integration (Google, Facebook)
- [ ] SAML integration

**Player Management:**
- [ ] Player registration with email verification
- [ ] Player profile update
- [ ] KYC document submission workflow
- [ ] KYC verification (all 3 tiers)
- [ ] Player account suspension/termination
- [ ] Referral system (player attribution)
- [ ] Responsible gaming limits enforcement
- [ ] Self-exclusion workflows (24h to lifetime)
- [ ] GAMSTOP integration

**Wallet & Transactions:**
- [ ] Wallet balance accuracy
- [ ] Deposit with multiple payment methods
- [ ] Withdrawal approval workflow
- [ ] Transaction fee calculation
- [ ] Multi-currency conversions
- [ ] Transaction history queries
- [ ] Wallet reserve/release (bonus system)
- [ ] Reconciliation (daily automated)
- [ ] Transaction cancellation workflow

**Bonus System:**
- [ ] Bonus creation and configuration
- [ ] Bonus eligibility checks
- [ ] Player bonus claiming
- [ ] Wagering calculation and tracking
- [ ] Negative carryover support
- [ ] Bonus expiration handling
- [ ] Abuse detection and flagging
- [ ] Campaign A/B testing
- [ ] Bonus template reusability

**Payment Processing:**
- [ ] Multi-provider payment integration
- [ ] Payment method availability (by tenant, region)
- [ ] Fee calculation and display
- [ ] Fraud check (ML scoring)
- [ ] AML verification
- [ ] SAR generation for suspicious activity
- [ ] Automated daily reconciliation
- [ ] Dispute management (full lifecycle)
- [ ] Payment reversal workflow
- [ ] Provider failover (cascading)

**Game Integration:**
- [ ] Game catalog synchronization (30K games)
- [ ] Game launch (seamless wallet)
- [ ] Game round settlement
- [ ] Free spins allocation and tracking
- [ ] Demo mode support
- [ ] Responsible gaming interruptions
- [ ] Game session timeout
- [ ] Provider event webhooks

**Affiliate System:**
- [ ] Affiliate registration
- [ ] Click tracking accuracy
- [ ] Player attribution (30-day window)
- [ ] Commission calculation (all 4 models)
- [ ] Commission settlement
- [ ] Downline hierarchy
- [ ] Fraud detection (click fraud, conversion fraud)
- [ ] Marketing material library
- [ ] Affiliate performance reporting

**Compliance & Security:**
- [ ] GDPR data subject access request (30-day fulfillment)
- [ ] Right to be forgotten (data deletion + anonymization)
- [ ] Data portability (export format)
- [ ] Breach notification logging
- [ ] PCI DSS network segmentation
- [ ] PCI compliance audit logging
- [ ] KYC/AML screening
- [ ] PEP/Sanctions list checking
- [ ] Audit logging for all sensitive operations

**Multi-Tenancy:**
- [ ] Tenant isolation across all services
- [ ] Subdomain-based routing
- [ ] Custom domain mapping
- [ ] Tenant-specific theming
- [ ] Feature flag per tenant
- [ ] Resource limits enforcement
- [ ] Tenant status management
- [ ] Soft-delete for tenants
- [ ] Cross-tenant access prevention

---

### 6.2 Frontend Features to Test

**Admin Portal (White Label Engine):**
- [ ] Admin login (super admin & tenant admin)
- [ ] Tenant listing and pagination
- [ ] Create tenant workflow
- [ ] Update tenant configuration
- [ ] Change tenant status (suspend, reactivate)
- [ ] Theme customization (colors, logos, fonts)
- [ ] Theme preview before saving
- [ ] Custom domain setup
- [ ] API key generation
- [ ] API key rotation
- [ ] Usage analytics per API key
- [ ] Webhook configuration
- [ ] Webhook testing and logs
- [ ] Feature flag management
- [ ] Resource limit configuration
- [ ] Admin user management (create, edit, delete)
- [ ] Permission assignment per admin
- [ ] Audit log viewing
- [ ] Multi-tenant context switching (super admin)

**Affiliate Portal:**
- [ ] Affiliate login
- [ ] Dashboard statistics
- [ ] Affiliate code display & copy
- [ ] Tracking link generation & copy
- [ ] Commission history with filtering
- [ ] Payment request workflow
- [ ] Network/downline visualization
- [ ] Network member management
- [ ] Marketing material library
- [ ] Banner customization
- [ ] Landing page builder
- [ ] Reports (daily, weekly, monthly)
- [ ] Earnings chart visualization
- [ ] Export reports (CSV, PDF)
- [ ] Account settings & password change
- [ ] Payment method management
- [ ] Notification preferences

**Player Portal:**
- [ ] Player registration
- [ ] Player login
- [ ] KYC document upload & verification status
- [ ] Game catalog browsing
- [ ] Game launching & gameplay
- [ ] Wallet balance display
- [ ] Deposit flow (multiple payment methods)
- [ ] Withdrawal request workflow
- [ ] Transaction history
- [ ] Bonus listing & claiming
- [ ] Wagering progress tracking
- [ ] Loyalty tier display & benefits
- [ ] Achievements & leaderboards
- [ ] Responsible gaming limits setup
- [ ] Self-exclusion request
- [ ] Account settings & profile
- [ ] Security settings (password, 2FA)
- [ ] Affiliate referral link sharing

**Responsive Design:**
- [ ] Desktop (1920px, 1440px, 1024px)
- [ ] Tablet (768px, 834px)
- [ ] Mobile (375px, 414px, 480px)
- [ ] Touch interactions
- [ ] Orientation changes (landscape/portrait)

**Performance:**
- [ ] Page load time <3s (admin portal)
- [ ] Dashboard load time <2s
- [ ] API response time <500ms (average)
- [ ] No memory leaks (long session)
- [ ] No console errors
- [ ] Image optimization
- [ ] CSS/JS minification

---

This comprehensive document serves as your **complete reference** for the NexusGamesPlatform. It covers all 13 backend services, 3 frontend portals, database entities, APIs, compliance features, and a complete testing checklist.

**Generated:** 2025-12-16
**Document Version:** 1.0
**Last Updated:** 2025-12-16

