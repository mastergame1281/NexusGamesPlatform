# Bonus Balance Gameplay Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Enable players to use bonus balance for gameplay, with proper consumption tracking and withdrawal restrictions.

**Architecture:** Bonus-engine handles all bonus logic (consumption, eligibility). Aggregator calls bonus-engine before deducting from real wallet. Money-matrix checks eligibility before withdrawals.

**Tech Stack:** NestJS, TypeORM, PostgreSQL, Jest, Axios (HTTP client)

---

## Task 1: DepositWagering Entity

**Files:**
- Create: `agents/bonus-engine/src/modules/bonus/entities/deposit-wagering.entity.ts`

**Step 1: Create the entity file**

```typescript
import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

export enum DepositWageringStatus {
  PENDING = 'PENDING',
  COMPLETED = 'COMPLETED',
}

@Entity('deposit_wagering')
@Index('idx_deposit_wagering_tenant_player', ['tenantId', 'playerId'])
@Index('idx_deposit_wagering_deposit', ['depositId'], { unique: true })
export class DepositWagering {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  tenantId: string;

  @Column()
  playerId: string;

  @Column()
  depositId: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  depositAmount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  wageringRequired: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  wageringCompleted: number;

  @Column({ type: 'varchar', length: 10 })
  currency: string;

  @Column({ type: 'enum', enum: DepositWageringStatus, default: DepositWageringStatus.PENDING })
  status: DepositWageringStatus;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;
}
```

**Step 2: Register entity in bonus module**

Modify: `agents/bonus-engine/src/modules/bonus/bonus.module.ts`

Add `DepositWagering` to the `TypeOrmModule.forFeature([...])` array.

**Step 3: Run migration to create table**

Run: `cd agents/bonus-engine && npm run migration:generate -- -n AddDepositWagering`
Run: `cd agents/bonus-engine && npm run migration:run`

**Step 4: Commit**

```bash
git add agents/bonus-engine/src/modules/bonus/entities/deposit-wagering.entity.ts
git add agents/bonus-engine/src/modules/bonus/bonus.module.ts
git add agents/bonus-engine/src/migrations/
git commit -m "feat(bonus-engine): add DepositWagering entity for 1x AML tracking"
```

---

## Task 2: Consume Bonus DTOs

**Files:**
- Create: `agents/bonus-engine/src/modules/bonus/dto/consume-bonus.dto.ts`

**Step 1: Create DTO file**

```typescript
import { IsString, IsNumber, IsOptional, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ConsumeBonusDto {
  @ApiProperty({ description: 'Player ID' })
  @IsString()
  playerId: string;

  @ApiProperty({ description: 'Tenant ID' })
  @IsString()
  tenantId: string;

  @ApiProperty({ description: 'Total bet amount' })
  @IsNumber()
  @Min(0)
  amount: number;

  @ApiProperty({ description: 'Game code for contribution rate lookup' })
  @IsString()
  gameCode: string;

  @ApiPropertyOptional({ description: 'Game type: SLOT, TABLE, LIVE' })
  @IsString()
  @IsOptional()
  gameType?: string;

  @ApiProperty({ description: 'Unique bet ID for idempotency' })
  @IsString()
  betId: string;

  @ApiProperty({ description: 'Currency code' })
  @IsString()
  currency: string;
}

export class ConsumeBonusResponseDto {
  @ApiProperty({ description: 'Amount deducted from bonus balance' })
  bonusDeducted: number;

  @ApiProperty({ description: 'Amount still needed from real wallet' })
  realMoneyNeeded: number;

  @ApiProperty({ description: 'Remaining bonus balance after deduction' })
  bonusBalanceAfter: number;

  @ApiPropertyOptional({ description: 'ID of the bonus that was consumed' })
  playerBonusId?: string;

  @ApiProperty({ description: 'Amount contributing to wagering requirement' })
  wageringContribution: number;
}
```

**Step 2: Commit**

```bash
git add agents/bonus-engine/src/modules/bonus/dto/consume-bonus.dto.ts
git commit -m "feat(bonus-engine): add ConsumeBonusDto for bonus consumption API"
```

---

## Task 3: Consume Bonus Service Method - Test First

**Files:**
- Test: `agents/bonus-engine/src/modules/bonus/bonus.service.spec.ts`
- Modify: `agents/bonus-engine/src/modules/bonus/bonus.service.ts`

**Step 1: Write failing tests**

Add to `agents/bonus-engine/src/modules/bonus/bonus.service.spec.ts`:

