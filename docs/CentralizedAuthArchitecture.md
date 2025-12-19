# Centralized Auth Architecture

## 1. Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              API GATEWAY (Kong)                              │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
        ┌─────────────────────────────┼─────────────────────────────┐
        ▼                             ▼                             ▼
┌───────────────┐           ┌─────────────────┐           ┌─────────────────┐
│  Auth Routes  │           │  Player Routes  │           │ Affiliate Routes│
│ /auth/*       │           │  /players/*     │           │ /affiliates/*   │
└───────────────┘           └─────────────────┘           └─────────────────┘
        │                             │                             │
        ▼                             ▼                             ▼
┌───────────────┐           ┌─────────────────┐           ┌─────────────────┐
│ AUTH-SERVICE  │◄──────────│ GAMMATRIX-CORE  │           │ PARTNER-MATRIX  │
│ (Identity)    │  sync     │ (Player Domain) │           │(Affiliate Domain│
│               │◄──────────┤                 │           │                 │
│ - User table  │  validate │ - Player table  │           │ - Affiliate tbl │
│ - Sessions    │           │ - Wallets       │           │ - Commissions   │
│ - Tokens      │           │ - Game history  │           │ - Campaigns     │
└───────────────┘           └─────────────────┘           └─────────────────┘
        │                             │                             │
        │                    ┌────────┴────────┐                    │
        │                    ▼                 ▼                    │
        │           ┌──────────────┐  ┌──────────────┐              │
        └──────────►│ MONEY-MATRIX │  │ BONUS-ENGINE │◄─────────────┘
          validate  │              │  │              │    validate
                    └──────────────┘  └──────────────┘
                             │                │
                             ▼                ▼
                    ┌──────────────────────────────┐
                    │       CASINO-ENGINE          │
                    │  (aggregator-integration)    │
                    └──────────────────────────────┘
```

---

## 2. Database Schema (Final State)

### auth-service.User (Source of Truth for Identity)
```sql
-- Already exists, minor additions needed
CREATE TABLE "User" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL,
  username VARCHAR(255),
  password_hash VARCHAR(255) NOT NULL,
  type VARCHAR(20) NOT NULL CHECK (type IN ('PLAYER', 'AFFILIATE', 'ADMIN', 'SUPER_ADMIN', 'SERVICE')),
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  tenant_id VARCHAR(50) NOT NULL DEFAULT 'default',
  roles JSONB DEFAULT '[]',
  permissions JSONB DEFAULT '[]',  -- ADD: explicit permissions
  metadata JSONB DEFAULT '{}',
  email_verified BOOLEAN DEFAULT FALSE,
  mfa_enabled BOOLEAN DEFAULT FALSE,
  mfa_secret VARCHAR(255),
  last_login_at TIMESTAMP,
  last_login_ip VARCHAR(45),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),

  UNIQUE(email, tenant_id)
);

CREATE INDEX idx_user_type ON "User"(type);
CREATE INDEX idx_user_tenant ON "User"(tenant_id);
```

### gammatrix-core.Player (Domain Data Only)
```sql
-- Remove: password, auth fields
-- Keep: domain-specific data
CREATE TABLE "Player" (
  id UUID PRIMARY KEY,  -- Same as auth-service User.id
  tenant_id VARCHAR(50) NOT NULL,
  -- Remove: email, username, password (auth-service owns these)

  -- Domain data
  first_name VARCHAR(100),
  last_name VARCHAR(100),
  date_of_birth DATE,
  country VARCHAR(3),
  phone VARCHAR(20),

  -- Gaming specific
  vip_tier VARCHAR(20) DEFAULT 'BRONZE',
  kyc_verified BOOLEAN DEFAULT FALSE,
  kyc_data JSONB,
  currency VARCHAR(3) DEFAULT 'USD',
  responsible_gaming_limits JSONB,

  -- Stats
  registration_ip INET,
  last_login_ip INET,
  last_login_at TIMESTAMP,
  login_count INTEGER DEFAULT 0,

  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),

  FOREIGN KEY (id) REFERENCES nothing -- conceptual link to auth-service
);
```

### partner-matrix.Affiliate (Domain Data Only)
```sql
-- Remove: passwordHash (auth-service owns)
-- Keep: domain-specific data
model Affiliate {
  id            String   @id @default(uuid())  // Same as auth-service User.id
  code          String   @unique               // AFF + 6 chars
  type          AffiliateType @default(AFFILIATE)
  parentId      String?

  // Business data
  companyName   String
  contactEmail  String   // Display only, not for auth
  tierLevel     Int      @default(1)
  defaultCurrency String @default("USD")

  // Remove: passwordHash, apiKey (move to auth-service)
  status        AffiliateStatus @default(PENDING)

  // Relations
  deals         CommissionDeal[]
  commissions   Commission[]
  // ...
}
```

---

## 3. JWT Token Payload Structure

```typescript
// Standard payload for ALL user types
interface JwtPayload {
  sub: string;          // User UUID (auth-service.User.id)
  email: string;
  type: 'PLAYER' | 'AFFILIATE' | 'ADMIN' | 'SUPER_ADMIN' | 'SERVICE';
  tenantId: string;
  roles: string[];      // ['player', 'vip_player'] or ['affiliate', 'master_affiliate']
  permissions?: string[]; // Optional granular permissions
  iat: number;
  exp: number;
}

// Type-specific additional claims (in metadata, not base payload)
interface PlayerClaims {
  vipTier?: string;
  kycVerified?: boolean;
}

interface AffiliateClaims {
  code: string;         // Affiliate code for tracking
  tierLevel: number;
}

interface AdminClaims {
  department?: string;
}
```

---

## 4. API Contracts

### Registration Endpoints

```typescript
// auth-service: POST /api/v1/auth/register
interface RegisterRequest {
  email: string;
  password: string;
  type: 'PLAYER' | 'AFFILIATE';  // ADMIN created differently
  tenantId?: string;             // Default: 'default'
  metadata?: {
    // PLAYER
    firstName?: string;
    lastName?: string;
    country?: string;
    currency?: string;
    affiliateCode?: string;      // For attribution

    // AFFILIATE
    companyName?: string;
    website?: string;
    referralCode?: string;       // Parent affiliate
  };
}

interface RegisterResponse {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    type: string;
    roles: string[];
  };
}
```

### Login Endpoint
```typescript
// auth-service: POST /api/v1/auth/login
interface LoginRequest {
  email: string;
  password: string;
  tenantId?: string;
}

interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    type: string;
    roles: string[];
  };
}
```

### Token Introspection (Service-to-Service)
```typescript
// auth-service: POST /api/v1/internal/tokens/introspect
// Header: X-Internal-Api-Key: <service-key>

interface IntrospectRequest {
  token: string;
}

interface IntrospectResponse {
  valid: boolean;
  payload?: JwtPayload;
  error?: string;
}
```

---

## 5. Registration Flows

### Scenario 1: New Player Registration

```
Client                 Auth-Service              Gammatrix-Core
  │                         │                          │
  │ POST /auth/register     │                          │
  │ {type: PLAYER, ...}     │                          │
  │────────────────────────►│                          │
  │                         │                          │
  │                         │ 1. Validate email unique │
  │                         │ 2. Hash password         │
  │                         │ 3. Create User record    │
  │                         │    (id: UUID)            │
  │                         │                          │
  │                         │ POST /internal/players   │
  │                         │ {userId: UUID, metadata} │
  │                         │─────────────────────────►│
  │                         │                          │
  │                         │                          │ Create Player
  │                         │                          │ (id = userId)
  │                         │                          │ Create Wallet
  │                         │                          │
  │                         │◄─────────────────────────│ 200 OK
  │                         │                          │
  │                         │ 4. Generate tokens       │
  │◄────────────────────────│                          │
  │ {accessToken, user}     │                          │
```

### Scenario 2: Existing Affiliate Login

```
Client                 Auth-Service              Partner-Matrix
  │                         │                          │
  │ POST /auth/login        │                          │
  │ {email, password}       │                          │
  │────────────────────────►│                          │
  │                         │                          │
  │                         │ 1. Find User by email    │
  │                         │ 2. Verify password       │
  │                         │ 3. Check type=AFFILIATE  │
  │                         │                          │
  │                         │ GET /internal/affiliates/{id}
  │                         │─────────────────────────►│
  │                         │                          │ Fetch affiliate
  │                         │◄─────────────────────────│ {code, tier...}
  │                         │                          │
  │                         │ 4. Add affiliate claims  │
  │                         │ 5. Generate tokens       │
  │◄────────────────────────│                          │
  │ {accessToken, user}     │                          │
```

### Scenario 3: Admin Creates Admin User

```
Admin Portal           Auth-Service
  │                         │
  │ POST /admin/users       │
  │ {email, role: ADMIN}    │
  │ Auth: Bearer <admin>    │
  │────────────────────────►│
  │                         │
  │                         │ 1. Verify caller is ADMIN/SUPER_ADMIN
  │                         │ 2. Create User (type: ADMIN)
  │                         │ 3. Generate temp password
  │                         │ 4. Send invite email
  │◄────────────────────────│
  │ {userId, tempPassword}  │
```

### Scenario 4: Service-to-Service (bonus-engine → money-matrix)

```
Bonus-Engine           Money-Matrix             Auth-Service
  │                         │                        │
  │ POST /wallets/credit    │                        │
  │ X-Service-Token: <svc>  │                        │
  │────────────────────────►│                        │
  │                         │                        │
  │                         │ POST /internal/introspect
  │                         │ {token: <svc>}         │
  │                         │───────────────────────►│
  │                         │                        │
  │                         │◄───────────────────────│
  │                         │ {valid, type: SERVICE} │
  │                         │                        │
  │                         │ Process request        │
  │◄────────────────────────│                        │
```

---

## 6. Migration Plan

### Phase 1: Auth-Service Enhancement (No Breaking Changes)
```bash
# 1. Add internal endpoints to auth-service
POST /internal/players       # Create player profile hook
POST /internal/affiliates    # Create affiliate profile hook
GET  /internal/users/:id     # Fetch user details

# 2. Add service account support
type: SERVICE in User table
Service tokens with long expiry
```

### Phase 2: Sync Existing Users to Auth-Service
```typescript
// Migration script (run once)
async function migratePlayersToAuthService() {
  const players = await gammatrixDb.query('SELECT * FROM "Player"');

  for (const player of players) {
    // Create in auth-service with SAME ID
    await authService.post('/internal/users/sync', {
      id: player.id,           // Preserve existing UUID
      email: player.email,
      passwordHash: player.password,  // Copy hash directly
      type: 'PLAYER',
      tenantId: player.tenantId,
      status: mapStatus(player.status),
    });
  }
}

async function migrateAffiliatesToAuthService() {
  const affiliates = await partnerDb.affiliate.findMany();

  for (const aff of affiliates) {
    await authService.post('/internal/users/sync', {
      id: aff.id,
      email: aff.contactEmail,
      passwordHash: aff.passwordHash,
      type: 'AFFILIATE',
      tenantId: 'default',
      metadata: { code: aff.code },
    });
  }
}
```

### Phase 3: Update Domain Services
```bash
# gammatrix-core changes:
1. Remove password column from Player table
2. Registration → calls auth-service first, then creates Player
3. Login → proxy to auth-service
4. Token validation → auth-service introspect

# partner-matrix changes:
1. Remove passwordHash from Affiliate model
2. Already delegates to auth-service (minimal changes)
```

### Phase 4: Update Consumer Services
```bash
# money-matrix, bonus-engine, casino-engine:
1. Token validation → auth-service /internal/introspect
2. Remove local JWT verification fallback
3. Use X-Internal-Api-Key for service calls
```

---

## 7. Code Changes Required

### auth-service
| File | Change |
|------|--------|
| `internal/internal.controller.ts` | Add `/internal/players`, `/internal/affiliates` endpoints |
| `identity/identity.service.ts` | Add hooks to call domain services on registration |
| `entities/user.entity.ts` | Add `permissions` field, `SERVICE` type |

### gammatrix-core
| File | Change |
|------|--------|
| `auth/auth.controller.ts` | Proxy login/register to auth-service |
| `auth/auth.service.ts` | Remove JWT signing, call auth-service |
| `player/entities/player.entity.ts` | Remove `password`, `email` (or keep email as display) |
| `auth/strategies/jwt.strategy.ts` | Validate via auth-service introspect |
| `internal/internal.controller.ts` | **ADD**: Accept player creation from auth-service |

### partner-matrix
| File | Change |
|------|--------|
| `auth/auth.service.ts` | Already delegates - verify flow |
| `prisma/schema.prisma` | Remove `passwordHash` field |
| `internal/internal.controller.ts` | **ADD**: Accept affiliate creation from auth-service |

### casino-engine
| File | Change |
|------|--------|
| `common/guards/jwt-auth.guard.ts` | Remove local JWT fallback |
| `clients/auth-service.client.ts` | Already exists - no change |

### money-matrix, bonus-engine
| File | Change |
|------|--------|
| `guards/jwt.guard.ts` | Add auth-service client, call introspect |
| `clients/auth-service.client.ts` | **ADD**: Copy from casino-engine |

---

## 8. Trade-off Analysis

| Approach | Pros | Cons | Recommendation |
|----------|------|------|----------------|
| **Sync (HTTP call during registration)** | Immediate consistency, simple error handling | Tight coupling, latency | ✅ Use for registration |
| **Async (Kafka events)** | Loose coupling, resilience | Eventual consistency, complex error handling | Use for non-critical updates |
| **Single DB** | Simple queries, transactions | Scaling limits, single point of failure | ❌ Avoid |
| **Distributed identity** | Service autonomy, resilience | Sync complexity, potential inconsistency | ✅ Current approach |

**Recommended Hybrid:**
- Registration: Sync HTTP (auth-service → domain service)
- Login/Token: Auth-service only
- Profile updates: Async events for cross-service sync
- Token validation: Cached introspection (Redis TTL 60s)

---

## 9. Service Account Tokens

```typescript
// Create service accounts in auth-service
const serviceAccounts = [
  { name: 'bonus-engine', permissions: ['wallet:credit', 'wallet:debit'] },
  { name: 'casino-engine', permissions: ['player:read', 'wallet:*'] },
  { name: 'gammatrix-core', permissions: ['*'] },
];

// Service token payload (long-lived)
interface ServiceTokenPayload {
  sub: string;           // service-account-id
  type: 'SERVICE';
  service: string;       // 'bonus-engine'
  permissions: string[];
  iat: number;
  exp: number;           // 1 year
}
```

---

## 10. Implementation Priority

1. **Phase 1**: Auth-service internal endpoints + service accounts
2. **Phase 2**: Migration scripts, sync existing users
3. **Phase 3**: Update gammatrix-core (biggest change)
4. **Phase 4**: Update remaining services, remove fallbacks
5. **Phase 5**: Testing, monitoring, rollback plan
