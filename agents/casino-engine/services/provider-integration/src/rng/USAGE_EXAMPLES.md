# RNG Service Usage Examples

## Basic Integration

### 1. Import the RNG Module

```typescript
import { Module } from '@nestjs/common';
import { RngModule } from './rng/rng.module';

@Module({
  imports: [RngModule],
})
export class YourModule {}
```

### 2. Inject the RNG Service

```typescript
import { Injectable } from '@nestjs/common';
import { RngService } from './rng/rng.service';

@Injectable()
export class GameService {
  constructor(private readonly rngService: RngService) {}
}
```

## Real-World Use Cases

### Slot Machine Spin

```typescript
async spinSlotMachine(userId: string, sessionId: string): Promise<SpinResult> {
  const reels = 5;
  const symbolsPerReel = 10;
  const positions = [];

  // Generate random position for each reel
  for (let i = 0; i < reels; i++) {
    const result = await this.rngService.generateRandomNumber(
      0,
      symbolsPerReel - 1,
      sessionId,
      userId,
      'tenant-123'
    );
    positions.push(result.value);
  }

  return {
    positions,
    auditIds: positions.map((_, i) => positions[i].auditId),
    timestamp: new Date(),
  };
}
```

### Card Deck Shuffle

```typescript
async shuffleDeck(sessionId: string, userId: string): Promise<string[]> {
  // Create standard 52-card deck
  const suits = ['hearts', 'diamonds', 'clubs', 'spades'];
  const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

  const deck = suits.flatMap(suit =>
    ranks.map(rank => `${rank}_${suit}`)
  );

  // Shuffle using cryptographic randomness
  const result = await this.rngService.shuffleArray(
    deck,
    sessionId,
    userId,
    'tenant-123'
  );

  return result.value;
}
```

### Roulette Wheel Spin

```typescript
async spinRoulette(userId: string, sessionId: string): Promise<RouletteResult> {
  // European roulette: 0-36 (37 numbers)
  const result = await this.rngService.generateRandomNumber(
    0,
    36,
    sessionId,
    userId,
    'tenant-123'
  );

  const number = result.value;
  const color = this.getRouletteColor(number);

  return {
    number,
    color,
    auditId: result.auditId,
    resultHash: result.resultHash,
    timestamp: result.timestamp,
  };
}

private getRouletteColor(number: number): 'red' | 'black' | 'green' {
  if (number === 0) return 'green';

  const redNumbers = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
  return redNumbers.includes(number) ? 'red' : 'black';
}
```

### Random Bonus Selection

```typescript
async selectBonusWinner(playerIds: string[], sessionId: string): Promise<BonusWinner> {
  // Shuffle player list
  const shuffled = await this.rngService.shuffleArray(
    playerIds,
    sessionId,
    undefined,
    'tenant-123'
  );

  // Select first player from shuffled list
  const winnerId = shuffled.value[0];

  return {
    winnerId,
    auditId: shuffled.auditId,
    timestamp: shuffled.timestamp,
    totalPlayers: playerIds.length,
  };
}
```

### Dice Roll

```typescript
async rollDice(
  numDice: number,
  userId: string,
  sessionId: string
): Promise<DiceRollResult> {
  const rolls = [];

  for (let i = 0; i < numDice; i++) {
    const result = await this.rngService.generateRandomNumber(
      1,
      6,
      sessionId,
      userId,
      'tenant-123'
    );
    rolls.push(result.value);
  }

  return {
    rolls,
    total: rolls.reduce((sum, roll) => sum + roll, 0),
    timestamp: new Date(),
  };
}
```

### Random Multiplier Generation

```typescript
async generateMultiplier(
  minMultiplier: number,
  maxMultiplier: number,
  sessionId: string
): Promise<MultiplierResult> {
  // Generate random float for precise multiplier
  const floatResult = await this.rngService.generateRandomFloat(
    sessionId,
    undefined,
    'tenant-123'
  );

  // Scale to desired range
  const range = maxMultiplier - minMultiplier;
  const multiplier = minMultiplier + (floatResult.value * range);

  // Round to 2 decimal places
  const roundedMultiplier = Math.round(multiplier * 100) / 100;

  return {
    multiplier: roundedMultiplier,
    auditId: floatResult.auditId,
    resultHash: floatResult.resultHash,
    timestamp: floatResult.timestamp,
  };
}
```

### Progressive Jackpot Trigger

```typescript
async checkJackpotTrigger(
  triggerProbability: number, // e.g., 0.001 for 0.1%
  userId: string,
  sessionId: string
): Promise<JackpotCheck> {
  const result = await this.rngService.generateRandomFloat(
    sessionId,
    userId,
    'tenant-123'
  );

  const triggered = result.value < triggerProbability;

  return {
    triggered,
    randomValue: result.value,
    threshold: triggerProbability,
    auditId: result.auditId,
    timestamp: result.timestamp,
  };
}
```

### Mystery Prize Selection

