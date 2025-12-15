# Evolution Game Launch Fix - Critical Issue #2

**Status:** CRITICAL - Game Launch Failing
**Issue:** "Failed to launch game: record not found"
**Endpoint:** `POST /v1/api/launch/game`
**Root Cause:** Evolution games not synced to database

---

## Root Cause Analysis

The game launch fails because the Evolution Gaming product (code 1002) has **never been synced** to the `aggregator_game_mappings` table.

### Error Flow
1. Frontend sends game ID: `1d2bc63d-3944-4da1-9417-b38a7a877e34`
2. Backend queries `aggregator_game_mappings` table
3. No record found for this game ID
4. Service tries `getGameMappingByInternalId()` - still no match
5. Throws: `NotFoundException('Game not available via GSC')`
6. GSC API fails and returns: `"Failed to launch game: record not found"`

### Critical Code Locations

**File:** `agents/casino-engine/services/aggregator-integration/src/launch/game-launch.service.ts`
**Lines:** 91-98
```typescript
let gameMapping = await this.gameSyncService.getGameMapping(gameId);
if (!gameMapping) {
  gameMapping = await this.gameSyncService.getGameMappingByInternalId(gameId);
  if (!gameMapping) {
    throw new NotFoundException('Game not available via GSC');  // ← ERROR HERE
  }
}
```

**File:** `agents/casino-engine/services/aggregator-integration/src/sync/game-sync.service.ts`
**Lines:** 334-353
```typescript
async getGameMapping(externalId: string): Promise<AggregatorGameMapping | null> {
  return this.gameMappingRepository.findOne({
    where: {
      aggregator: 'GSC',
      externalId  // ← Looking for this in database - NOT FOUND
    }
  });
}

async getGameMappingByInternalId(internalGameId: string): Promise<AggregatorGameMapping | null> {
  return this.gameMappingRepository.findOne({
    where: {
      aggregator: 'GSC',
      internalGameId  // ← Also looking here - NOT FOUND
    }
  });
}
```

---

## Solution

### Step 1: Trigger Evolution Games Sync

Evolution Gaming is product code **1002** in GSC system.

**Option A: Via API Call (Recommended)**
```bash
curl -X POST http://localhost:3010/sync/product/1002 \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <admin_token>"
```

**Expected Response:**
```json
{
  "success": true,
  "data": {
    "productCode": 1002,
    "productName": "Evolution Gaming (ASIA)",
    "created": 45,
    "updated": 0,
    "errors": [],
    "totalGames": 45,
    "activeGames": 43
  }
}
```

**Option B: Via Admin Panel**
1. Navigate to Admin → Game Sync
2. Select "Evolution Gaming (ASIA)" (Product Code 1002)
3. Click "Sync Now"
4. Wait for completion (usually 30-60 seconds)

**Option C: Automatic Sync on Startup**
Add to `agents/casino-engine/services/aggregator-integration/.env`:
```
AUTO_SYNC_PRODUCTS=true
AUTO_SYNC_PRODUCT_CODES=1002,1,2,3,4  # Include Evolution (1002)
```

### Step 2: Verify Sync Completed

Check sync status:
```bash
curl http://localhost:3010/sync/status
```

Look for Evolution entry:
```json
{
  "productCode": 1002,
  "productName": "Evolution Gaming (ASIA)",
  "lastSyncTime": "2025-12-15T10:30:00Z",
  "status": "completed",
  "totalGames": 45,
  "syncedGames": 45
}
```

### Step 3: Verify Game Mapping in Database

```sql
-- Check if game mapping exists for Evolution games
SELECT COUNT(*) FROM aggregator_game_mappings
WHERE aggregator = 'GSC'
  AND provider_code = 'EVOLUTION';

-- Should return: >= 40 (number of Evolution games)
```

If count is 0, sync did not work. Check error logs.

### Step 4: Test Game Launch

**Request:**
```bash
curl -X POST http://localhost:3010/v1/api/launch/game \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <player_token>" \
  -d '{
    "gameId": "1d2bc63d-3944-4da1-9417-b38a7a877e34",
    "playerId": "0e1d7059-8af2-4223-bcee-3092fd231357",
    "currency": "IDR",
    "language": "en",
    "platform": "desktop",
    "returnUrl": "https://www.mmmbet.xyz/lobby",
    "mode": "real"
  }'
```

**Expected Response (201 Created):**
```json
{
  "success": true,
  "data": {
    "gameUrl": "https://gsc-game-endpoint/launch?token=...",
    "gameId": "1d2bc63d-3944-4da1-9417-b38a7a877e34",
    "sessionToken": "eyJhbGc...",
    "expiresAt": "2025-12-15T11:30:00Z"
  }
}
```

---

## Database Inspection

### Check current state:

```sql
-- 1. Check if any Evolution games are synced
SELECT COUNT(*) as evolution_games_synced
FROM aggregator_game_mappings
WHERE aggregator = 'GSC' AND provider_code = 'EVOLUTION';

-- 2. Check the specific game ID
SELECT * FROM aggregator_game_mappings
WHERE aggregator = 'GSC'
  AND (external_id = '1d2bc63d-3944-4da1-9417-b38a7a877e34'
       OR internal_game_id = '1d2bc63d-3944-4da1-9417-b38a7a877e34');

-- 3. Check sync status for Evolution
SELECT * FROM gsc_sync_status
WHERE product_code = 1002;

-- 4. Check total mapped games
SELECT aggregator, COUNT(*) as count FROM aggregator_game_mappings
GROUP BY aggregator;
```

---

## What Syncs Does

When you call `POST /sync/product/1002`:

1. **Fetches** all Evolution games from GSC API
2. **Creates** records in `aggregator_game_mappings` table:
   - `external_id`: GSC game code
   - `internal_game_id`: UUID to match frontend game IDs
   - `provider_code`: "EVOLUTION"
   - `metadata`: Game details (name, description, status, etc.)
3. **Updates** `gsc_sync_status` with completion timestamp
4. **Returns** sync report with created/updated counts

---

## Implementation Timeline

| Step | Time | Action |
|------|------|--------|
| 1 | 5 min | Call `POST /sync/product/1002` endpoint |
| 2 | 1 min | Verify sync status endpoint |
| 3 | 1 min | Check database for game mappings |
| 4 | 2 min | Test game launch with test account |
| **Total** | **9 minutes** | **Complete fix** |

---

## Prevention for Future

Add to deployment checklist:
- [ ] After deploying new GSC products, run sync for all product codes
- [ ] Verify game counts in `aggregator_game_mappings` match GSC API
- [ ] Add monitoring alert if synced game count drops

Consider automatic sync on service startup:
```typescript
// In app.module.ts onModuleInit()
async onModuleInit() {
  if (process.env.AUTO_SYNC_ON_START === 'true') {
    await this.gameSyncService.syncAllProducts();
  }
}
```

---

## Files Modified (For Reference)

None - this is a **data sync issue**, not a code issue.

The code is correct. It just needs the Evolution games to be synced to the database first.

---

## Questions?

If sync fails:
1. Check GSC API connectivity: `GET /sync/products`
2. Check error logs in `gsc_sync_status` table
3. Verify GSC credentials in environment variables
4. Check database connectivity to `aggregator_game_mappings` table
