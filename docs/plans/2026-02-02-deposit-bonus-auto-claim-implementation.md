# Deposit Bonus Auto-Claim Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Automatically claim a player's selected bonus when their deposit is confirmed via payment gateway webhook.

**Architecture:** Frontend passes `bonusPromoType` in deposit metadata. When webhook confirms deposit success, the webhook handler credits the wallet then calls Bonus Engine to claim the matching bonus. Fire-and-forget pattern ensures deposit success is never blocked by bonus failures.

**Tech Stack:** NestJS, TypeORM, TypeScript, Jest, EventEmitter2

---

## Task 1: Add Bonus Claim Interfaces to BonusEngineClient

**Files:**
- Modify: `agents/money-matrix/src/clients/bonus-engine.client.ts`

**Step 1: Add ClaimBonusRequest interface**

Add after existing interfaces:

```typescript
export interface ClaimBonusRequest {
  playerId: string;
  bonusType: string;
  depositAmount: number;
  transactionId?: string;
}
```

**Step 2: Add ClaimBonusResponse interface**

```typescript
export interface ClaimBonusResponse {
  success: boolean;
  playerBonusId?: string;
  bonusId?: string;
  bonusName?: string;
  bonusAmount?: number;
  error?: string;
}
```

**Step 3: Commit interfaces**

```bash
git add agents/money-matrix/src/clients/bonus-engine.client.ts
git commit -m "feat(bonus-engine-client): add claim bonus request/response interfaces"
```

---

## Task 2: Write Failing Test for claimBonusForDeposit Method

**Files:**
- Test: `agents/money-matrix/src/clients/bonus-engine.client.spec.ts`

**Step 1: Write the failing test**

Add test case to the BonusEngineClient test suite:

```typescript
describe('claimBonusForDeposit', () => {
  it('should claim bonus for deposit and return success response', async () => {
    const request: ClaimBonusRequest = {
      playerId: 'player-123',
      bonusType: 'WELCOME',
      depositAmount: 1000,
      transactionId: 'txn-456',
    };
    const tenantId = 'tenant-abc';

    // Mock the bonus lookup
    jest.spyOn(client, 'getAvailableBonuses').mockResolvedValue([
      {
        bonusId: 'bonus-789',
        name: 'Welcome Bonus',
        promoType: 'WELCOME',
        minDeposit: 500,
        percentage: 100,
        active: true,
      },
    ]);

    // Mock the HTTP POST for claiming
    mockHttpService.post.mockReturnValue(
      of({
        data: {
          success: true,
          playerBonusId: 'pb-001',
          bonusId: 'bonus-789',
          bonusName: 'Welcome Bonus',
          bonusAmount: 1000,
        },
      }),
    );

    const result = await client.claimBonusForDeposit(request, tenantId);

    expect(result.success).toBe(true);
    expect(result.playerBonusId).toBe('pb-001');
    expect(result.bonusAmount).toBe(1000);
  });

  it('should return error when no matching bonus found', async () => {
    const request: ClaimBonusRequest = {
      playerId: 'player-123',
      bonusType: 'NONEXISTENT',
      depositAmount: 1000,
    };

    jest.spyOn(client, 'getAvailableBonuses').mockResolvedValue([]);

    const result = await client.claimBonusForDeposit(request, 'tenant-abc');

    expect(result.success).toBe(false);
    expect(result.error).toContain('No active bonus found');
  });

  it('should return error when deposit below minimum', async () => {
    const request: ClaimBonusRequest = {
      playerId: 'player-123',
      bonusType: 'HIGH_ROLLER',
      depositAmount: 500,
    };

    jest.spyOn(client, 'getAvailableBonuses').mockResolvedValue([
      {
        bonusId: 'bonus-hr',
        name: 'High Roller',
        promoType: 'HIGH_ROLLER',
        minDeposit: 10000,
        percentage: 100,
        active: true,
      },
    ]);

    const result = await client.claimBonusForDeposit(request, 'tenant-abc');

    expect(result.success).toBe(false);
    expect(result.error).toContain('Minimum deposit');
  });
});
```

**Step 2: Run test to verify it fails**

```bash
cd agents/money-matrix && npm test -- --testPathPattern="bonus-engine.client.spec" --testNamePattern="claimBonusForDeposit"
```

Expected: FAIL with "claimBonusForDeposit is not a function"

**Step 3: Commit failing test**

