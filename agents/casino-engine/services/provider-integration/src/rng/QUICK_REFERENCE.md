# RNG Service Quick Reference Card

## Import

```typescript
import { RngService } from './rng/rng.service';
```

## Dependency Injection

```typescript
constructor(private readonly rngService: RngService) {}
```

## Methods

### Generate Random Integer

```typescript
await rngService.generateRandomNumber(
  min: number,
  max: number,
  sessionId?: string,
  userId?: string,
  tenantId?: string
): Promise<{
  value: number;
  auditId: string;
  timestamp: Date;
  resultHash: string;
}>
```

**Example:**
```typescript
const dice = await rngService.generateRandomNumber(1, 6, sessionId, userId);
console.log(dice.value); // 1-6
```

---

### Generate Random Float

```typescript
await rngService.generateRandomFloat(
  sessionId?: string,
  userId?: string,
  tenantId?: string
): Promise<{
  value: number;
  auditId: string;
  timestamp: Date;
  resultHash: string;
}>
```

**Example:**
```typescript
const probability = await rngService.generateRandomFloat(sessionId, userId);
console.log(probability.value); // 0.0 - 0.999...
```

---

### Generate Random Bytes

```typescript
await rngService.generateRandomBytes(
  length: number,
  sessionId?: string,
  tenantId?: string
): Promise<{
  value: string;
  auditId: string;
  timestamp: Date;
  resultHash: string;
}>
```

**Example:**
```typescript
const token = await rngService.generateRandomBytes(32, sessionId);
console.log(token.value); // 64-char hex string
```

---

### Shuffle Array

```typescript
await rngService.shuffleArray<T>(
  array: T[],
  sessionId?: string,
  userId?: string,
  tenantId?: string
): Promise<{
  value: T[];
  auditId: string;
  timestamp: Date;
  resultHash: string;
}>
```

**Example:**
```typescript
const deck = ['A', 'K', 'Q', 'J', '10'];
const shuffled = await rngService.shuffleArray(deck, sessionId, userId);
console.log(shuffled.value); // ['Q', 'A', '10', 'K', 'J']
```

---

### Generate Seed

```typescript
await rngService.generateSeed(
  tenantId?: string
): Promise<{
  seed: string;
  version: string;
  auditId: string;
  timestamp: Date;
}>
```

**Example:**
```typescript
const seed = await rngService.generateSeed();
console.log(seed.seed); // 64-char hex string (256 bits)
```

---

### Get Audit Logs

```typescript
await rngService.getAuditLogs(
  limit: number = 100,
  offset: number = 0,
  tenantId?: string
): Promise<RngAuditLog[]>
```

**Example:**
```typescript
const logs = await rngService.getAuditLogs(50, 0, 'tenant-123');
```

---

## API Endpoints

| Endpoint | Method | Body/Query |
|----------|--------|------------|
| `/rng/random-number` | POST | `{ min, max, sessionId?, userId? }` |
| `/rng/random-float` | GET | `?sessionId=...&userId=...` |
| `/rng/random-bytes` | POST | `{ length, sessionId? }` |
| `/rng/shuffle` | POST | `{ array, sessionId?, userId? }` |
| `/rng/generate-seed` | POST | `{}` |
| `/rng/audit-logs` | GET | `?limit=...&offset=...&tenantId=...` |

---

## Common Use Cases

### Slot Machine
```typescript
const reel = await rngService.generateRandomNumber(0, 9, sessionId, userId, tenantId);
```

### Dice Roll
```typescript
const die = await rngService.generateRandomNumber(1, 6, sessionId, userId, tenantId);
```

### Roulette
```typescript
const number = await rngService.generateRandomNumber(0, 36, sessionId, userId, tenantId);
```

### Card Deck
```typescript
const shuffledDeck = await rngService.shuffleArray(cards, sessionId, userId, tenantId);
```

### Bonus Winner
```typescript
const shuffled = await rngService.shuffleArray(playerIds, sessionId);
const winner = shuffled.value[0];
```

### Probability Check
```typescript
const roll = await rngService.generateRandomFloat(sessionId, userId, tenantId);
if (roll.value < 0.05) { // 5% chance
  triggerJackpot();
}
```

---

## Response Structure

All RNG operations return:

```typescript
{
  value: any,              // The random result
  auditId: string,         // UUID for audit trail
  timestamp: Date,         // Generation timestamp
  resultHash: string       // SHA-256 hash for verification
}
```

Seed generation returns:

```typescript
{
  seed: string,            // 256-bit hex seed
  version: string,         // Seed version identifier
  auditId: string,         // UUID for audit trail
  timestamp: Date          // Generation timestamp
}
```

---

## Error Handling

```typescript
try {
  const result = await rngService.generateRandomNumber(min, max, sessionId, userId);
  return result.value;
} catch (error) {
  logger.error('RNG failed', error);
  throw new InternalServerErrorException('Random generation failed');
}
```

---

## Best Practices

1. Always pass sessionId and userId for audit trail
2. Store auditId with game results for compliance
3. Use generateRandomFloat() for probabilities
4. Use generateRandomNumber() for discrete values
5. Use shuffleArray() for card decks and lists
6. Verify results using resultHash if needed
7. Monitor execution times via audit logs

---

## GLI-19 Compliance

- Cryptographically secure (Node.js crypto.randomBytes)
- Unpredictable (hardware entropy sources)
- Non-repeatable (fresh entropy per operation)
- Statistically random (rejection sampling, uniform distribution)
- Full audit trail (database logging)
- Hardware-seeded (OS-level CSPRNG)

---

## Performance

- Average execution: < 5ms
- Throughput: > 1000 ops/sec
- Audit logging: Asynchronous
- Scalability: Horizontal scaling supported

---

## Documentation

- Full implementation: `RNG_IMPLEMENTATION.md`
- Usage examples: `USAGE_EXAMPLES.md`
- Implementation summary: `RNG_IMPLEMENTATION_SUMMARY.md`
- Tests: `rng.service.spec.ts`