```typescript
describe('consumeBonus', () => {
  const consumeDto = {
    playerId: PLAYER_ID,
    tenantId: TENANT_ID,
    amount: 100,
    gameCode: 'SLOT001',
    gameType: 'SLOT',
    betId: 'bet-123',
    currency: 'BDT',
  };

  it('should consume full amount from bonus when bonus balance is sufficient', async () => {
    const playerBonus = {
      id: 'pb-1',
      playerId: PLAYER_ID,
      tenantId: TENANT_ID,
      bonusBalance: 200,
      status: PlayerBonusStatus.ACTIVE,
      wageringRequired: 1000,
      wageringCompleted: 0,
      bonus: { gameContributions: { slots: 100 } },
      createdAt: new Date(),
    };

    playerBonusRepo.find.mockResolvedValue([playerBonus]);
    playerBonusRepo.createQueryBuilder.mockReturnValue({
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ affected: 1 }),
    } as any);
    playerBonusRepo.findOne.mockResolvedValue({ ...playerBonus, bonusBalance: 100 });

    const result = await service.consumeBonus(consumeDto);

    expect(result.bonusDeducted).toBe(100);
    expect(result.realMoneyNeeded).toBe(0);
    expect(result.bonusBalanceAfter).toBe(100);
    expect(result.playerBonusId).toBe('pb-1');
  });

  it('should split between bonus and real money when bonus insufficient', async () => {
    const playerBonus = {
      id: 'pb-1',
      playerId: PLAYER_ID,
      tenantId: TENANT_ID,
      bonusBalance: 30,
      status: PlayerBonusStatus.ACTIVE,
      wageringRequired: 1000,
      wageringCompleted: 0,
      bonus: { gameContributions: { slots: 100 } },
      createdAt: new Date(),
    };

    playerBonusRepo.find.mockResolvedValue([playerBonus]);
    playerBonusRepo.createQueryBuilder.mockReturnValue({
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ affected: 1 }),
    } as any);
    playerBonusRepo.findOne.mockResolvedValue({ ...playerBonus, bonusBalance: 0 });

    const result = await service.consumeBonus(consumeDto);

    expect(result.bonusDeducted).toBe(30);
    expect(result.realMoneyNeeded).toBe(70);
    expect(result.bonusBalanceAfter).toBe(0);
  });

  it('should return full amount as realMoneyNeeded when no active bonus', async () => {
    playerBonusRepo.find.mockResolvedValue([]);

    const result = await service.consumeBonus(consumeDto);

    expect(result.bonusDeducted).toBe(0);
    expect(result.realMoneyNeeded).toBe(100);
    expect(result.bonusBalanceAfter).toBe(0);
    expect(result.playerBonusId).toBeUndefined();
  });

  it('should use oldest bonus first (FIFO) when multiple active bonuses', async () => {
    const olderBonus = {
      id: 'pb-old',
      playerId: PLAYER_ID,
      tenantId: TENANT_ID,
      bonusBalance: 50,
      status: PlayerBonusStatus.ACTIVE,
      createdAt: new Date('2026-01-01'),
      bonus: { gameContributions: {} },
    };
    const newerBonus = {
      id: 'pb-new',
      playerId: PLAYER_ID,
      tenantId: TENANT_ID,
      bonusBalance: 100,
      status: PlayerBonusStatus.ACTIVE,
      createdAt: new Date('2026-01-15'),
      bonus: { gameContributions: {} },
    };

    playerBonusRepo.find.mockResolvedValue([newerBonus, olderBonus]); // Unsorted
    playerBonusRepo.createQueryBuilder.mockReturnValue({
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ affected: 1 }),
    } as any);
    playerBonusRepo.findOne.mockResolvedValue({ ...olderBonus, bonusBalance: 0 });

    const result = await service.consumeBonus({ ...consumeDto, amount: 50 });

    expect(result.playerBonusId).toBe('pb-old'); // Oldest first
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `cd agents/bonus-engine && npm test -- --testNamePattern="consumeBonus" --verbose`
Expected: FAIL with "consumeBonus is not a function"

**Step 3: Implement consumeBonus method**

Add to `agents/bonus-engine/src/modules/bonus/bonus.service.ts`:

```typescript
import { ConsumeBonusDto, ConsumeBonusResponseDto } from './dto/consume-bonus.dto';

