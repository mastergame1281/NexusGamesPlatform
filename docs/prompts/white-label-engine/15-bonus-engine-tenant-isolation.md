# Prompt 07: Bonus Engine Tenant Isolation (CRITICAL GAP)

## Problem Statement

**CRITICAL**: The bonus-engine currently has NO tenant isolation. This is a security vulnerability.

### Current State Analysis

| Entity | tenantId Column | Status |
|--------|----------------|--------|
| Bonus | ❌ Missing | VULNERABLE |
| BonusTemplate | ❌ Missing | VULNERABLE |
| PlayerBonus | ❌ Missing | VULNERABLE |
| Campaign | ❌ Missing | VULNERABLE |
| PlayerLoyalty | ❌ Missing | VULNERABLE |
| Leaderboard | ❌ Missing | VULNERABLE |

### Impact
- Any tenant can see/claim bonuses from other tenants
- Cross-tenant data leakage in campaigns
- Loyalty programs are shared globally (unintended)

## Task: Implement Tenant Isolation in Bonus Engine

### Step 1: Add tenantId to Entities

**File: `agents/bonus-engine/src/modules/bonus/entities/bonus.entity.ts`**

```typescript
// ADD this column
@Column({ type: 'uuid' })
@Index('idx_bonus_tenant')
tenantId: string;
```

**File: `agents/bonus-engine/src/modules/bonus/entities/bonus-template.entity.ts`**

```typescript
// ADD this column
@Column({ type: 'uuid' })
@Index('idx_bonus_template_tenant')
tenantId: string;
```

**File: `agents/bonus-engine/src/modules/bonus/entities/player-bonus.entity.ts`**

```typescript
// ADD this column
@Column({ type: 'uuid' })
@Index('idx_player_bonus_tenant')
tenantId: string;
```

**File: `agents/bonus-engine/src/modules/campaign/entities/campaign.entity.ts`**

```typescript
// ADD this column
@Column({ type: 'uuid' })
@Index('idx_campaign_tenant')
tenantId: string;
```

### Step 2: Update Service Layer

**File: `agents/bonus-engine/src/modules/bonus/bonus.service.ts`**

```typescript
// BEFORE (insecure)
async findAll(filters?: { status?: BonusStatus }): Promise<Bonus[]> {
  return this.bonusRepo.find({ where: filters });
}

// AFTER (tenant-isolated)
async findAll(tenantId: string, filters?: { status?: BonusStatus }): Promise<Bonus[]> {
  return this.bonusRepo.find({
    where: {
      tenantId,  // REQUIRED
      ...filters
    }
  });
}

// BEFORE (insecure)
async claimBonus(dto: ClaimBonusDto): Promise<PlayerBonus> {
  const bonus = await this.bonusRepo.findOne({ where: { id: dto.bonusId } });
  // ...
}

// AFTER (tenant-isolated)
async claimBonus(tenantId: string, dto: ClaimBonusDto): Promise<PlayerBonus> {
  const bonus = await this.bonusRepo.findOne({
    where: {
      id: dto.bonusId,
      tenantId  // REQUIRED - prevents cross-tenant claims
    }
  });
  if (!bonus) {
    throw new NotFoundException('Bonus not found');
  }
  // ...
}
```

### Step 3: Update Controllers

**File: `agents/bonus-engine/src/modules/bonus/bonus.controller.ts`**

```typescript
@Get()
@UseGuards(JwtAuthGuard)
async findAll(@Req() req: AuthenticatedRequest) {
  const tenantId = req.user.tenantId;  // Extract from JWT
  return this.bonusService.findAll(tenantId);
}

@Post('claim')
@UseGuards(JwtAuthGuard)
async claimBonus(
  @Req() req: AuthenticatedRequest,
  @Body() dto: ClaimBonusDto
) {
  const tenantId = req.user.tenantId;  // Extract from JWT
  return this.bonusService.claimBonus(tenantId, dto);
}
```

### Step 4: Update Kafka Event Handlers

**File: `agents/bonus-engine/src/shared/kafka/kafka.listener.ts`**

