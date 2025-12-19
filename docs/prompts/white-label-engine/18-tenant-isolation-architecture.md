# Prompt 10: Multi-Tenant Isolation Architecture

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           KONG API GATEWAY                               │
│  (JWT Validation, Rate Limiting, Routing, Tenant Header Injection)      │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
        ┌───────────────────────────┼───────────────────────────┐
        │                           │                           │
        ▼                           ▼                           ▼
┌───────────────┐         ┌───────────────┐         ┌───────────────┐
│  WHITE-LABEL  │         │  AUTH-SERVICE │         │ GAMMATRIX-CORE│
│    ENGINE     │         │               │         │               │
│               │         │ User Entity   │         │ Player Entity │
│ Tenant Entity │◄───────►│ + tenantId    │◄───────►│ + tenantId    │
│ TenantConfig  │         │               │         │ Wallet Entity │
│ TenantTheme   │         │ JWT includes  │         │ + tenantId    │
└───────────────┘         │ tenantId claim│         └───────────────┘
        │                 └───────────────┘                 │
        │                         │                         │
        │                         ▼                         │
        │                 ┌───────────────┐                 │
        │                 │   BONUS-ENGINE│                 │
        │                 │   (NEEDS FIX) │                 │
        │                 │               │                 │
        │                 │ Bonus Entity  │◄────────────────┘
        │                 │ + tenantId *  │
        │                 │               │
        │                 │ * MISSING!    │
        │                 └───────────────┘
        │                         │
        ▼                         ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         KAFKA EVENT BUS                                  │
│  Events carry tenantId: player.registered, bonus.claimed, etc.          │
└─────────────────────────────────────────────────────────────────────────┘
```

## Tenant Resolution Flow

```
Request arrives at Kong
          │
          ▼
┌─────────────────────────────┐
│ 1. Extract hostname         │
│    example.com              │
└─────────────────────────────┘
          │
          ▼
┌─────────────────────────────┐
│ 2. Custom Domain Lookup     │
│    TenantDomain table       │
│    WHERE domain = hostname  │
│    AND dnsVerified = true   │
└─────────────────────────────┘
          │
    Found?─┴─Not Found
       │         │
       │         ▼
       │  ┌─────────────────────────────┐
       │  │ 3. Subdomain Resolution     │
       │  │    tenant.nexusgames.xyz    │
       │  │    → extract "tenant"       │
       │  │    → lookup by subdomain    │
       │  └─────────────────────────────┘
       │         │
       │    Found?─┴─Not Found
       │       │         │
       │       │         ▼
       │       │  ┌─────────────────────────────┐
       │       │  │ 4. Header Resolution        │
       │       │  │    X-Tenant-ID header       │
       │       │  │    X-Tenant-Slug header     │
       │       │  └─────────────────────────────┘
       │       │         │
       ▼       ▼         ▼
┌─────────────────────────────┐
│ Set req.tenant              │
│ Set req.tenantId            │
│ Validate tenant.isActive    │
└─────────────────────────────┘
          │
          ▼
┌─────────────────────────────┐
│ Continue to route handler   │
│ tenantId available in ctx   │
└─────────────────────────────┘
```

## Database Isolation Strategy

### Option A: Row-Level Isolation (Current)
```sql
-- All entities have tenantId column
-- Queries MUST filter by tenantId

SELECT * FROM players WHERE tenant_id = $1 AND email = $2;
SELECT * FROM bonuses WHERE tenant_id = $1 AND status = 'ACTIVE';

-- Indices for performance
CREATE INDEX idx_players_tenant ON players(tenant_id);
CREATE INDEX idx_players_tenant_email ON players(tenant_id, email);
```

### Option B: Row-Level Security (PostgreSQL RLS) - Recommended Enhancement
```sql
-- Enable RLS on tables
ALTER TABLE players ENABLE ROW LEVEL SECURITY;
ALTER TABLE bonuses ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallets ENABLE ROW LEVEL SECURITY;

-- Create policy
CREATE POLICY tenant_isolation ON players
  USING (tenant_id = current_setting('app.current_tenant')::uuid);

-- Set tenant in session before queries
SET app.current_tenant = 'tenant-uuid';
SELECT * FROM players; -- Automatically filtered
```

### Option C: Schema-per-Tenant (Not Recommended for this scale)
```sql
-- Each tenant gets own schema
CREATE SCHEMA tenant_casino_royale;
CREATE SCHEMA tenant_sportsbet365;

-- Tables duplicated per schema
tenant_casino_royale.players
tenant_sportsbet365.players
```

## Service-Level Isolation Implementation

### Base Service Pattern
```typescript
// base-tenant.service.ts
export abstract class BaseTenantService<T> {
  constructor(
    protected readonly repository: Repository<T>,
    protected readonly logger: Logger,
  ) {}

  protected addTenantFilter(
    queryBuilder: SelectQueryBuilder<T>,
    tenantId: string,
    alias: string = 'entity',
  ): SelectQueryBuilder<T> {
    return queryBuilder.andWhere(`${alias}.tenantId = :tenantId`, { tenantId });
  }

