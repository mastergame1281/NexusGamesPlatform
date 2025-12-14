# Bonus Abuse Prevention System

## Overview

The Abuse Prevention module provides comprehensive protection against bonus abuse, multi-accounting, and fraudulent wagering patterns in the bonus-engine service.

## Features

### 1. Max Bet Enforcement
- Blocks bets exceeding `maxBetWhileWagering` limit
- Automatically flags violations for review
- Configurable via `termsAndConditions.maxBetWhileWagering` in Bonus entity

### 2. Bonus Stacking Prevention
- Limits players to 1 active bonus at a time (configurable)
- Blocks attempts to claim multiple bonuses simultaneously
- Prevents exploitation through bonus accumulation

### 3. Game Eligibility Enforcement
- **Blacklist**: Blocks excluded games (`termsAndConditions.excludedGames`)
- **Whitelist**: Restricts to eligible games only (`termsAndConditions.eligibleGames`)
- Real-time validation during bet processing

### 4. Duplicate Account Detection
Checks for potential multi-accounting via:
- IP address matching
- Device fingerprint matching
- Payment method matching
- Email pattern analysis (e.g., user+1@example.com, user+2@example.com)

### 5. Abuse Pattern Detection
Automatically detects:
- **Low Wagering**: Players completing bonuses with minimal wagering
- **Max Bet Violations**: Repeated attempts to exceed max bet limits
- **Game Abuse**: Exclusively playing high-contribution games
- **Rapid Claiming**: Claiming multiple bonuses in short timeframes
- **Bonus Stacking Attempts**: Repeated attempts to stack bonuses

### 6. Flagging & Review System
- Automatic flagging of suspicious activity
- Severity levels: LOW, MEDIUM, HIGH, CRITICAL
- Manual review workflow with status tracking
- Audit trail for all abuse events

## Usage

### In Bonus Creation

```typescript
// Example bonus with abuse prevention rules
const bonus = await bonusService.createBonus('tenant-1', {
  name: 'Welcome Bonus',
  type: BonusType.WELCOME,
  amount: 100,
  wageringMultiplier: 35,
  termsAndConditions: {
    maxBetWhileWagering: 5, // Max $5 per bet
    excludedGames: ['blackjack', 'roulette'], // Blacklist
    eligibleGames: ['slots-game-1', 'slots-game-2'], // Whitelist (optional)
  },
});
```

### In Bonus Claiming

Abuse prevention is automatically applied:

```typescript
// Bonus stacking check happens automatically
const playerBonus = await bonusService.claimBonus('tenant-1', {
  playerId: 'player-123',
  bonusId: 'bonus-456',
});
// Throws error if player already has an active bonus
```

### In Bet Validation

```typescript
// Wagering service automatically validates bets
await wageringService.processBet({
  playerId: 'player-123',
  gameId: 'game-456',
  betAmount: 10, // Will be blocked if > maxBetWhileWagering
  // ...
});
```

### Manual Checks

```typescript
// Check for duplicate accounts
const duplicateCheck = await abusePreventionService.checkDuplicateAccount(
  'player-123',
  'tenant-1',
  {
    ipAddress: '192.168.1.1',
    deviceFingerprint: 'abc123',
    email: 'user@example.com',
  }
);

// Detect abuse patterns
const abuseDetection = await abusePreventionService.detectAbusePatterns(
  'player-123',
  'tenant-1'
);

if (abuseDetection.isAbusive) {
  console.log(`Risk Score: ${abuseDetection.riskScore}`);
  console.log(`Recommendation: ${abuseDetection.recommendation}`);
  console.log(`Patterns: ${abuseDetection.patterns.map(p => p.type).join(', ')}`);
}
```

### Managing Flags

```typescript
// Get all flags for a player
const flags = await abusePreventionService.getPlayerFlags(
  'player-123',
  'tenant-1',
  AbuseFlagStatus.PENDING
);

// Update flag after review
await abusePreventionService.updateFlagStatus(
  'flag-id',
  AbuseFlagStatus.RESOLVED,
  'admin-user-id',
  'False positive - legitimate player',
  'No action taken'
);
```

## Configuration

### Abuse Prevention Rules

Located in `types/abuse-prevention.types.ts`:

```typescript
export const ABUSE_PREVENTION_RULES = {
  MAX_BET_ENFORCEMENT: {
    enabled: true,
    blockExceedingBets: true, // Block or just flag
  },
  BONUS_STACKING: {
    enabled: true,
    maxActiveBonus: 1, // Maximum concurrent active bonuses
  },
  GAME_ELIGIBILITY: {
    enabled: true,
    blockExcludedGames: true, // Block or just flag
  },
  DUPLICATE_DETECTION: {
    checkIP: true,
    checkDevice: true,
    checkPaymentMethod: true,
  },
  LOW_WAGERING_DETECTION: {
    minWageringRatio: 0.5, // Minimum 50% of required wagering
  },
};
```

## Database Schema

### AbuseFlag Entity

```sql
CREATE TABLE abuse_flags (
  id UUID PRIMARY KEY,
  tenant_id VARCHAR(50) NOT NULL,
  player_id VARCHAR NOT NULL,
  event_type VARCHAR NOT NULL, -- MAX_BET_VIOLATION, DUPLICATE_ACCOUNT_DETECTED, etc.
  status VARCHAR DEFAULT 'PENDING', -- PENDING, UNDER_REVIEW, RESOLVED, CONFIRMED
  severity VARCHAR DEFAULT 'MEDIUM', -- LOW, MEDIUM, HIGH, CRITICAL
  reason TEXT NOT NULL,
  evidence JSONB NOT NULL,
  risk_score DECIMAL(5,2) DEFAULT 0,
  bonus_id VARCHAR NULL,
  player_bonus_id VARCHAR NULL,
  reviewed_by VARCHAR NULL,
  reviewed_at TIMESTAMP NULL,
  review_notes TEXT NULL,
  resolution_action TEXT NULL,
  metadata JSONB NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_abuse_flag_tenant ON abuse_flags(tenant_id);
CREATE INDEX idx_abuse_flag_tenant_player ON abuse_flags(tenant_id, player_id);
CREATE INDEX idx_abuse_flag_status ON abuse_flags(status);
CREATE INDEX idx_abuse_flag_severity ON abuse_flags(severity);
```

## Audit Events

The following events are emitted for audit logging:

- `abuse.flagged` - When a player is flagged for review
- Includes: flagId, playerId, tenantId, eventType, severity, reason

## Integration Points

### 1. Bonus Service
- Checks bonus stacking before allowing claim
- Integrated in `claimBonus()` method

### 2. Wagering Service
- Validates each bet against max bet and game restrictions
- Integrated in `processBet()` and `trackWagering()` methods

### 3. Future Integrations
- Auth Service: For IP and device fingerprint data
- Money Matrix: For payment method duplicate detection
- Player Metadata Service: For comprehensive duplicate account detection

## Testing

Run tests with:

```bash
npm test abuse-prevention.service.spec.ts
```

Test coverage includes:
- Max bet enforcement
- Bonus stacking prevention
- Game eligibility (blacklist/whitelist)
- Duplicate account detection
- Abuse pattern detection
- Flag management

## Risk Scoring

Risk scores are calculated based on:
- Event type base score (30-80)
- Number of patterns detected
- Severity of violations
- Historical behavior

**Recommendations:**
- 0-30: Allow (automatic)
- 31-70: Review (manual check recommended)
- 71-100: Block (suspend or restrict account)

## Best Practices

1. **Regular Review**: Check pending flags daily
2. **Adjust Thresholds**: Fine-tune rules based on false positive rates
3. **Whitelist VIPs**: Consider exemptions for verified high-value players
4. **Combine Signals**: Multiple weak signals = stronger case for review
5. **Document Decisions**: Always add review notes when resolving flags

## Limitations

1. **IP Matching**: Current implementation uses placeholders - requires integration with player metadata service
2. **Device Fingerprinting**: Needs client-side implementation to capture device data
3. **Payment Method**: Requires integration with Money Matrix transaction history
4. **Email Patterns**: Needs access to auth-service player data

## Future Enhancements

- [ ] Machine learning-based fraud detection
- [ ] Real-time risk scoring dashboard
- [ ] Automated account suspension for critical violations
- [ ] Player behavior profiling
- [ ] Geographic anomaly detection
- [ ] Betting pattern analysis (time-based, amount-based)
- [ ] Integration with KYC verification system