```typescript
// BEFORE (ignores tenantId)
@EventPattern('player.registered')
async handlePlayerRegistered(data: PlayerRegisteredEvent) {
  await this.bonusService.processWelcomeBonus(data.playerId);
}

// AFTER (uses tenantId)
@EventPattern('player.registered')
async handlePlayerRegistered(data: PlayerRegisteredEvent) {
  await this.bonusService.processWelcomeBonus(
    data.tenantId,  // USE THE TENANT ID
    data.playerId
  );
}
```

### Step 5: Create Database Migration

```typescript
// migrations/YYYYMMDD-add-tenant-id-to-bonus-entities.ts
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddTenantIdToBonusEntities implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add tenantId columns
    await queryRunner.query(`
      ALTER TABLE bonus ADD COLUMN tenant_id UUID;
      ALTER TABLE bonus_template ADD COLUMN tenant_id UUID;
      ALTER TABLE player_bonus ADD COLUMN tenant_id UUID;
      ALTER TABLE campaign ADD COLUMN tenant_id UUID;
    `);

    // For existing data, assign to 'default' tenant
    await queryRunner.query(`
      UPDATE bonus SET tenant_id = 'default-tenant-uuid' WHERE tenant_id IS NULL;
      UPDATE bonus_template SET tenant_id = 'default-tenant-uuid' WHERE tenant_id IS NULL;
      UPDATE player_bonus SET tenant_id = 'default-tenant-uuid' WHERE tenant_id IS NULL;
      UPDATE campaign SET tenant_id = 'default-tenant-uuid' WHERE tenant_id IS NULL;
    `);

    // Make NOT NULL after backfill
    await queryRunner.query(`
      ALTER TABLE bonus ALTER COLUMN tenant_id SET NOT NULL;
      ALTER TABLE bonus_template ALTER COLUMN tenant_id SET NOT NULL;
      ALTER TABLE player_bonus ALTER COLUMN tenant_id SET NOT NULL;
      ALTER TABLE campaign ALTER COLUMN tenant_id SET NOT NULL;
    `);

    // Add indexes
    await queryRunner.query(`
      CREATE INDEX idx_bonus_tenant ON bonus(tenant_id);
      CREATE INDEX idx_bonus_template_tenant ON bonus_template(tenant_id);
      CREATE INDEX idx_player_bonus_tenant ON player_bonus(tenant_id);
      CREATE INDEX idx_campaign_tenant ON campaign(tenant_id);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX idx_bonus_tenant;
      DROP INDEX idx_bonus_template_tenant;
      DROP INDEX idx_player_bonus_tenant;
      DROP INDEX idx_campaign_tenant;
      ALTER TABLE bonus DROP COLUMN tenant_id;
      ALTER TABLE bonus_template DROP COLUMN tenant_id;
      ALTER TABLE player_bonus DROP COLUMN tenant_id;
      ALTER TABLE campaign DROP COLUMN tenant_id;
    `);
  }
}
```

## Verification After Implementation

### Test 1: Create Tenant-Specific Bonus

```bash
# Create bonus for CasinoRoyale
curl -X POST "https://api.staging.nexusgames.xyz/bonus/api/v1/bonuses" \
  -H "Authorization: Bearer ${CASINO_ADMIN_TOKEN}" \
  -H "X-Tenant-ID: ${TENANT_A_ID}" \
  -d '{
    "name": "Casino Welcome Bonus",
    "type": "DEPOSIT_MATCH",
    "value": 100,
    "minDeposit": 20
  }'
```

### Test 2: Verify Isolation

```bash
# Try to access CasinoRoyale bonus from SportsBet365
curl -X GET "https://api.staging.nexusgames.xyz/bonus/api/v1/bonuses/${CASINO_BONUS_ID}" \
  -H "Authorization: Bearer ${SPORTSBET_PLAYER_TOKEN}" \
  -H "X-Tenant-ID: ${TENANT_B_ID}"

# Expected: 404 Not Found (bonus doesn't exist for this tenant)
```

## Priority: HIGH
This should be implemented before any production deployment with multiple tenants.