  protected validateTenantAccess(entity: any, tenantId: string): void {
    if (entity.tenantId !== tenantId) {
      this.logger.warn(`Cross-tenant access attempt: ${tenantId} tried to access ${entity.tenantId}`);
      throw new ForbiddenException('Access denied');
    }
  }
}
```

### Bonus Service with Tenant Isolation
```typescript
// bonus.service.ts
@Injectable()
export class BonusService extends BaseTenantService<Bonus> {
  async findAll(tenantId: string, filters?: BonusFilters): Promise<Bonus[]> {
    const query = this.repository.createQueryBuilder('bonus');

    // ALWAYS apply tenant filter first
    this.addTenantFilter(query, tenantId, 'bonus');

    if (filters?.status) {
      query.andWhere('bonus.status = :status', { status: filters.status });
    }

    return query.getMany();
  }

  async claimBonus(tenantId: string, playerId: string, bonusId: string): Promise<PlayerBonus> {
    // Fetch with tenant validation
    const bonus = await this.repository.findOne({
      where: { id: bonusId, tenantId }  // tenantId in WHERE clause
    });

    if (!bonus) {
      throw new NotFoundException('Bonus not found');
    }

    // Double-check tenant ownership
    this.validateTenantAccess(bonus, tenantId);

    // Create player bonus with tenant
    const playerBonus = this.playerBonusRepo.create({
      playerId,
      bonusId,
      tenantId,  // ALWAYS include tenantId
      status: PlayerBonusStatus.ACTIVE,
    });

    return this.playerBonusRepo.save(playerBonus);
  }
}
```

## JWT Token Structure

```json
{
  "sub": "player-uuid",
  "email": "player@example.com",
  "type": "PLAYER",
  "tenantId": "tenant-uuid",
  "roles": ["player"],
  "iat": 1704067200,
  "exp": 1704153600
}
```

### Guard Implementation
```typescript
// tenant-auth.guard.ts
@Injectable()
export class TenantAuthGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    // Get tenant from JWT
    const userTenantId = request.user?.tenantId;

    // Get tenant from request context (resolved by middleware)
    const requestTenantId = request.tenantId;

    // Super admins bypass tenant check
    if (request.user?.roles?.includes('SUPER_ADMIN')) {
      return true;
    }

    // Regular users must match tenant
    if (userTenantId !== requestTenantId) {
      throw new ForbiddenException('Access denied to this tenant');
    }

    return true;
  }
}
```

## Kafka Event Tenant Propagation

### Event Producer
```typescript
// Always include tenantId in events
await this.kafkaClient.emit('player.registered', {
  playerId: player.id,
  email: player.email,
  tenantId: player.tenantId,  // CRITICAL
  timestamp: new Date().toISOString(),
});
```

### Event Consumer
```typescript
@EventPattern('player.registered')
async handlePlayerRegistered(data: PlayerRegisteredEvent) {
  const { playerId, tenantId } = data;

  // Use tenantId from event
  await this.bonusService.processWelcomeBonus(tenantId, playerId);
}
```

## Tenant-Aware Caching

```typescript
// Cache keys include tenantId
const cacheKey = `tenant:${tenantId}:player:${playerId}:bonuses`;

// Tenant-specific cache invalidation
await this.cacheManager.del(`tenant:${tenantId}:*`);
```

## Security Checklist

| Layer | Isolation Method | Status |
|-------|-----------------|--------|
| API Gateway (Kong) | JWT validation, tenant header | ✅ Implemented |
| Middleware | TenantResolverMiddleware | ✅ Implemented |
| Guards | TenantAuthGuard | ✅ Implemented |
| Services | tenantId in all queries | ⚠️ Partial (bonus-engine needs fix) |
| Database | Row-level filtering | ✅ Implemented |
| Events | tenantId in payload | ✅ Implemented |
| Cache | Tenant-prefixed keys | ⚠️ Needs verification |

## Migration Path for Bonus Engine

1. **Phase 1**: Add tenantId columns (non-null with default)
2. **Phase 2**: Backfill existing data with default tenant
3. **Phase 3**: Update services to require tenantId
4. **Phase 4**: Update controllers to extract tenantId from request
5. **Phase 5**: Update Kafka handlers to use tenantId
6. **Phase 6**: Add database indices
7. **Phase 7**: Remove default tenant fallback

## Testing Tenant Isolation

```typescript
describe('Tenant Isolation', () => {
  it('should not allow cross-tenant bonus access', async () => {
    // Create bonus for Tenant A
    const bonusA = await bonusService.create(tenantAId, bonusData);

    // Try to access from Tenant B
    await expect(
      bonusService.findOne(tenantBId, bonusA.id)
    ).rejects.toThrow(NotFoundException);
  });

  it('should isolate player bonuses by tenant', async () => {
    // Player on Tenant A claims bonus
    await bonusService.claimBonus(tenantAId, playerA.id, bonusA.id);

    // Query bonuses for Tenant B player (same email, different tenant)
    const bonusesB = await bonusService.getPlayerBonuses(tenantBId, playerB.id);

    // Should not see Tenant A bonus
    expect(bonusesB).toHaveLength(0);
  });
});
```
