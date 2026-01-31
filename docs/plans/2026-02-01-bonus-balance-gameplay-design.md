# Bonus Balance Gameplay Integration Design

**Issue:** #20 - Bonus balance not able to use for play
**Branch:** `20-bonus-balance-not-able-to-use-for-play`
**Date:** 2026-02-01

## Problem Statement

Players are unable to use their bonus balance for playing games. The bonus balance is shown but cannot be utilized during gameplay.

### Root Cause

- `bonusBalance` in `player_bonuses` table is **never decremented** during gameplay
- `BettingService.placeBet()` receives `bonusId` parameter but **ignores it**
- Games only debit from real money wallet, no bonus consumption occurs

## Business Requirements

| Rule | Description |
|------|-------------|
| **Bonus First** | Use bonus balance before real money during gameplay |
| **Withdrawal Lock** | No withdrawals until wagering complete |
| **Funds Locked Together** | All deposits after claiming bonus are locked until wagering complete |
| **Base 1x Wagering (AML)** | Every deposit requires 1x wagering before withdrawal (even without bonus) |
| **Bonus Overrides** | When bonus is active, only bonus wagering applies (always higher than 1x) |
| **Wins to Real Wallet** | All wins credit to real wallet (locked until wagering complete) |

## Architecture

### Current Flow (Broken)

```
Game → BettingService.placeBet() → WalletService.debit(realMoneyWallet)
                                        ↓
                              Kafka: BET_PLACED event
                                        ↓
                              Bonus-Engine: Track wagering only (no balance deduction)
```

### New Flow

```
GSC calls /seamless/withdraw (bet)
       ↓
Aggregator calls bonus-engine: POST /bonus/consume
  - Input: { playerId, amount, gameCode, betId }
  - Response: { bonusDeducted, realMoneyNeeded, bonusBalance }
       ↓
If realMoneyNeeded > 0: Debit from real wallet
       ↓
Returns: combined balance (real + bonus) to GSC
```

### Balance Flow

```
GSC calls /seamless/balance
       ↓
Aggregator fetches:
  - Real wallet balance from gammatrix
  - Active bonus balance from bonus-engine
       ↓
Returns: realBalance + bonusBalance (combined)
```

### Withdrawal Flow

```
Player requests withdrawal
       ↓
Money-Matrix calls bonus-engine: GET /bonus/withdrawal-eligibility/:playerId
       ↓
Bonus-engine checks:
  - Any active bonus with incomplete wagering? → Block
  - No bonus? Check deposit wagering (1x) complete? → Allow/Block
       ↓
Return: { canWithdraw: true/false, reason: string }
```

## New APIs

### Bonus Engine Endpoints

#### 1. Consume Bonus Balance

```
POST /bonus/consume
```

**Request:**
```typescript
{
  playerId: string;
  tenantId: string;
  amount: number;        // Total bet amount
  gameCode: string;      // For contribution rate lookup
  gameType: string;      // SLOT, TABLE, LIVE
  betId: string;         // For idempotency
  currency: string;
}
```

**Response:**
```typescript
{
  bonusDeducted: number;      // Amount taken from bonus
  realMoneyNeeded: number;    // Amount still needed from real wallet
  bonusBalanceAfter: number;  // Remaining bonus balance
  playerBonusId: string;      // Which bonus was consumed
  wageringContribution: number; // How much counts toward wagering
}
```

#### 2. Check Withdrawal Eligibility

```
GET /bonus/withdrawal-eligibility/:playerId
```

**Response:**
```typescript
{
  canWithdraw: boolean;
  reason?: string;           // "Wagering incomplete", "Active bonus", etc.
  activeBonus?: {
    id: string;
    wageringRequired: number;
    wageringCompleted: number;
    wageringRemaining: number;
  };
  depositWagering?: {        // For 1x AML requirement
    required: number;
    completed: number;
    remaining: number;
  };
}
```

#### 3. Track Deposit Wagering (1x AML)

```
POST /bonus/deposit-wagering
```

**Request:**
```typescript
{
  playerId: string;
  tenantId: string;
  depositId: string;
  amount: number;
  currency: string;
}
```

**Response:**
```typescript
{
  depositWageringId: string;
  wageringRequired: number;  // amount * 1
}
```

## Data Model Changes

### New Entity: DepositWagering

```typescript
@Entity('deposit_wagering')
export class DepositWagering {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  tenantId: string;

  @Column()
  playerId: string;

  @Column()
  depositId: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  depositAmount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  wageringRequired: number;   // depositAmount * 1

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  wageringCompleted: number;

  @Column()
  currency: string;

  @Column({ type: 'enum', enum: ['PENDING', 'COMPLETED'], default: 'PENDING' })
  status: string;

  @CreateDateColumn()
  createdAt: Date;

  @Column({ nullable: true })
  completedAt: Date;
}
```

### Existing Entity: PlayerBonus

No schema changes - `bonusBalance` field already exists, just needs to be decremented during consumption.

## Integration Changes

### Aggregator: seamless-wallet.service.ts

#### processBalance() - Include Bonus

```typescript
async processBalance(batchItems, rootCurrency) {
  for (const item of batchItems) {
    const realBalance = await this.gscWalletClient.getBalance(playerId, currency);
    const bonusBalance = await this.bonusEngineClient.getActiveBonus(playerId, tenantId);
    const totalBalance = realBalance + (bonusBalance?.bonusBalance || 0);

    results.push({
      member_account: item.member_account,
      balance: this.currencyService.toGscAmount(totalBalance, currency),
    });
  }
}
```

