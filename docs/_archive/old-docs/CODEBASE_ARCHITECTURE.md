# NexusGames Platform - Codebase Architecture Reference

## Overview

This document provides a comprehensive reference for the NexusGames multi-tenant gaming platform architecture. Use this to avoid repeated codebase exploration.

---

## Repository Structure

### Backend (NexusGamesPlatform)
```
NexusGamesPlatform/
├── agents/
│   ├── auth-service/          # Centralized authentication
│   ├── gammatrix-core/        # Player management, wallets
│   ├── bonus-engine/          # Bonus campaigns, player bonuses
│   ├── money-matrix/          # Payments, transactions, withdrawals
│   ├── partner-matrix/        # Affiliates, commissions
│   ├── casino-engine/         # Game aggregation
│   ├── white-label-engine/    # Tenant management
│   └── aggregator-integration/
├── shared/                    # Shared libraries
├── infra/                     # Kubernetes manifests
└── docs/                      # Documentation
```

### Frontend (NexusGamesFrontend)
```
NexusGamesFrontend/
├── nexus-admin-portal/        # Super admin & tenant admin
├── nexus-player-portal/       # Player-facing frontend
└── nexus-affilator-portal/    # Affiliate dashboard
```

---

## Backend Services

### 1. auth-service
**Purpose:** Centralized identity and authentication

**Key Entities:**
- `User` - Central user table with `tenantId`
  - Fields: id, email, passwordHash, type (PLAYER|AFFILIATE|ADMIN|SUPER_ADMIN|SERVICE), tenantId, roles, permissions

**JWT Payload:**
```typescript
interface JwtPayload {
  sub: string;           // User UUID
  email: string;
  type: 'PLAYER' | 'AFFILIATE' | 'ADMIN' | 'SUPER_ADMIN' | 'SERVICE';
  tenantId: string;
  roles: string[];
  permissions?: string[];
  iat: number;
  exp: number;
}
```

**Key Files:**
- `src/modules/auth/auth.controller.ts`
- `src/modules/identity/identity.service.ts`
- `src/internal/internal.controller.ts`

---

### 2. gammatrix-core
**Purpose:** Player domain, wallets, game history

**Key Entities:**
- `Player` - Player profiles with `tenantId`
- `Wallet` - Player wallets with `tenantId`
- `Transaction` - Wallet transactions

**Tenant Isolation:**
- All player queries filter by `tenantId`
- JWT validation via auth-service introspect

**Key Files:**
- `src/modules/player/player.controller.ts`
- `src/modules/auth/auth.controller.ts`
- `src/modules/auth/strategies/jwt.strategy.ts`
- `src/common/guards/tenant.guard.ts`
- `src/common/decorators/tenant-scope.decorator.ts`

---

### 3. bonus-engine
**Purpose:** Bonus campaigns, templates, player bonuses

**Key Entities (TypeORM):**
```typescript
// Bonus - Campaign definition
@Entity('bonuses')
class Bonus {
  tenantId: string;       // TENANT SCOPED
  type: BonusType;        // WELCOME, DEPOSIT, NO_DEPOSIT, FREE_SPINS
  status: BonusStatus;    // ACTIVE, INACTIVE, EXPIRED, DRAFT
  amount: number;
  percentage: number;
  wageringMultiplier: number;
  validityDays: number;
  eligibilityCriteria: Record<string, any>;
  gameContributions: Record<string, number>;
  bonusCode: string;
}

// PlayerBonus - Player's claimed bonuses
@Entity('player_bonuses')
class PlayerBonus {
  tenantId: string;       // TENANT SCOPED
  playerId: string;
  bonusId: string;
  status: PlayerBonusStatus;
  bonusAmount: number;
  wageringRequired: number;
  wageringCompleted: number;
  expiresAt: Date;
}

// BonusTemplate - Reusable templates
@Entity('bonus_templates')
class BonusTemplate {
  tenantId: string;       // TENANT SCOPED
  category: TemplateCategory;
  bonusType: BonusType;
  defaultConfig: {...};
}
```

**Service Layer Pattern:**
```typescript
async findAll(tenantId: string, filters?: BonusFilters): Promise<Bonus[]> {
  const query = this.bonusRepo.createQueryBuilder('bonus');
  query.where('bonus.tenantId = :tenantId', { tenantId });  // ALWAYS filter by tenant
  return query.getMany();
}
```