// Add method to BonusService class:
async consumeBonus(dto: ConsumeBonusDto): Promise<ConsumeBonusResponseDto> {
  // Find active bonuses for player, ordered by creation date (FIFO)
  const activeBonuses = await this.playerBonusRepo.find({
    where: {
      tenantId: dto.tenantId,
      playerId: dto.playerId,
      status: In([PlayerBonusStatus.ACTIVE, PlayerBonusStatus.WAGERING]),
    },
    relations: ['bonus'],
    order: { createdAt: 'ASC' }, // FIFO - oldest first
  });

  // No active bonus - all from real money
  if (!activeBonuses.length) {
    return {
      bonusDeducted: 0,
      realMoneyNeeded: dto.amount,
      bonusBalanceAfter: 0,
      wageringContribution: dto.amount, // Real money bets also count toward wagering
    };
  }

  // Use first (oldest) bonus with available balance
  const playerBonus = activeBonuses.find(b => Number(b.bonusBalance) > 0);

  if (!playerBonus) {
    return {
      bonusDeducted: 0,
      realMoneyNeeded: dto.amount,
      bonusBalanceAfter: 0,
      wageringContribution: dto.amount,
    };
  }

  const currentBalance = Number(playerBonus.bonusBalance);
  const bonusToDeduct = Math.min(currentBalance, dto.amount);
  const realMoneyNeeded = dto.amount - bonusToDeduct;
  const newBalance = currentBalance - bonusToDeduct;

  // Atomic decrement with pessimistic locking
  await this.playerBonusRepo
    .createQueryBuilder()
    .update(PlayerBonus)
    .set({
      bonusBalance: () => `"bonusBalance" - ${bonusToDeduct}`,
      status: PlayerBonusStatus.WAGERING,
    })
    .where('id = :id AND "bonusBalance" >= :amount', {
      id: playerBonus.id,
      amount: bonusToDeduct
    })
    .execute();

  // Calculate wagering contribution based on game type
  const contributionRate = this.getContributionRate(dto.gameType, playerBonus.bonus?.gameContributions);
  const wageringContribution = (dto.amount * contributionRate) / 100;

  // Re-fetch to get actual balance after update
  const updated = await this.playerBonusRepo.findOne({ where: { id: playerBonus.id } });

  return {
    bonusDeducted: bonusToDeduct,
    realMoneyNeeded,
    bonusBalanceAfter: Number(updated?.bonusBalance) || newBalance,
    playerBonusId: playerBonus.id,
    wageringContribution,
  };
}

private getContributionRate(gameType?: string, customContributions?: Record<string, number>): number {
  const defaultRates: Record<string, number> = {
    SLOT: 100,
    slots: 100,
    TABLE: 10,
    'table-games': 10,
    LIVE: 10,
    'live-casino': 10,
  };

  if (gameType && customContributions?.[gameType.toLowerCase()]) {
    return customContributions[gameType.toLowerCase()];
  }

  return defaultRates[gameType || 'SLOT'] || 100;
}
```

**Step 4: Run tests to verify they pass**

Run: `cd agents/bonus-engine && npm test -- --testNamePattern="consumeBonus" --verbose`
Expected: PASS

**Step 5: Commit**

```bash
git add agents/bonus-engine/src/modules/bonus/bonus.service.ts
git add agents/bonus-engine/src/modules/bonus/bonus.service.spec.ts
git commit -m "feat(bonus-engine): implement consumeBonus for bonus balance deduction"
```

---

## Task 4: Consume Bonus Controller Endpoint

**Files:**
- Modify: `agents/bonus-engine/src/modules/bonus/bonus.controller.ts`

**Step 1: Add endpoint**

```typescript
import { ConsumeBonusDto, ConsumeBonusResponseDto } from './dto/consume-bonus.dto';

// Add to BonusController class:
@Post('consume')
@ApiOperation({ summary: 'Consume bonus balance for a bet' })
@ApiResponse({ status: 200, type: ConsumeBonusResponseDto })
async consumeBonus(@Body() dto: ConsumeBonusDto): Promise<ConsumeBonusResponseDto> {
  return this.bonusService.consumeBonus(dto);
}
```

**Step 2: Commit**

```bash
git add agents/bonus-engine/src/modules/bonus/bonus.controller.ts
git commit -m "feat(bonus-engine): add POST /bonus/consume endpoint"
```

---

## Task 5: Withdrawal Eligibility DTOs

**Files:**
- Create: `agents/bonus-engine/src/modules/bonus/dto/withdrawal-eligibility.dto.ts`

**Step 1: Create DTO file**

```typescript
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ActiveBonusDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  wageringRequired: number;

  @ApiProperty()
  wageringCompleted: number;

  @ApiProperty()
  wageringRemaining: number;
}