#### processWithdraw() - Consume Bonus First

```typescript
async processWithdraw(batchItems, rootCurrency) {
  for (const item of batchItems) {
    const betAmount = this.currencyService.fromGscAmount(tx.amount, currency);

    const consumeResult = await this.bonusEngineClient.consumeBonus({
      playerId,
      tenantId,
      amount: betAmount,
      gameCode: tx.game_code,
      gameType: item.game_type,
      betId: tx.id,
      currency: internalCurrency,
    });

    if (consumeResult.realMoneyNeeded > 0) {
      await this.bettingClient.placeBet({
        amount: consumeResult.realMoneyNeeded,
      });
    }

    const realBalance = await this.gscWalletClient.getBalance(playerId, currency);
    const totalBalance = realBalance + consumeResult.bonusBalanceAfter;

    results.push({
      balance: this.currencyService.toGscAmount(totalBalance, currency),
    });
  }
}
```

### New Client: BonusEngineClient

```typescript
@Injectable()
export class BonusEngineClient {
  async consumeBonus(dto: ConsumeBonusDto): Promise<ConsumeBonusResponse>;
  async getActiveBonus(playerId: string, tenantId: string): Promise<PlayerBonus | null>;
  async checkWithdrawalEligibility(playerId: string, tenantId: string): Promise<WithdrawalEligibility>;
}
```

### Money-Matrix: withdrawal.service.ts

```typescript
async requestWithdrawal(dto: WithdrawalRequestDto) {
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
      }
    });
  }

  // Continue with withdrawal...
}
```

## Edge Cases

### Bet Amount > Bonus Balance

```
Player has: 50 bonus, 100 real
Bet amount: 80

Result:
- Deduct 50 from bonus (exhausted)
- Deduct 30 from real wallet
- Return: bonusDeducted=50, realMoneyNeeded=30
```

### Insufficient Total Balance

```
Player has: 50 bonus, 20 real
Bet amount: 100

Result: Return error INSUFFICIENT_BALANCE, no deduction
```

### Multiple Active Bonuses

Use OLDEST active bonus first (FIFO order).

### Bonus Expires Mid-Session

- Current bet completes normally
- Next bet falls back to real wallet
- Remaining bonus balance forfeited (set to 0)

### Concurrent Bets (Race Condition)

Use pessimistic locking: `SELECT ... FOR UPDATE` on player_bonuses row.

## Withdrawal Block Scenarios

| Scenario | Block? | Message |
|----------|--------|---------|
| Active bonus, wagering incomplete | Block | "Complete wagering requirement: X/Y {currency}" |
| No bonus, deposit wagering incomplete | Block | "Wager deposit amount before withdrawal: X/Y {currency}" |
| Bonus completed, wagering done | Allow | - |
| No bonus, deposit wagered 1x | Allow | - |

## Testing Strategy

### Unit Tests

| Component | Test Cases |
|-----------|------------|
| `consumeBonus()` | Deduct full from bonus, partial split, insufficient balance, no active bonus |
| `checkWithdrawalEligibility()` | Wagering incomplete, wagering complete, no bonus with 1x pending |
| `trackDepositWagering()` | Create record, increment progress, complete on 1x reached |

### Integration Tests

| Flow | Scenario |
|------|----------|
| Bet flow | GSC withdraw → bonus consumed → real wallet debited → correct balance returned |
| Win flow | GSC deposit → real wallet credited → wagering incremented |
| Withdrawal | Block when wagering incomplete, allow when complete |

### E2E Test Scenarios

1. **Full bonus lifecycle:** Player deposits → claims bonus → places bets → completes wagering → withdraws
2. **No bonus deposit flow:** Player deposits → must wager 1x → can withdraw after
3. **Mixed balance betting:** Player has bonus + real → bets consume bonus first → falls back to real

## Implementation Order

1. **Bonus Engine: DepositWagering entity** - New table for 1x AML tracking
2. **Bonus Engine: consumeBonus endpoint** - Deduct from bonusBalance
3. **Bonus Engine: withdrawal-eligibility endpoint** - Check wagering status
4. **Bonus Engine: deposit-wagering endpoint** - Track deposit 1x requirement
5. **Aggregator: BonusEngineClient** - HTTP client for bonus-engine APIs
6. **Aggregator: processBalance()** - Return combined balance
7. **Aggregator: processWithdraw()** - Consume bonus before real wallet
8. **Money-Matrix: withdrawal check** - Block if wagering incomplete
9. **Tests** - Unit, integration, E2E

## Files to Modify

### Bonus Engine
- `agents/bonus-engine/src/modules/bonus/entities/deposit-wagering.entity.ts` (NEW)
- `agents/bonus-engine/src/modules/bonus/bonus.controller.ts`
- `agents/bonus-engine/src/modules/bonus/bonus.service.ts`
- `agents/bonus-engine/src/modules/wagering/wagering.service.ts`

### Casino Engine (Aggregator)
- `agents/casino-engine/services/aggregator-integration/src/clients/bonus-engine.client.ts` (NEW)
- `agents/casino-engine/services/aggregator-integration/src/callback/seamless-wallet.service.ts`

### Money Matrix
- `agents/money-matrix/src/modules/withdrawal/withdrawal.service.ts`