**Key Files:**
- `src/modules/bonus/entities/bonus.entity.ts`
- `src/modules/bonus/entities/player-bonus.entity.ts`
- `src/modules/bonus/entities/bonus-template.entity.ts`
- `src/modules/bonus/bonus.service.ts`
- `src/modules/bonus/bonus.controller.ts`

---

### 4. money-matrix
**Purpose:** Payment processing, withdrawals, reconciliation

**Key Entities (TypeORM):**
```typescript
// Transaction
@Entity('transactions')
class Transaction {
  userId: string;
  tenantId: string;           // TENANT SCOPED (nullable for legacy)
  type: TransactionType;       // deposit, withdrawal, p2p_transfer, refund
  status: TransactionStatus;   // pending, processing, success, failed
  amount: string;
  fee: string;
  paymentMethod: string;
  providerId: string;
  idempotencyKey: string;      // Prevent duplicates
}

// WithdrawalApproval
@Entity('withdrawal_approvals')
class WithdrawalApproval {
  transactionId: string;
  userId: string;
  tenantId: string;           // TENANT SCOPED
  status: ApprovalStatus;      // PENDING, APPROVED, REJECTED
  tier: ApprovalTier;          // TIER_1_AUTO, TIER_2_REVIEW, etc.
  fraudScore: number;
  kycLevel: string;
  triggeredRules: {...}[];
}

// PaymentProvider - GLOBAL (shared across tenants)
@Entity('payment_providers')
class PaymentProvider {
  code: string;                // stripe, paypal, etc.
  config: {...};               // API keys, secrets
  supportedCurrencies: string[];
  supportedCountries: string[];
  // Note: No tenantId - providers are global
}
```

**Key Files:**
- `src/modules/transactions/entities/transaction.entity.ts`
- `src/modules/providers/entities/provider.entity.ts`
- `src/modules/withdrawal-approval/entities/withdrawal-approval.entity.ts`
- `src/modules/transactions/services/transaction.service.ts`

---

### 5. partner-matrix
**Purpose:** Affiliate management, commissions

**Key Entities (Prisma):**
```prisma
model Affiliate {
  id            String @id @default(uuid())
  code          String @unique        // AFF + 6 chars
  type          AffiliateType         // AFFILIATE, AGENT, MASTER_AGENT
  parentId      String?
  companyName   String
  contactEmail  String
  kycStatus     KycStatus
  // Note: NO tenantId - affiliates are GLOBAL
}

model CommissionDeal {
  affiliateId        String
  dealType           DealType           // REVENUE_SHARE, CPA, HYBRID
  revSharePercentage Decimal?
  cpaAmount          Decimal?
  tieredRates        Json?
  productRates       Json?
}

model Commission {
  affiliateId      String
  playerId         String
  commissionAmount Decimal
  status           CommissionStatus
}
```

**IMPORTANT:** Partner-matrix does NOT have tenant isolation in database schema. Affiliates operate across a shared network.

**Key Files:**
- `prisma/schema.prisma`
- `src/modules/auth/auth.controller.ts`
- `src/modules/affiliate/affiliate.service.ts`
- `src/modules/commission/commission.service.ts`

---

### 6. white-label-engine
**Purpose:** Tenant management, theming, configuration

**Key Entities (TypeORM):**
```typescript
// Tenant - Root entity
@Entity('tenants')
class Tenant {
  id: string;
  name: string;
  slug: string;               // unique slug
  subdomain: string;          // unique subdomain
  status: TenantStatus;       // ACTIVE, SUSPENDED, PENDING, TRIAL
  tier: TenantTier;           // FREE, STARTER, PROFESSIONAL, ENTERPRISE
  ownerEmail: string;
  resourceLimits: {
    maxPlayers?: number;
    maxApiCallsPerDay?: number;
    maxCustomDomains?: number;
  };
  isActive: boolean;
}

// TenantConfig - Feature flags & settings
@Entity('tenant_configs')
class TenantConfig {
  tenantId: string;
  featureFlags: {
    kyc: boolean;
    bonusEngine: boolean;
    affiliates: boolean;
    // ... many more
  };
  pricing: {...};
  limits: {...};
  jurisdictions: {...};
  paymentMethods: {...};
  compliance: {...};
}

// TenantTheme - Branding
@Entity('tenant_themes')
class TenantTheme {
  tenantId: string;
  brandName: string;
  logoUrl: string;
  colors: {...};
  typography: {...};
  customCss: string;
}

// TenantApiKey - API access
@Entity('tenant_api_keys')
class TenantApiKey {
  tenantId: string;
  key: string;
  secret: string;           // bcrypt hashed
  scope: ApiKeyScope;       // READ, WRITE, FULL
  rateLimitPerMinute: number;
  permissions: {...};
}

// TenantDomain - Custom domains
@Entity('tenant_domains')
class TenantDomain {
  tenantId: string;
  domain: string;
  dnsVerified: boolean;
  sslCertificate: {...};
}
```