```typescript
async selectMysteryPrize(
  prizes: Prize[],
  weights: number[],
  sessionId: string
): Promise<PrizeSelection> {
  // Ensure weights match prizes
  if (prizes.length !== weights.length) {
    throw new Error('Prizes and weights must have same length');
  }

  // Calculate total weight
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);

  // Generate random value
  const result = await this.rngService.generateRandomFloat(
    sessionId,
    undefined,
    'tenant-123'
  );

  // Select prize based on weighted probability
  let cumulativeWeight = 0;
  const randomValue = result.value * totalWeight;

  for (let i = 0; i < prizes.length; i++) {
    cumulativeWeight += weights[i];
    if (randomValue <= cumulativeWeight) {
      return {
        prize: prizes[i],
        probability: weights[i] / totalWeight,
        auditId: result.auditId,
        timestamp: result.timestamp,
      };
    }
  }

  // Fallback to last prize (should never happen)
  return {
    prize: prizes[prizes.length - 1],
    probability: weights[weights.length - 1] / totalWeight,
    auditId: result.auditId,
    timestamp: result.timestamp,
  };
}
```

### Session Token Generation

```typescript
async generateSessionToken(): Promise<string> {
  const result = await this.rngService.generateRandomBytes(
    32,
    undefined,
    'tenant-123'
  );

  return result.value; // 64-character hex string
}
```

### Random Seed for Game Round

```typescript
async initializeGameRound(
  gameId: string,
  userId: string
): Promise<GameRoundInit> {
  const seed = await this.rngService.generateSeed('tenant-123');

  // Store seed for this game round
  await this.gameRoundRepository.save({
    gameId,
    userId,
    seed: seed.seed,
    seedVersion: seed.version,
    auditId: seed.auditId,
    timestamp: seed.timestamp,
  });

  return {
    roundId: `${gameId}-${seed.version}`,
    seed: seed.seed,
    timestamp: seed.timestamp,
  };
}
```

## API Endpoints

### HTTP POST Examples

#### Generate Random Number
```bash
curl -X POST http://localhost:3000/rng/random-number \
  -H "Content-Type: application/json" \
  -d '{
    "min": 1,
    "max": 100,
    "sessionId": "session-123",
    "userId": "user-456"
  }'
```

#### Shuffle Array
```bash
curl -X POST http://localhost:3000/rng/shuffle \
  -H "Content-Type: application/json" \
  -d '{
    "array": ["A", "K", "Q", "J", "10"],
    "sessionId": "session-123",
    "userId": "user-456"
  }'
```

#### Generate Random Bytes
```bash
curl -X POST http://localhost:3000/rng/random-bytes \
  -H "Content-Type: application/json" \
  -d '{
    "length": 32,
    "sessionId": "session-123"
  }'
```

#### Generate Random Float
```bash
curl -X GET "http://localhost:3000/rng/random-float?sessionId=session-123&userId=user-456"
```

#### Get Audit Logs
```bash
curl -X GET "http://localhost:3000/rng/audit-logs?limit=50&offset=0&tenantId=tenant-123"
```

## Best Practices

### 1. Always Pass Context
```typescript
// Good - includes session and user context
await this.rngService.generateRandomNumber(1, 100, sessionId, userId, tenantId);

// Bad - missing audit context
await this.rngService.generateRandomNumber(1, 100);
```

### 2. Verify Results
```typescript
const result = await this.rngService.generateRandomNumber(1, 100, sessionId, userId);

// Store audit ID for compliance
await this.gameRepository.save({
  result: result.value,
  auditId: result.auditId,
  resultHash: result.resultHash,
});
```

### 3. Handle Errors
```typescript
try {
  const result = await this.rngService.generateRandomNumber(min, max, sessionId, userId);
  return result;
} catch (error) {
  this.logger.error('RNG generation failed', error);
  throw new InternalServerErrorException('Random number generation failed');
}
```

### 4. Use Appropriate Methods
```typescript
// For integers - use generateRandomNumber
const diceRoll = await this.rngService.generateRandomNumber(1, 6, sessionId, userId);

// For precise probabilities - use generateRandomFloat
const probability = await this.rngService.generateRandomFloat(sessionId, userId);

// For shuffling - use shuffleArray
const shuffled = await this.rngService.shuffleArray(deck, sessionId, userId);

// For tokens/seeds - use generateRandomBytes or generateSeed
const token = await this.rngService.generateRandomBytes(32, sessionId);
```

## Performance Considerations

- RNG operations are fast (< 5ms typically)
- Audit logging is asynchronous
- For high-volume scenarios, consider batching audit log writes
- Monitor execution times via audit logs

## Compliance & Auditing

```typescript
// Retrieve audit logs for compliance reporting
const auditLogs = await this.rngService.getAuditLogs(
  1000,  // limit
  0,     // offset
  tenantId
);

// Export for regulatory audit
const report = auditLogs.map(log => ({
  timestamp: log.createdAt,
  operation: log.operation,
  parameters: log.requestParams,
  resultHash: log.resultHash,
  executionTime: log.executionTimeMs,
  entropySource: log.entropySource,
}));
```