```bash
git add agents/money-matrix/src/clients/bonus-engine.client.spec.ts
git commit -m "test(bonus-engine-client): add failing tests for claimBonusForDeposit"
```

---

## Task 3: Implement claimBonusForDeposit Method

**Files:**
- Modify: `agents/money-matrix/src/clients/bonus-engine.client.ts`

**Step 1: Implement the method**

Add to BonusEngineClient class:

```typescript
async claimBonusForDeposit(
  request: ClaimBonusRequest,
  tenantId: string,
): Promise<ClaimBonusResponse> {
  try {
    this.logger.log(
      `[BONUS] Attempting to claim bonus type=${request.bonusType} for player=${request.playerId} deposit=${request.depositAmount}`,
    );

    // Find active bonus matching the type
    const bonuses = await this.getAvailableBonuses(request.playerId, tenantId);
    const matchingBonus = bonuses.find(
      (b) => b.promoType === request.bonusType && b.active,
    );

    if (!matchingBonus) {
      this.logger.warn(
        `[BONUS] No active bonus found for type=${request.bonusType}`,
      );
      return {
        success: false,
        error: `No active bonus found for type ${request.bonusType}`,
      };
    }

    // Validate minimum deposit
    if (matchingBonus.minDeposit && request.depositAmount < matchingBonus.minDeposit) {
      this.logger.warn(
        `[BONUS] Deposit ${request.depositAmount} below minimum ${matchingBonus.minDeposit} for bonus ${matchingBonus.name}`,
      );
      return {
        success: false,
        error: `Minimum deposit of ${matchingBonus.minDeposit} required for ${matchingBonus.name}`,
      };
    }

    // Claim the bonus
    const url = `${this.baseUrl}/api/v1/bonus/claim`;
    const response = await firstValueFrom(
      this.httpService.post(
        url,
        {
          playerId: request.playerId,
          bonusId: matchingBonus.bonusId,
          depositAmount: request.depositAmount,
          transactionId: request.transactionId,
        },
        {
          headers: {
            'x-tenant-id': tenantId,
            'Content-Type': 'application/json',
          },
        },
      ),
    );

    this.logger.log(
      `[BONUS] Successfully claimed bonus ${matchingBonus.name} for player ${request.playerId}`,
    );

    return {
      success: true,
      playerBonusId: response.data.playerBonusId,
      bonusId: matchingBonus.bonusId,
      bonusName: matchingBonus.name,
      bonusAmount: response.data.bonusAmount,
    };
  } catch (error) {
    this.logger.error(
      `[BONUS] Failed to claim bonus for player ${request.playerId}: ${error.message}`,
    );
    return {
      success: false,
      error: error.message,
    };
  }
}
```

**Step 2: Run tests to verify they pass**

```bash
cd agents/money-matrix && npm test -- --testPathPattern="bonus-engine.client.spec" --testNamePattern="claimBonusForDeposit"
```

Expected: PASS (3 tests)

**Step 3: Commit implementation**

```bash
git add agents/money-matrix/src/clients/bonus-engine.client.ts
git commit -m "feat(bonus-engine-client): implement claimBonusForDeposit method"
```

---

## Task 4: Write Failing Test for WebhookHelperService.claimBonusAfterDeposit

**Files:**
- Test: `agents/money-matrix/src/modules/webhooks/services/webhook-helper.service.spec.ts`

**Step 1: Write the failing test**

Add to WebhookHelperService test suite:

```typescript
describe('claimBonusAfterDeposit', () => {
  it('should claim bonus when bonusPromoType is in transaction metadata', async () => {
    const transaction = {
      id: 'txn-123',
      userId: 'player-456',
      amount: '1000.00',
      tenantId: 'tenant-abc',
      metadata: {
        bonusPromoType: 'WELCOME',
      },
    };

    mockBonusEngineClient.claimBonusForDeposit.mockResolvedValue({
      success: true,
      playerBonusId: 'pb-001',
      bonusId: 'bonus-789',
      bonusName: 'Welcome Bonus',
      bonusAmount: 1000,
    });

    const result = await service.claimBonusAfterDeposit(transaction);

    expect(result).not.toBeNull();
    expect(result.success).toBe(true);
    expect(mockBonusEngineClient.claimBonusForDeposit).toHaveBeenCalledWith(
      {
        playerId: 'player-456',
        bonusType: 'WELCOME',
        depositAmount: 1000,
        transactionId: 'txn-123',
      },
      'tenant-abc',
    );
    expect(mockEventEmitter.emit).toHaveBeenCalledWith(
      'deposit.bonus.claimed',
      expect.objectContaining({
        transactionId: 'txn-123',
        bonusName: 'Welcome Bonus',
      }),
    );
  });

  it('should return null when no bonusPromoType in metadata', async () => {
    const transaction = {
      id: 'txn-123',
      userId: 'player-456',
      amount: '1000.00',
      tenantId: 'tenant-abc',
      metadata: {},
    };

    const result = await service.claimBonusAfterDeposit(transaction);

    expect(result).toBeNull();
    expect(mockBonusEngineClient.claimBonusForDeposit).not.toHaveBeenCalled();
  });

  it('should return null when tenantId is missing', async () => {
    const transaction = {
      id: 'txn-123',
      userId: 'player-456',
      amount: '1000.00',
      metadata: {
        bonusPromoType: 'WELCOME',
      },
    };

    const result = await service.claimBonusAfterDeposit(transaction);

    expect(result).toBeNull();
    expect(mockBonusEngineClient.claimBonusForDeposit).not.toHaveBeenCalled();
  });
});
```

**Step 2: Run test to verify it fails**

```bash
cd agents/money-matrix && npm test -- --testPathPattern="webhook-helper.service.spec" --testNamePattern="claimBonusAfterDeposit"
```

Expected: FAIL with "claimBonusAfterDeposit is not a function"

**Step 3: Commit failing test**

```bash
git add agents/money-matrix/src/modules/webhooks/services/webhook-helper.service.spec.ts
git commit -m "test(webhook-helper): add failing tests for claimBonusAfterDeposit"
```

---

## Task 5: Implement WebhookHelperService.claimBonusAfterDeposit

**Files:**
- Modify: `agents/money-matrix/src/modules/webhooks/services/webhook-helper.service.ts`

**Step 1: Add BonusEngineClient import and injection**

Add import:
```typescript
import { BonusEngineClient, ClaimBonusResponse } from '@clients/bonus-engine.client';
```

Add to constructor:
```typescript
constructor(
  // ... existing dependencies
  private readonly bonusEngineClient: BonusEngineClient,
) {}
```

**Step 2: Implement the method**

```typescript
async claimBonusAfterDeposit(transaction: any): Promise<ClaimBonusResponse | null> {
  const bonusPromoType = transaction.metadata?.bonusPromoType;

  if (!bonusPromoType) {
    this.logger.debug(`[DEPOSIT-BONUS] No bonus selected for transaction ${transaction.id}`);
    return null;
  }

  const tenantId = transaction.tenantId || transaction.metadata?.tenantId;
  if (!tenantId) {
    this.logger.warn(`[DEPOSIT-BONUS] No tenantId for transaction ${transaction.id}, skipping bonus claim`);
    return null;
  }

  this.logger.log(
    `[DEPOSIT-BONUS] Claiming bonus type=${bonusPromoType} for player=${transaction.userId} deposit=${transaction.amount}`,
  );

  try {
    const result = await this.bonusEngineClient.claimBonusForDeposit(
      {
        playerId: transaction.userId,
        bonusType: bonusPromoType,
        depositAmount: parseFloat(transaction.amount),
        transactionId: transaction.id,
      },
      tenantId,
    );

    if (result.success) {
      this.logger.log(
        `[DEPOSIT-BONUS] Successfully claimed ${result.bonusName} (${result.bonusAmount}) for transaction ${transaction.id}`,
      );
      this.eventEmitter.emit('deposit.bonus.claimed', {
        transactionId: transaction.id,
        playerId: transaction.userId,
        bonusId: result.bonusId,
        bonusName: result.bonusName,
        bonusAmount: result.bonusAmount,
        depositAmount: parseFloat(transaction.amount),
      });
    } else {
      this.logger.warn(`[DEPOSIT-BONUS] Failed to claim bonus: ${result.error}`);
    }

    return result;
  } catch (error) {
    this.logger.error(`[DEPOSIT-BONUS] Error claiming bonus: ${error.message}`);
    return { success: false, error: error.message };
  }
}
```

**Step 3: Run tests to verify they pass**

```bash
cd agents/money-matrix && npm test -- --testPathPattern="webhook-helper.service.spec" --testNamePattern="claimBonusAfterDeposit"
```

Expected: PASS (3 tests)

**Step 4: Commit implementation**