**Tenant Resolution Middleware:**
```typescript
// Priority: Custom Domain > Subdomain > X-Tenant-ID header > X-Tenant-Slug header
class TenantResolverMiddleware {
  async use(req, res, next) {
    // 1. Try custom domain lookup
    // 2. Try subdomain (tenant.nexusgames.xyz)
    // 3. Try X-Tenant-ID header
    // 4. Try X-Tenant-Slug header
    req.tenant = tenant;
    req.tenantId = tenant.id;
  }
}
```

**Key Files:**
- `src/modules/tenant/entities/tenant.entity.ts`
- `src/modules/tenant/entities/tenant-config.entity.ts`
- `src/modules/tenant/entities/tenant-theme.entity.ts`
- `src/modules/api/entities/tenant-api-key.entity.ts`
- `src/middleware/tenant-resolver.middleware.ts`
- `src/modules/tenant/tenant.service.ts`

---

## Frontend Portals

### 1. nexus-admin-portal
**Purpose:** Super admin and tenant admin dashboard

**Key Components:**

| Component | Path | Purpose |
|-----------|------|---------|
| AuthContext | `src/context/AuthContext.tsx` | Admin auth state, roles, permissions |
| useTenantContext | `src/hooks/useTenantContext.ts` | Tenant filtering logic |
| usePermission | `src/hooks/usePermission.ts` | Permission checking |
| apiClient | `src/services/apiClient.ts` | API communication |
| tenant utils | `src/services/tenant.ts` | Subdomain detection |
| PermissionGate | `src/components/common/PermissionGate.tsx` | UI permission gating |
| ProtectedRoute | `src/components/common/ProtectedRoute.tsx` | Route protection |

**Tenant Context Hook:**
```typescript
function useTenantContext() {
  const { admin, isSuperAdmin, isTenantAdmin } = useAuth();

  // Super admin: null (all tenants) or selected tenant
  // Tenant admin: always their tenantId from JWT
  const tenantId = useMemo(() => {
    if (isTenantAdmin) return admin?.tenantId;
    return selectedTenant;  // Super admin's choice
  }, [isTenantAdmin, admin?.tenantId, selectedTenant]);

  const withTenantFilter = (filters) => {
    return tenantId ? { ...filters, tenantId } : filters;
  };

  return { tenantId, isSuperAdmin, isTenantAdmin, withTenantFilter };
}
```

**Role Definitions:**
```typescript
type AdminRole = 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'ADMIN' | 'SUPPORT' | 'FINANCE' | 'COMPLIANCE';

const roleRouteAccess = {
  SUPER_ADMIN: ['*'],
  TENANT_ADMIN: ['/dashboard', '/players', '/games', '/bonuses', '/financial', '/partners', '/settings', '/admin-users'],
  ADMIN: ['/dashboard', '/players', '/games', '/bonuses', '/financial', '/partners', '/settings'],
  SUPPORT: ['/dashboard', '/players', '/compliance'],
  FINANCE: ['/dashboard', '/financial', '/reports', '/partners'],
  COMPLIANCE: ['/dashboard', '/players', '/compliance', '/reports'],
};
```

**Permission Format:**
```typescript
// Format: "resource:action"
// Examples: "players:view", "players:edit", "bonuses:create", "financial:adjust"
// Wildcards: "players:*", "*:*"
```

**Key Pages:**
- `src/pages/PlayersPage.tsx` - Player management with tenant filter
- `src/pages/BonusesPage.tsx` - Bonus campaigns (GraphQL)
- `src/pages/FinancialPage.tsx` - Transactions & withdrawals with tenant filter
- `src/pages/TenantsPage.tsx` - Tenant management (super admin only)
- `src/pages/AdminUsersPage.tsx` - Admin user management

---

### 2. nexus-affilator-portal
**Purpose:** Affiliate self-service dashboard

**Key Components:**

| Component | Path | Purpose |
|-----------|------|---------|
| AuthContext | `contexts/AuthContext.tsx` | Affiliate auth |
| apiService | `services/api.ts` | API client |
| Dashboard | `pages/Dashboard.tsx` | Overview stats |
| Commissions | `pages/Commissions.tsx` | Commission history |
| Network | `pages/Network.tsx` | Downline management |
| Payments | `pages/Payments.tsx` | Payment requests |

