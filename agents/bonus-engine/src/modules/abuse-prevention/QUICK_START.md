# Abuse Prevention - Quick Start Guide

## 5-Minute Setup

### 1. Run Database Migration

```bash
npm run migration:run
```

This creates the `abuse_flags` table.

### 2. Create a Bonus with Abuse Prevention

```typescript
const bonus = await bonusService.createBonus('tenant-1', {
  name: 'Welcome Bonus',
  type: BonusType.WELCOME,
  amount: 100,
  wageringMultiplier: 35,
  validityDays: 30,
  status: BonusStatus.ACTIVE,
  termsAndConditions: {
    maxBetWhileWagering: 5,              // Max $5 per bet
    excludedGames: ['blackjack'],        // Blacklist
    eligibleGames: ['slots-1', 'slots-2'], // Whitelist (optional)
  },
});
```

### 3. Claim Bonus (with automatic stacking check)

```typescript
try {
  const playerBonus = await bonusService.claimBonus('tenant-1', {
    playerId: 'player-123',
    bonusId: bonus.id,
  });
  console.log('Bonus claimed successfully');
} catch (error) {
  // Will throw if player already has active bonus
  console.error('Claim failed:', error.message);
}
```

### 4. Process Bets (with automatic validation)

```typescript
// Wagering service automatically validates each bet
await wageringService.processBet({
  playerId: 'player-123',
  gameId: 'slots-1',
  gameName: 'Starburst',
  gameCategory: 'slots',
  betAmount: 3,        // OK - within $5 limit
  winAmount: 10,
  timestamp: new Date(),
});

// This bet would be blocked:
await wageringService.processBet({
  playerId: 'player-123',
  gameId: 'blackjack', // Excluded game
  betAmount: 10,       // Also exceeds max bet
  // ...
});
```

### 5. Check for Abuse Patterns

```typescript
const detection = await abusePreventionService.detectAbusePatterns(
  'player-123',
  'tenant-1'
);

if (detection.isAbusive) {
  console.log(`Risk Score: ${detection.riskScore}`);
  console.log(`Recommendation: ${detection.recommendation}`);
  detection.patterns.forEach(pattern => {
    console.log(`- ${pattern.type}: ${pattern.description}`);
  });
}
```

### 6. Review Abuse Flags

```typescript
// Get all pending flags
const flags = await abusePreventionService.getPlayerFlags(
  'player-123',
  'tenant-1',
  AbuseFlagStatus.PENDING
);

// Review a flag
await abusePreventionService.updateFlagStatus(
  flags[0].id,
  AbuseFlagStatus.RESOLVED,
  'admin-user-id',
  'False positive - legitimate player',
  'No action taken'
);
```

## Common Scenarios

### Scenario 1: Prevent Bonus Stacking

**Configuration**: Already enabled by default
```typescript
ABUSE_PREVENTION_RULES.BONUS_STACKING.maxActiveBonus = 1;
```

**Behavior**: Players can only have 1 active bonus at a time.

### Scenario 2: Enforce Max Bet During Wagering

**Configuration**: Set in bonus terms
```typescript
termsAndConditions: {
  maxBetWhileWagering: 5, // $5 max bet
}
```

**Behavior**: Bets > $5 are automatically blocked and flagged.

### Scenario 3: Restrict Certain Games

**Configuration**: Use blacklist OR whitelist
```typescript
// Option A: Blacklist (exclude specific games)
termsAndConditions: {
  excludedGames: ['blackjack', 'roulette'],
}

// Option B: Whitelist (only allow specific games)
termsAndConditions: {
  eligibleGames: ['slots-1', 'slots-2', 'slots-3'],
}
```

**Behavior**: Bets on restricted games are blocked.

### Scenario 4: Detect Multi-Accounting

```typescript
const duplicateCheck = await abusePreventionService.checkDuplicateAccount(
  'new-player-id',
  'tenant-1',
  {
    ipAddress: '192.168.1.1',
    deviceFingerprint: 'abc123xyz',
    email: 'user@example.com',
    paymentMethods: ['card-ending-1234'],
  }
);

if (duplicateCheck.isDuplicate) {
  console.log(`Match type: ${duplicateCheck.matchType}`);
  console.log(`Linked accounts: ${duplicateCheck.linkedAccounts.join(', ')}`);
  console.log(`Risk score: ${duplicateCheck.riskScore}`);
}
```

**Note**: Requires integration with auth-service for actual IP/device data.

## Configuration

### Adjust Rules

Edit `src/modules/abuse-prevention/types/abuse-prevention.types.ts`:

```typescript
export const ABUSE_PREVENTION_RULES = {
  MAX_BET_ENFORCEMENT: {
    enabled: true,
    blockExceedingBets: true, // false = flag only, don't block
  },
  BONUS_STACKING: {
    enabled: true,
    maxActiveBonus: 1, // Change to 2, 3, etc.
  },
  GAME_ELIGIBILITY: {
    enabled: true,
    blockExcludedGames: true, // false = flag only
  },
  LOW_WAGERING_DETECTION: {
    minWageringRatio: 0.5, // 50% minimum wagering
  },
};
```

## Testing

### Run Tests

```bash
# Unit tests
npm test abuse-prevention.service.spec.ts

# Integration tests (requires test database)
npm test abuse-prevention.integration.spec.ts
```

### Test Coverage

✅ Max bet enforcement
✅ Bonus stacking prevention
✅ Game restrictions (blacklist/whitelist)
✅ Pattern detection
✅ Flag management

## Monitoring

### Listen to Abuse Events

```typescript
// In your monitoring service
@OnEvent('abuse.flagged')
handleAbuseFlagged(payload: any) {
  console.log('Abuse detected:', payload);
  // Send to logging system, notify admins, etc.
}
```

### Event Payload

```typescript
{
  flagId: 'uuid',
  playerId: 'player-123',
  tenantId: 'tenant-1',
  eventType: 'MAX_BET_VIOLATION',
  severity: 'HIGH',
  reason: 'Bet amount 10 exceeds maximum 5'
}
```

## Production Checklist

- [ ] Run database migration
- [ ] Configure abuse prevention rules
- [ ] Set up bonus terms with max bet limits
- [ ] Configure excluded/eligible games
- [ ] Set up event listeners for monitoring
- [ ] Create admin panel for flag review
- [ ] Test with real scenarios
- [ ] Monitor false positive rate
- [ ] Adjust thresholds based on data

## Troubleshooting

### Issue: Bets not being blocked

**Check**:
1. Is `MAX_BET_ENFORCEMENT.enabled = true`?
2. Is `blockExceedingBets = true`?
3. Does bonus have `termsAndConditions.maxBetWhileWagering` set?

### Issue: Players can stack bonuses

**Check**:
1. Is `BONUS_STACKING.enabled = true`?
2. Is AbusePreventionService injected in BonusService?
3. Check for any errors in logs

### Issue: Pattern detection not working

**Check**:
1. Ensure sufficient data (need multiple bonuses/bets for patterns)
2. Check date ranges (patterns look at recent activity)
3. Review threshold settings

## Need Help?

See full documentation: `README.md`
Implementation details: `IMPLEMENTATION_SUMMARY.md`