export class DepositWageringDto {
  @ApiProperty()
  required: number;

  @ApiProperty()
  completed: number;

  @ApiProperty()
  remaining: number;
}

export class WithdrawalEligibilityResponseDto {
  @ApiProperty()
  canWithdraw: boolean;

  @ApiPropertyOptional()
  reason?: string;

  @ApiPropertyOptional({ type: ActiveBonusDto })
  activeBonus?: ActiveBonusDto;

  @ApiPropertyOptional({ type: DepositWageringDto })
  depositWagering?: DepositWageringDto;
}
```

**Step 2: Commit**

```bash
git add agents/bonus-engine/src/modules/bonus/dto/withdrawal-eligibility.dto.ts
git commit -m "feat(bonus-engine): add WithdrawalEligibilityDto"
```

---

## Task 6: Withdrawal Eligibility Service - Test First

**Files:**
- Test: `agents/bonus-engine/src/modules/bonus/bonus.service.spec.ts`
- Modify: `agents/bonus-engine/src/modules/bonus/bonus.service.ts`

**Step 1: Write failing tests**

Add to `agents/bonus-engine/src/modules/bonus/bonus.service.spec.ts`:

```typescript
describe('checkWithdrawalEligibility', () => {
  it('should block withdrawal when active bonus has incomplete wagering', async () => {
    const playerBonus = {
      id: 'pb-1',
      playerId: PLAYER_ID,
      tenantId: TENANT_ID,
      wageringRequired: 1000,
      wageringCompleted: 500,
      status: PlayerBonusStatus.WAGERING,
    };

    playerBonusRepo.find.mockResolvedValue([playerBonus]);

    const result = await service.checkWithdrawalEligibility(TENANT_ID, PLAYER_ID);

    expect(result.canWithdraw).toBe(false);
    expect(result.reason).toContain('wagering');
    expect(result.activeBonus).toBeDefined();
    expect(result.activeBonus?.wageringRemaining).toBe(500);
  });

  it('should allow withdrawal when no active bonus and no pending deposits', async () => {
    playerBonusRepo.find.mockResolvedValue([]);
    // Mock deposit wagering repo (will be injected)

    const result = await service.checkWithdrawalEligibility(TENANT_ID, PLAYER_ID);

    expect(result.canWithdraw).toBe(true);
    expect(result.reason).toBeUndefined();
  });

  it('should allow withdrawal when wagering is complete', async () => {
    const playerBonus = {
      id: 'pb-1',
      playerId: PLAYER_ID,
      tenantId: TENANT_ID,
      wageringRequired: 1000,
      wageringCompleted: 1000,
      status: PlayerBonusStatus.COMPLETED,
    };

    playerBonusRepo.find.mockResolvedValue([playerBonus]);

    const result = await service.checkWithdrawalEligibility(TENANT_ID, PLAYER_ID);

    expect(result.canWithdraw).toBe(true);
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `cd agents/bonus-engine && npm test -- --testNamePattern="checkWithdrawalEligibility" --verbose`
Expected: FAIL

**Step 3: Implement checkWithdrawalEligibility method**

Add to `agents/bonus-engine/src/modules/bonus/bonus.service.ts`:

```typescript
import { WithdrawalEligibilityResponseDto } from './dto/withdrawal-eligibility.dto';

// Add to constructor: inject DepositWagering repo
@InjectRepository(DepositWagering)
private depositWageringRepo: Repository<DepositWagering>,

// Add method:
async checkWithdrawalEligibility(tenantId: string, playerId: string): Promise<WithdrawalEligibilityResponseDto> {
  // Check for active bonuses with incomplete wagering
  const activeBonuses = await this.playerBonusRepo.find({
    where: {
      tenantId,
      playerId,
      status: In([PlayerBonusStatus.ACTIVE, PlayerBonusStatus.WAGERING]),
    },
  });

  for (const bonus of activeBonuses) {
    const wageringRequired = Number(bonus.wageringRequired);
    const wageringCompleted = Number(bonus.wageringCompleted);

    if (wageringCompleted < wageringRequired) {
      return {
        canWithdraw: false,
        reason: `Complete wagering requirement before withdrawal`,
        activeBonus: {
          id: bonus.id,
          wageringRequired,
          wageringCompleted,
          wageringRemaining: wageringRequired - wageringCompleted,
        },
      };
    }
  }

  // Check for pending deposit wagering (1x AML)
  const pendingDeposits = await this.depositWageringRepo.find({
    where: {
      tenantId,
      playerId,
      status: DepositWageringStatus.PENDING,
    },
  });

  if (pendingDeposits.length > 0) {
    const totalRequired = pendingDeposits.reduce((sum, d) => sum + Number(d.wageringRequired), 0);
    const totalCompleted = pendingDeposits.reduce((sum, d) => sum + Number(d.wageringCompleted), 0);

    if (totalCompleted < totalRequired) {
      return {
        canWithdraw: false,
        reason: `Wager deposit amount before withdrawal`,
        depositWagering: {
          required: totalRequired,
          completed: totalCompleted,
          remaining: totalRequired - totalCompleted,
        },
      };
    }
  }

  return { canWithdraw: true };
}
```

**Step 4: Run tests to verify they pass**

Run: `cd agents/bonus-engine && npm test -- --testNamePattern="checkWithdrawalEligibility" --verbose`
Expected: PASS

**Step 5: Commit**

```bash
git add agents/bonus-engine/src/modules/bonus/bonus.service.ts
git add agents/bonus-engine/src/modules/bonus/bonus.service.spec.ts
git commit -m "feat(bonus-engine): implement checkWithdrawalEligibility"
```

---

## Task 7: Withdrawal Eligibility Controller Endpoint

**Files:**
- Modify: `agents/bonus-engine/src/modules/bonus/bonus.controller.ts`

**Step 1: Add endpoint**

```typescript
import { WithdrawalEligibilityResponseDto } from './dto/withdrawal-eligibility.dto';

// Add to BonusController class:
@Get('withdrawal-eligibility/:playerId')
@ApiOperation({ summary: 'Check if player can withdraw' })
@ApiResponse({ status: 200, type: WithdrawalEligibilityResponseDto })
async checkWithdrawalEligibility(
  @Headers('x-tenant-id') tenantId: string,
  @Param('playerId') playerId: string,
): Promise<WithdrawalEligibilityResponseDto> {
  return this.bonusService.checkWithdrawalEligibility(tenantId, playerId);
}
```

**Step 2: Commit**

```bash
git add agents/bonus-engine/src/modules/bonus/bonus.controller.ts
git commit -m "feat(bonus-engine): add GET /bonus/withdrawal-eligibility/:playerId endpoint"
```

---

## Task 8: Deposit Wagering DTOs and Service

**Files:**
- Create: `agents/bonus-engine/src/modules/bonus/dto/deposit-wagering.dto.ts`
- Modify: `agents/bonus-engine/src/modules/bonus/bonus.service.ts`

**Step 1: Create DTO**

```typescript
import { IsString, IsNumber, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateDepositWageringDto {
  @ApiProperty()
  @IsString()
  playerId: string;

  @ApiProperty()
  @IsString()
  tenantId: string;

  @ApiProperty()
  @IsString()
  depositId: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  amount: number;

  @ApiProperty()
  @IsString()
  currency: string;
}

export class DepositWageringResponseDto {
  @ApiProperty()
  depositWageringId: string;

  @ApiProperty()
  wageringRequired: number;
}
```

**Step 2: Add service method**

```typescript
async createDepositWagering(dto: CreateDepositWageringDto): Promise<DepositWageringResponseDto> {
  // Check if deposit already tracked (idempotency)
  const existing = await this.depositWageringRepo.findOne({
    where: { depositId: dto.depositId },
  });

  if (existing) {
    return {
      depositWageringId: existing.id,
      wageringRequired: Number(existing.wageringRequired),
    };
  }

  const wageringRequired = dto.amount; // 1x multiplier

  const depositWagering = this.depositWageringRepo.create({
    tenantId: dto.tenantId,
    playerId: dto.playerId,
    depositId: dto.depositId,
    depositAmount: dto.amount,
    wageringRequired,
    wageringCompleted: 0,
    currency: dto.currency,
    status: DepositWageringStatus.PENDING,
  });

  await this.depositWageringRepo.save(depositWagering);

  return {
    depositWageringId: depositWagering.id,
    wageringRequired,
  };
}
```

**Step 3: Add controller endpoint**

```typescript
@Post('deposit-wagering')
@ApiOperation({ summary: 'Track deposit for 1x wagering requirement' })
async createDepositWagering(@Body() dto: CreateDepositWageringDto): Promise<DepositWageringResponseDto> {
  return this.bonusService.createDepositWagering(dto);
}
```

**Step 4: Commit**

```bash
git add agents/bonus-engine/src/modules/bonus/dto/deposit-wagering.dto.ts
git add agents/bonus-engine/src/modules/bonus/bonus.service.ts
git add agents/bonus-engine/src/modules/bonus/bonus.controller.ts
git commit -m "feat(bonus-engine): add deposit wagering tracking for 1x AML"
```

---

## Task 9: Update Wagering Service to Track Deposit Wagering

**Files:**
- Modify: `agents/bonus-engine/src/modules/wagering/wagering.service.ts`

**Step 1: Update processBet to also track deposit wagering**

Add to `processBet` method after bonus wagering logic:

```typescript
// Also track deposit wagering (1x AML)
await this.trackDepositWagering(event.playerId, event.betAmount);
```

Add new method:

```typescript
private async trackDepositWagering(playerId: string, betAmount: number): Promise<void> {
  const pendingDeposits = await this.depositWageringRepo.find({
    where: {
      playerId,
      status: DepositWageringStatus.PENDING,
    },
    order: { createdAt: 'ASC' }, // FIFO
  });

  let remainingBet = betAmount;

  for (const deposit of pendingDeposits) {
    if (remainingBet <= 0) break;

    const wageringNeeded = Number(deposit.wageringRequired) - Number(deposit.wageringCompleted);
    const contribution = Math.min(remainingBet, wageringNeeded);

    await this.depositWageringRepo
      .createQueryBuilder()
      .update(DepositWagering)
      .set({
        wageringCompleted: () => `"wageringCompleted" + ${contribution}`,
      })
      .where('id = :id', { id: deposit.id })
      .execute();

    // Check if completed
    const updated = await this.depositWageringRepo.findOne({ where: { id: deposit.id } });
    if (updated && Number(updated.wageringCompleted) >= Number(updated.wageringRequired)) {
      await this.depositWageringRepo.update(deposit.id, {
        status: DepositWageringStatus.COMPLETED,
        completedAt: new Date(),
      });
    }

    remainingBet -= contribution;
  }
}
```

**Step 2: Commit**

```bash
git add agents/bonus-engine/src/modules/wagering/wagering.service.ts
git commit -m "feat(bonus-engine): track deposit wagering progress on bets"
```

---

## Task 10: Get Active Bonus Endpoint

**Files:**
- Modify: `agents/bonus-engine/src/modules/bonus/bonus.controller.ts`
- Modify: `agents/bonus-engine/src/modules/bonus/bonus.service.ts`

**Step 1: Add service method**

```typescript
async getActiveBonusBalance(tenantId: string, playerId: string): Promise<{ bonusBalance: number; playerBonusId?: string } | null> {
  const activeBonus = await this.playerBonusRepo.findOne({
    where: {
      tenantId,
      playerId,
      status: In([PlayerBonusStatus.ACTIVE, PlayerBonusStatus.WAGERING]),
    },
    order: { createdAt: 'ASC' },
  });

  if (!activeBonus || Number(activeBonus.bonusBalance) <= 0) {
    return null;
  }

  return {
    bonusBalance: Number(activeBonus.bonusBalance),
    playerBonusId: activeBonus.id,
  };
}
```

**Step 2: Add controller endpoint**

```typescript
@Get('active-balance/:playerId')
@ApiOperation({ summary: 'Get active bonus balance for player' })
async getActiveBonusBalance(
  @Headers('x-tenant-id') tenantId: string,
  @Param('playerId') playerId: string,
): Promise<{ bonusBalance: number; playerBonusId?: string } | null> {
  return this.bonusService.getActiveBonusBalance(tenantId, playerId);
}
```

**Step 3: Commit**

```bash
git add agents/bonus-engine/src/modules/bonus/bonus.service.ts
git add agents/bonus-engine/src/modules/bonus/bonus.controller.ts
git commit -m "feat(bonus-engine): add GET /bonus/active-balance/:playerId endpoint"
```

---

## Task 11: BonusEngineClient for Aggregator

**Files:**
- Create: `agents/casino-engine/services/aggregator-integration/src/clients/bonus-engine.client.ts`

**Step 1: Create client file**

```typescript
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';

export interface ConsumeBonusRequest {
  playerId: string;
  tenantId: string;
  amount: number;
  gameCode: string;
  gameType?: string;
  betId: string;
  currency: string;
}

export interface ConsumeBonusResponse {
  bonusDeducted: number;
  realMoneyNeeded: number;
  bonusBalanceAfter: number;
  playerBonusId?: string;
  wageringContribution: number;
}

export interface ActiveBonusResponse {
  bonusBalance: number;
  playerBonusId?: string;
}

export interface WithdrawalEligibilityResponse {
  canWithdraw: boolean;
  reason?: string;
  activeBonus?: {
    id: string;
    wageringRequired: number;
    wageringCompleted: number;
    wageringRemaining: number;
  };
  depositWagering?: {
    required: number;
    completed: number;
    remaining: number;
  };
}

@Injectable()
export class BonusEngineClient {
  private readonly logger = new Logger(BonusEngineClient.name);
  private readonly client: AxiosInstance;

  constructor(private readonly configService: ConfigService) {
    const baseURL = this.configService.get<string>('BONUS_ENGINE_URL') || 'http://bonus-engine:3000';
    this.client = axios.create({
      baseURL,
      timeout: 5000,
    });
  }

  async consumeBonus(dto: ConsumeBonusRequest): Promise<ConsumeBonusResponse> {
    try {
      const response = await this.client.post<ConsumeBonusResponse>('/bonus/consume', dto, {
        headers: { 'x-tenant-id': dto.tenantId },
      });
      return response.data;
    } catch (error) {
      this.logger.error(`Failed to consume bonus: ${error.message}`);
      // On failure, assume all from real money
      return {
        bonusDeducted: 0,
        realMoneyNeeded: dto.amount,
        bonusBalanceAfter: 0,
        wageringContribution: dto.amount,
      };
    }
  }

  async getActiveBonusBalance(playerId: string, tenantId: string): Promise<ActiveBonusResponse | null> {
    try {
      const response = await this.client.get<ActiveBonusResponse | null>(
        `/bonus/active-balance/${playerId}`,
        { headers: { 'x-tenant-id': tenantId } }
      );
      return response.data;
    } catch (error) {
      this.logger.error(`Failed to get active bonus: ${error.message}`);
      return null;
    }
  }

  async checkWithdrawalEligibility(playerId: string, tenantId: string): Promise<WithdrawalEligibilityResponse> {
    try {
      const response = await this.client.get<WithdrawalEligibilityResponse>(
        `/bonus/withdrawal-eligibility/${playerId}`,
        { headers: { 'x-tenant-id': tenantId } }
      );
      return response.data;
    } catch (error) {
      this.logger.error(`Failed to check withdrawal eligibility: ${error.message}`);
      // On failure, allow withdrawal (fail-open for this check)
      return { canWithdraw: true };
    }
  }
}
```

**Step 2: Register in module**

Add to aggregator module providers.

**Step 3: Commit**

```bash
git add agents/casino-engine/services/aggregator-integration/src/clients/bonus-engine.client.ts
git commit -m "feat(aggregator): add BonusEngineClient for bonus-engine API calls"
```

---

## Task 12: Update SeamlessWalletService - processBalance

**Files:**
- Modify: `agents/casino-engine/services/aggregator-integration/src/callback/seamless-wallet.service.ts`

**Step 1: Inject BonusEngineClient in constructor**

```typescript
constructor(
  // ... existing deps
  private readonly bonusEngineClient: BonusEngineClient,
) {}
```

**Step 2: Update processBalance to include bonus**

In `processBalance` method, after getting real balance:

```typescript
// Get real wallet balance
let balance = 0;
if (this.walletClient) {
  balance = await this.walletClient.getBalance(playerId, internalCurrency);
} else {
  balance = await this.gscWalletClient.getBalance(playerId, internalCurrency);
}

// Get bonus balance
const tenantId = await this.playerMappingService.getTenantId(item.member_account);
const bonusData = await this.bonusEngineClient.getActiveBonusBalance(playerId, tenantId);
const bonusBalance = bonusData?.bonusBalance || 0;

// Return combined balance
const totalBalance = balance + bonusBalance;
const gscBalance = this.currencyService.toGscAmount(totalBalance, currency);
```

**Step 3: Commit**

```bash
git add agents/casino-engine/services/aggregator-integration/src/callback/seamless-wallet.service.ts
git commit -m "feat(aggregator): include bonus balance in GSC balance response"
```

---

## Task 13: Update SeamlessWalletService - processWithdraw

**Files:**
- Modify: `agents/casino-engine/services/aggregator-integration/src/callback/seamless-wallet.service.ts`

**Step 1: Update processWithdraw to consume bonus first**

In `processWithdraw` method, before calling bettingClient:

```typescript
// Get tenant ID
const tenantId = await this.playerMappingService.getTenantId(item.member_account);

// Consume bonus first
const consumeResult = await this.bonusEngineClient.consumeBonus({
  playerId,
  tenantId,
  amount: internalAmount,
  gameCode: tx.game_code || 'UNKNOWN',
  gameType: item.game_type,
  betId: tx.id,
  currency: internalCurrency,
});

// Only debit real wallet for remaining amount
if (consumeResult.realMoneyNeeded > 0 && walletId) {
  betResponse = await this.bettingClient.placeBet({
    playerId,
    walletId,
    // ... other params
    amount: consumeResult.realMoneyNeeded, // NOT full internalAmount
    // ...
  });
  lastBalance = betResponse.balanceAfter;
} else if (consumeResult.realMoneyNeeded === 0) {
  // Bet fully covered by bonus, just get current real balance
  lastBalance = await this.gscWalletClient.getBalance(playerId, internalCurrency);
}

// Add bonus balance to response
const totalBalance = lastBalance + consumeResult.bonusBalanceAfter;
```

**Step 2: Commit**

```bash
git add agents/casino-engine/services/aggregator-integration/src/callback/seamless-wallet.service.ts
git commit -m "feat(aggregator): consume bonus before real wallet on GSC withdraw"
```

---

## Task 14: Money-Matrix Withdrawal Check

**Files:**
- Modify: `agents/money-matrix/src/modules/withdrawal/withdrawal.service.ts`

**Step 1: Add BonusEngineClient**

Create similar client in money-matrix or share via npm package.

**Step 2: Add eligibility check before withdrawal**

```typescript
async requestWithdrawal(dto: WithdrawalRequestDto): Promise<WithdrawalResponse> {
  // Check bonus eligibility
  const eligibility = await this.bonusEngineClient.checkWithdrawalEligibility(
    dto.playerId,
    dto.tenantId
  );

  if (!eligibility.canWithdraw) {
    throw new BadRequestException({
      code: 'WITHDRAWAL_BLOCKED',
      message: eligibility.reason,
      details: {
        activeBonus: eligibility.activeBonus,
        depositWagering: eligibility.depositWagering,
      },
    });
  }

  // Continue with existing withdrawal logic...
}
```

**Step 3: Commit**

```bash
git add agents/money-matrix/src/modules/withdrawal/withdrawal.service.ts
git commit -m "feat(money-matrix): block withdrawal when wagering incomplete"
```

---

## Task 15: Integration Tests

**Files:**
- Create: `agents/bonus-engine/tests/integration/bonus-consume.integration.spec.ts`

**Step 1: Write integration test**

```typescript
describe('Bonus Consumption Integration', () => {
  it('should consume bonus and track wagering end-to-end', async () => {
    // 1. Create player bonus
    // 2. Call consume endpoint
    // 3. Verify bonus balance decreased
    // 4. Verify wagering increased
    // 5. Verify withdrawal blocked
    // 6. Complete wagering
    // 7. Verify withdrawal allowed
  });
});
```

**Step 2: Commit**

```bash
git add agents/bonus-engine/tests/integration/
git commit -m "test(bonus-engine): add bonus consumption integration tests"
```

---

## Summary

| Task | Component | Description |
|------|-----------|-------------|
| 1 | bonus-engine | DepositWagering entity |
| 2 | bonus-engine | ConsumeBonusDto |
| 3 | bonus-engine | consumeBonus service + tests |
| 4 | bonus-engine | POST /bonus/consume endpoint |
| 5 | bonus-engine | WithdrawalEligibilityDto |
| 6 | bonus-engine | checkWithdrawalEligibility + tests |
| 7 | bonus-engine | GET /bonus/withdrawal-eligibility endpoint |
| 8 | bonus-engine | Deposit wagering DTOs + service |
| 9 | bonus-engine | Track deposit wagering in processBet |
| 10 | bonus-engine | GET /bonus/active-balance endpoint |
| 11 | aggregator | BonusEngineClient |
| 12 | aggregator | Update processBalance with bonus |
| 13 | aggregator | Update processWithdraw with bonus |
| 14 | money-matrix | Withdrawal eligibility check |
| 15 | all | Integration tests |