**API Base URL:** `https://api.staging.nexusgames.xyz/partner`

**Auth Flow:**
```typescript
// Login returns affiliate profile + tokens
const response = await apiService.login({ email, password });
// { accessToken, refreshToken, affiliate: { id, code, companyName, type, status } }

// Token stored in localStorage
localStorage.setItem('accessToken', token);
```

**Key Endpoints:**
- `POST /auth/login` - Affiliate login
- `GET /auth/me` - Current affiliate profile
- `GET /reports/dashboard/:affiliateId` - Dashboard stats
- `GET /commissions` - Commission history
- `GET /affiliates/:id/downline` - Network tree
- `GET /payments/history/:affiliateId` - Payment history

**IMPORTANT:** No explicit tenant isolation - affiliates access their own data via affiliateId in JWT.

---

### 3. nexus-player-portal
**Purpose:** Player-facing gaming frontend

**NOTE:** Directory was not found at expected path. May be in different location or using different naming.

---

## API Gateway (Kong)

**Route Mapping:**
| Route Pattern | Service | Port |
|--------------|---------|------|
| `/api/v1/auth/*` | gammatrix-core | 8001 |
| `/api/v1/players/*` | gammatrix-core | 8001 |
| `/api/v1/wallets/*` | gammatrix-core | 8001 |
| `/api/v1/transactions/*` | gammatrix-core | 8001 |
| `/auth/*` | auth-service | 3000 |
| `/partner/*` | partner-matrix | 3002 |
| `/bonus/*` | bonus-engine | 3003 |
| `/money/*` | money-matrix | 3004 |
| `/whitelabel/*` | white-label-engine | 3005 |
| `/games/*` | casino-engine | 3006 |

---

## Tenant Isolation Summary

| Service | Has tenantId | Isolation Level |
|---------|-------------|-----------------|
| auth-service | Yes | Full - User table |
| gammatrix-core | Yes | Full - Player, Wallet |
| bonus-engine | Yes | Full - Bonus, PlayerBonus, Template |
| money-matrix | Yes (partial) | Transaction, WithdrawalApproval |
| partner-matrix | **NO** | None - Global affiliate network |
| white-label-engine | Yes | Full - Tenant is root entity |
| admin-portal | Yes | Frontend filter via useTenantContext |
| affiliate-portal | No | Affiliate-scoped via JWT |

---

## Security Patterns

### JWT Validation
```typescript
// All services extract tenantId from JWT
const tenantId = req.user?.tenantId;
if (!tenantId) throw new BadRequestException('Tenant ID required');
```

### Service-Layer Guard
```typescript
// Always include tenantId in queries
const query = this.repo.createQueryBuilder('entity')
  .where('entity.tenantId = :tenantId', { tenantId });
```

### Frontend Filter Injection
```typescript
// Auto-add tenantId to all API calls
const filtersWithTenant = withTenantFilter(filters);
const data = await apiClient.getPlayers(filtersWithTenant);
```

### Super Admin Bypass
```typescript
if (user.roles?.includes('SUPER_ADMIN')) {
  return true; // Can access any tenant
}
if (user.tenantId !== requestedTenantId) {
  throw new ForbiddenException('Access denied');
}
```

---

## Common Patterns

### Creating Tenant-Scoped Entity
```typescript
async create(tenantId: string, dto: CreateDto) {
  const entity = this.repo.create({ ...dto, tenantId });
  return this.repo.save(entity);
}
```

### Fetching with Tenant Filter
```typescript
async findAll(tenantId: string, filters?: Filters) {
  const query = this.repo.createQueryBuilder('e')
    .where('e.tenantId = :tenantId', { tenantId });

  if (filters?.status) {
    query.andWhere('e.status = :status', { status: filters.status });
  }

  return query.getMany();
}
```

### Update with Tenant Validation
```typescript
async update(tenantId: string, id: string, updates: Partial<Entity>) {
  const entity = await this.findOne(tenantId, id);
  delete updates.tenantId; // Prevent tenant hijacking
  Object.assign(entity, updates);
  return this.repo.save(entity);
}
```

### Cross-Tenant Access Check
```typescript
private validateTenantAccess(entity: any, tenantId: string): void {
  if (entity.tenantId !== tenantId) {
    this.logger.warn(`Cross-tenant access attempt: ${tenantId} → ${entity.tenantId}`);
    throw new ForbiddenException('Access denied');
  }
}
```

---

*Document Generated: 2025-12-10*
*Last Updated: 2025-12-10*