```bash
git add agents/money-matrix/src/modules/webhooks/services/webhook-helper.service.ts
git commit -m "feat(webhook-helper): implement claimBonusAfterDeposit method"
```

---

## Task 6: Update Pay2LocalWebhookHandler to Claim Bonus

**Files:**
- Modify: `agents/money-matrix/src/modules/webhooks/services/handlers/pay2local-webhook.handler.ts`

**Step 1: Add bonus claim call after wallet credit**

In `handleDepositSuccess` method, after `creditWalletAfterDeposit`:

```typescript
if (transaction.type === 'deposit') {
  await this.helper.creditWalletAfterDeposit(transaction);

  // Auto-claim bonus if selected during deposit (fire-and-forget)
  await this.helper.claimBonusAfterDeposit(transaction);
}
```

**Step 2: Run webhook handler tests**

```bash
cd agents/money-matrix && npm test -- --testPathPattern="pay2local-webhook.handler.spec"
```

Expected: PASS

**Step 3: Commit**

```bash
git add agents/money-matrix/src/modules/webhooks/services/handlers/pay2local-webhook.handler.ts
git commit -m "feat(pay2local-handler): auto-claim bonus on deposit success"
```

---

## Task 7: Update APayWebhookHandler to Claim Bonus

**Files:**
- Modify: `agents/money-matrix/src/modules/webhooks/services/handlers/apay-webhook.handler.ts`
- Modify: `agents/money-matrix/src/modules/webhooks/services/handlers/apay-webhook.handler.spec.ts`

**Step 1: Add bonus claim call after wallet credit**

In `handleDepositSuccess` method, after `creditWalletAfterDeposit`:

```typescript
if (transaction.type === 'deposit') {
  await this.helper.creditWalletAfterDeposit(transaction);

  // Auto-claim bonus if selected during deposit (fire-and-forget)
  await this.helper.claimBonusAfterDeposit(transaction);
}
```

**Step 2: Update test mock**

In `apay-webhook.handler.spec.ts`, add to `mockHelper`:

```typescript
const mockHelper = {
  // ... existing mocks
  claimBonusAfterDeposit: jest.fn().mockResolvedValue(null),
  // ...
};
```

**Step 3: Run tests**

```bash
cd agents/money-matrix && npm test -- --testPathPattern="apay-webhook.handler.spec"
```

Expected: PASS

**Step 4: Commit**

```bash
git add agents/money-matrix/src/modules/webhooks/services/handlers/apay-webhook.handler.ts
git add agents/money-matrix/src/modules/webhooks/services/handlers/apay-webhook.handler.spec.ts
git commit -m "feat(apay-handler): auto-claim bonus on deposit success"
```

---

## Task 8: Run Full Test Suite and Final Commit

**Step 1: Run all webhook-related tests**

```bash
cd agents/money-matrix && npm test -- --testPathPattern="webhooks"
```

Expected: All tests PASS

**Step 2: Run bonus engine client tests**

```bash
cd agents/money-matrix && npm test -- --testPathPattern="bonus-engine.client"
```

Expected: All tests PASS

**Step 3: Create final feature commit (if not using incremental commits)**

```bash
git add -A
git commit -m "feat(money-matrix): auto-claim bonus on deposit webhook success

- Add claimBonusForDeposit method to BonusEngineClient
- Add claimBonusAfterDeposit method to WebhookHelperService
- Update Pay2Local and APay handlers to claim bonus after wallet credit
- Fire-and-forget pattern: bonus errors don't fail deposits
- Emit deposit.bonus.claimed event on success"
```

---

## Valid Bonus Types Reference

| bonusPromoType | Description              | Min Deposit |
|----------------|--------------------------|-------------|
| WELCOME        | 1st Deposit - 100%       | None        |
| SECOND_DEPOSIT | 2nd Deposit - 50%        | None        |
| RELOAD         | Reload - 50%             | None        |
| WEEKLY_RELOAD  | Weekend Reload - 75%     | None        |
| HIGH_ROLLER    | VIP - 100%               | ৳10,000     |

---

## Deployment Checklist

- [ ] Deploy Money-Matrix with new changes
- [ ] Verify Bonus Engine has active bonuses for each type
- [ ] Monitor logs for `[BONUS]` and `[DEPOSIT-BONUS]` entries
- [ ] Test with a real deposit selecting each bonus type
- [ ] Verify `deposit.bonus.claimed` events are emitted
