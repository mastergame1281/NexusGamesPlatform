# Loyalty Endpoint 500 Error Fix

## Issue Description
The endpoint `GET /bonus/loyalty/player/{playerId}` was returning 500 Internal Server Error when called for new players who don't have loyalty records.

## Root Cause
Two critical issues were identified:

1. **Missing Null Handling**: The `getPlayerLoyalty()` method was calling `initializePlayerLoyalty()` for new players, which attempted to find a basic tier with `level: 1`. If no such tier existed in the database, it threw an uncaught error: `'No basic loyalty tier found'`.

2. **Missing Response Transformation**: The service was returning raw `PlayerLoyalty` entity objects, but the API contract expected a transformed response with fields:
   - `vipLevel` (string) - tier name
   - `loyaltyPoints` (number) - current points
   - `nextLevelPoints` (number) - points needed for next tier
   - `benefits` (array) - list of benefit descriptions

## Solution
Modified `loyalty.service.ts` in the `getPlayerLoyalty()` method:

### 1. Default Response for New Players
When no loyalty record exists, instead of trying to initialize (which could fail), return safe defaults:

```typescript
if (!playerLoyalty) {
  this.logger.log(`No loyalty record found for player ${playerId}, returning defaults`);
  return {
    vipLevel: 'Bronze',
    loyaltyPoints: 0,
    nextLevelPoints: 1000,
    benefits: [],
  };
}
```

### 2. Response Transformation for Existing Players
Transform the entity into the expected API format:

```typescript
// Calculate next level points
const nextTier = await this.tierRepo.findOne({
  where: { level: playerLoyalty.tier.level + 1 },
});
const nextLevelPoints = nextTier ? nextTier.pointsRequired : playerLoyalty.tier.pointsRequired;

// Transform benefits from JSONB to string array
const benefits = [];
if (playerLoyalty.tier.benefits) {
  if (playerLoyalty.tier.benefits.monthlyBonus) benefits.push(`Monthly Bonus: ${playerLoyalty.tier.benefits.monthlyBonus}`);
  if (playerLoyalty.tier.benefits.birthdayBonus) benefits.push(`Birthday Bonus: ${playerLoyalty.tier.benefits.birthdayBonus}`);
  // ... other benefits
}

return {
  vipLevel: playerLoyalty.tier.name,
  loyaltyPoints: Number(playerLoyalty.loyaltyPoints),
  nextLevelPoints: Number(nextLevelPoints),
  benefits,
};
```

### 3. Preserved Kafka Listener Compatibility
The `getOrCreatePlayerLoyalty()` method (used by Kafka listeners) still properly initializes players and returns the entity type, maintaining backward compatibility:

```typescript
async getOrCreatePlayerLoyalty(playerId: string): Promise<PlayerLoyalty> {
  const playerLoyalty = await this.playerLoyaltyRepo.findOne({
    where: { playerId },
    relations: ['tier'],
  });

  if (!playerLoyalty) {
    return this.initializePlayerLoyalty(playerId);
  }

  return playerLoyalty;
}
```

## Files Changed
- `agents/bonus-engine/src/modules/loyalty/loyalty.service.ts`

## Testing
### Expected Response for New Players
```json
{
  "success": true,
  "data": {
    "vipLevel": "Bronze",
    "loyaltyPoints": 0,
    "nextLevelPoints": 1000,
    "benefits": []
  }
}
```

### Expected Response for Existing Players (Example: Silver Tier)
```json
{
  "success": true,
  "data": {
    "vipLevel": "Silver",
    "loyaltyPoints": 1500,
    "nextLevelPoints": 3000,
    "benefits": [
      "Monthly Bonus: 50",
      "Birthday Bonus: 100",
      "Faster Withdrawals",
      "Exclusive Events Access"
    ]
  }
}
```

## Deployment Notes
- No database migrations required
- No environment variable changes needed
- The fix is backward compatible - Kafka listeners still work as before
- Build verified successfully with `npm run build`

## Status
✅ Fixed - Returns 200 with default values for new players
✅ Build successful
✅ Response format matches API contract
